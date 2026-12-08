import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import { summarize } from "../reports.mjs";
import { toCsv, csvCell } from "../csv.mjs";
import { toPdf } from "../pdf.mjs";
import { parseRequest, handleHttp, validSecret } from "../index.mjs";

const ORGANIZER = "507f1f77bcf86cd799439011";
const e1 = new ObjectId();
const e2 = new ObjectId();

const events = [
  { _id: e1, title: "=HYPERLINK(\"x\")", date: new Date("2027-01-10T20:00:00Z"), city: "San José", status: "published", capacity: 100, price: 5000 },
  { _id: e2, title: "Taller, \"Vue\"", date: new Date("2027-02-01T15:00:00Z"), city: "Heredia", status: "cancelled", capacity: 20, price: 0 }
];
const stats = [{ _id: e1, confirmed: 3, cancelled: 1, tickets: 25, revenue: 125000, checkedIn: 4 }];

const report = () => summarize({
  organizer: { name: "Ana", email: "ana@test.com" },
  events,
  stats,
  generatedAt: new Date("2026-12-07T12:00:00Z")
});

// Base de datos falsa con la forma mínima que usa buildReport
const fakeDb = () => ({
  collection: (name) => ({
    findOne: async () => ({ name: "Ana", email: "ana@test.com" }),
    find: () => ({ sort: () => ({ toArray: async () => events }) }),
    aggregate: () => ({ toArray: async () => (name === "reservations" ? stats : []) })
  })
});

describe("summarize", () => {
  test("calcula filas y totales", () => {
    const r = report();
    assert.equal(r.rows[0].ticketsSold, 25);
    assert.equal(r.rows[0].available, 75);
    assert.equal(r.rows[0].occupancy, 25);
    assert.equal(r.rows[1].ticketsSold, 0);
    assert.deepEqual(
      { events: r.totals.events, tickets: r.totals.ticketsSold, revenue: r.totals.revenue, occupancy: r.totals.occupancy },
      { events: 2, tickets: 25, revenue: 125000, occupancy: 20.8 }
    );
  });
});

describe("CSV", () => {
  test("escapa comillas y comas, y evita la inyección de fórmulas", () => {
    assert.equal(csvCell('Taller, "Vue"'), '"Taller, ""Vue"""');
    assert.equal(csvCell("=1+1"), "'=1+1");
    assert.equal(csvCell(-5), "-5");

    const text = toCsv(report()).toString("utf8");
    assert.ok(text.startsWith("﻿Evento,Fecha"));
    assert.ok(text.includes(`"'=HYPERLINK(""x"")"`));
    assert.ok(text.includes("Cancelado"));
    assert.match(text, /TOTAL,,,2 eventos,120,25,95,20.8,3,1,4,125000/);
  });
});

describe("PDF", () => {
  test("genera un PDF válido", async () => {
    const pdf = await toPdf(report());
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
    assert.ok(pdf.length > 1000);
  });

  test("genera un PDF aunque no haya eventos", async () => {
    const pdf = await toPdf(summarize({ organizer: null, events: [], stats: [] }));
    assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  });
});

describe("parseRequest", () => {
  test("acepta una solicitud válida", () => {
    const r = parseRequest({ organizerId: ORGANIZER.toUpperCase(), format: "csv", from: "2027-01-01" });
    assert.equal(r.organizerId, ORGANIZER);
    assert.equal(r.format, "csv");
    assert.ok(r.from instanceof Date);
  });

  for (const bad of [
    {},
    { organizerId: "x" },
    { organizerId: ORGANIZER, format: "xlsx" },
    { organizerId: ORGANIZER, from: "no-fecha" },
    { organizerId: ORGANIZER, from: "2027-02-01", to: "2027-01-01" },
    { organizerId: { $ne: null } }
  ]) {
    test(`rechaza ${JSON.stringify(bad)}`, () => assert.throws(() => parseRequest(bad)));
  }
});

describe("handleHttp", () => {
  beforeEach(() => {
    process.env.REPORTS_API_SECRET = "secreto-largo-de-prueba";
    process.env.S3_BUCKET = "bucket-pruebas";
  });

  const request = (body, secret = "secreto-largo-de-prueba") => ({
    requestContext: { http: { method: "POST" } },
    headers: { "X-Internal-Secret": secret, "content-type": "application/json" },
    body: JSON.stringify(body)
  });

  test("rechaza sin el secreto correcto", async () => {
    const res = await handleHttp(request({ organizerId: ORGANIZER }, "otro"));
    assert.equal(res.statusCode, 401);
    assert.equal(validSecret(undefined, "x"), false);
    assert.equal(validSecret("x", ""), false);
  });

  test("responde 400 ante datos inválidos", async () => {
    const res = await handleHttp(request({ organizerId: "malo" }));
    assert.equal(res.statusCode, 400);
  });

  test("genera el reporte, lo sube a S3 y devuelve la clave", async () => {
    const uploads = [];
    const res = await handleHttp(request({ organizerId: ORGANIZER, format: "pdf" }), {
      db: fakeDb(),
      putObject: async (cmd) => uploads.push(cmd.input),
      now: new Date("2026-12-07T12:34:56Z")
    });

    assert.equal(res.statusCode, 201);
    const body = JSON.parse(res.body);
    assert.match(body.key, new RegExp(`^reports/${ORGANIZER}/20261207T123456-[0-9a-f]{6}\\.pdf$`));
    assert.equal(body.events, 2);
    assert.equal(uploads.length, 1);
    assert.equal(uploads[0].Bucket, "bucket-pruebas");
    assert.equal(uploads[0].Key, body.key);
    assert.equal(uploads[0].ContentType, "application/pdf");
    assert.equal(uploads[0].Body.length, body.size);
  });

  test("si S3 falla responde 500 sin detalles internos", async () => {
    const original = console.error;
    console.error = () => {};
    const res = await handleHttp(request({ organizerId: ORGANIZER, format: "csv" }), {
      db: fakeDb(),
      putObject: async () => { throw new Error("AccessDenied interno"); }
    });
    console.error = original;
    assert.equal(res.statusCode, 500);
    assert.ok(!res.body.includes("AccessDenied"));
  });
});
