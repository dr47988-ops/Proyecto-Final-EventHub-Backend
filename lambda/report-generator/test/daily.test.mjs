import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { runDailyJob, startOfCostaRicaDay } from "../daily.mjs";

const NOW = new Date("2026-12-08T05:00:00Z"); // 7 dic, 23:00 en Costa Rica
const HOUR = 60 * 60 * 1000;

// Base de datos en memoria con lo mínimo que usa la tarea diaria
function memoryDb(data) {
  const matches = (doc, filter) => Object.entries(filter).every(([key, cond]) => {
    const value = doc[key];
    if (cond && typeof cond === "object" && !(cond instanceof ObjectId) && !(cond instanceof Date)) {
      if ("$in" in cond) return cond.$in.some((v) => String(v) === String(value));
      if ("$gte" in cond && !(value >= cond.$gte)) return false;
      if ("$gt" in cond && !(value > cond.$gt)) return false;
      if ("$lte" in cond && !(value <= cond.$lte)) return false;
      return true;
    }
    if (cond === null) return value === null || value === undefined;
    return String(value) === String(cond);
  });

  return {
    data,
    collection(name) {
      const docs = (data[name] ??= []);
      const cursor = (list) => ({ sort: () => cursor(list), toArray: async () => list });
      return {
        distinct: async (field, filter) =>
          [...new Map(docs.filter((d) => matches(d, filter)).map((d) => [String(d[field]), d[field]])).values()],
        findOne: async (filter) => docs.find((d) => matches(d, filter)) ?? null,
        find: (filter) => cursor(docs.filter((d) => matches(d, filter))),
        insertOne: async (doc) => { docs.push(doc); return { insertedId: doc._id }; },
        updateOne: async (filter, update) => {
          const doc = docs.find((d) => matches(d, filter));
          if (!doc) return { modifiedCount: 0 };
          Object.assign(doc, update.$set);
          return { modifiedCount: 1 };
        },
        aggregate: () => ({ toArray: async () => [] })
      };
    }
  };
}

let db, sent, uploads, organizer, attendee, soonEvent, laterEvent;

beforeEach(() => {
  process.env.S3_BUCKET = "bucket-pruebas";
  process.env.SES_FROM = "remitente@test.com";
  process.env.FRONTEND_URL = "http://front.test";

  organizer = new ObjectId();
  attendee = new ObjectId();
  soonEvent = { _id: new ObjectId(), title: "Concierto", date: new Date(NOW.getTime() + 20 * HOUR), status: "published", organizer, capacity: 50, city: "San José", address: "Teatro" };
  laterEvent = { _id: new ObjectId(), title: "Feria", date: new Date(NOW.getTime() + 72 * HOUR), status: "published", organizer, capacity: 50 };

  db = memoryDb({
    users: [
      { _id: organizer, name: "Org", email: "org@test.com" },
      { _id: attendee, name: "Ana", email: "ana@test.com" }
    ],
    events: [
      soonEvent,
      laterEvent,
      { _id: new ObjectId(), title: "Borrador", date: new Date(NOW.getTime() + 5 * HOUR), status: "draft", organizer: new ObjectId(), capacity: 10 }
    ],
    reservations: [
      { _id: new ObjectId(), event: soonEvent._id, user: attendee, quantity: 2, attendeeName: "Ana", status: "confirmed" },
      { _id: new ObjectId(), event: soonEvent._id, user: attendee, quantity: 1, attendeeName: "Ana", status: "cancelled" },
      { _id: new ObjectId(), event: laterEvent._id, user: attendee, quantity: 1, attendeeName: "Ana", status: "confirmed" }
    ],
    reports: []
  });

  sent = [];
  uploads = [];
});

const run = () => runDailyJob({
  db,
  now: NOW,
  putObject: async (cmd) => uploads.push(cmd.input),
  send: async (cmd) => sent.push(cmd.input)
});

describe("Tarea diaria", () => {
  test("genera el reporte del organizador, lo registra y le avisa por correo", async () => {
    const result = await run();

    assert.equal(result.reports.created, 1);
    assert.equal(uploads.length, 1);
    assert.match(uploads[0].Key, new RegExp(`^reports/${organizer}/`));

    const [report] = db.data.reports;
    assert.equal(String(report.owner), String(organizer));
    assert.equal(report.source, "scheduled");
    assert.equal(report.key, uploads[0].Key);

    const toOrganizer = sent.find((m) => m.Destination.ToAddresses[0] === "org@test.com");
    assert.equal(toOrganizer.Content.Simple.Subject.Data, "Tu reporte diario está listo - EventHub");
    assert.ok(toOrganizer.Content.Simple.Body.Text.Data.includes("http://front.test/organizer"));
  });

  test("envía recordatorios solo de reservas confirmadas de eventos en las próximas 24 horas", async () => {
    const result = await run();

    assert.equal(result.reminders.sent, 1);
    const reminders = sent.filter((m) => m.Destination.ToAddresses[0] === "ana@test.com");
    assert.equal(reminders.length, 1);
    assert.equal(reminders[0].Content.Simple.Subject.Data, "Recordatorio: Concierto es pronto - EventHub");
    assert.ok(reminders[0].Content.Simple.Body.Text.Data.includes("Teatro, San José"));

    const [confirmed, cancelled, later] = db.data.reservations;
    assert.deepEqual(confirmed.reminderSentAt, NOW);
    assert.equal(cancelled.reminderSentAt, undefined);
    assert.equal(later.reminderSentAt, undefined);
  });

  test("si se ejecuta dos veces no repite reportes ni recordatorios", async () => {
    await run();
    const second = await run();

    assert.equal(second.reports.created, 0);
    assert.equal(second.reports.skipped, 1);
    assert.equal(second.reminders.sent, 0);
    assert.equal(db.data.reports.length, 1);
    assert.equal(sent.length, 2);
  });

  test("si SES falla libera la marca del recordatorio para reintentar", async () => {
    const original = console.error;
    console.error = () => {};
    const result = await runDailyJob({
      db,
      now: NOW,
      putObject: async () => {},
      send: async () => { throw new Error("SES caído"); }
    });
    console.error = original;

    assert.equal(result.reminders.failed, 1);
    assert.equal(db.data.reservations[0].reminderSentAt, null);
  });

  test("calcula el inicio del día en Costa Rica", () => {
    assert.equal(startOfCostaRicaDay(NOW).toISOString(), "2026-12-07T06:00:00.000Z");
    assert.equal(startOfCostaRicaDay(new Date("2026-12-08T07:00:00Z")).toISOString(), "2026-12-08T06:00:00.000Z");
  });
});
