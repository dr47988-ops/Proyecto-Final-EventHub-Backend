const assert = require("node:assert/strict");
const { after, before, beforeEach, describe, test } = require("node:test");
const { randomUUID } = require("node:crypto");
const request = require("supertest");
const mongoose = require("mongoose");

const app = require("../src/app");
const Event = require("../src/models/Event");
const Reservation = require("../src/models/Reservation");
const User = require("../src/models/User");
const { tokenFor, validEvent } = require("../tests/helpers");

const auth = (user) => ({ Authorization: "Bearer " + tokenFor(user) });

assert.ok(process.env.EVENTHUB_TEST_MONGO_URI, "Configura EVENTHUB_TEST_MONGO_URI para ejecutar la integración");

describe("Reservas con MongoDB replica set", () => {
  let organizer, otherOrganizer, attendee, otherAttendee, admin, event;

  before(async () => {
    await mongoose.connect(process.env.EVENTHUB_TEST_MONGO_URI, {
      dbName: "eventhub_test_" + randomUUID().replaceAll("-", ""),
      serverSelectionTimeoutMS: 5000
    });
    await Promise.all([Event.init(), Reservation.init(), User.init()]);
    [organizer, otherOrganizer, attendee, otherAttendee, admin] = await User.create([
      { name: "Organizador", email: "org@example.com", role: "organizer" },
      { name: "Otro organizador", email: "org2@example.com", role: "organizer" },
      { name: "Asistente", email: "guest@example.com" },
      { name: "Otro asistente", email: "guest2@example.com" },
      { name: "Administradora", email: "admin@example.com", role: "admin" }
    ]);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    event = await Event.create({ ...validEvent(), capacity: 1, status: "published", organizer });
  });

  const book = (user, quantity = 1) =>
    request(app).post("/api/reservations").set(auth(user)).send({ eventId: event.id, quantity });
  const verify = (user, code) =>
    request(app).post("/api/reservations/tickets/verify").set(auth(user)).send({ code });
  const cancel = (user, id) =>
    request(app).patch("/api/reservations/" + id + "/cancel").set(auth(user));

  test("Solo una solicitud concurrente obtiene el último cupo", async () => {
    const responses = await Promise.all([book(attendee), book(otherAttendee)]);
    assert.deepEqual(responses.map((res) => res.status).sort(), [201, 409]);
    assert.equal((await Event.findById(event.id)).reservedSeats, 1);
    assert.equal(await Reservation.countDocuments({ event: event.id }), 1);
  });

  test("Cancelar dos veces devuelve el cupo una sola vez y protege el historial", async () => {
    const { body: { reservation } } = await book(attendee);
    assert.equal((await cancel(otherAttendee, reservation._id)).status, 404);
    const history = await request(app).get("/api/reservations/mine").set(auth(otherAttendee));
    assert.equal(history.status, 200);
    assert.ok(history.body.reservations.every((item) => item._id !== reservation._id));

    const responses = await Promise.all([cancel(attendee, reservation._id), cancel(attendee, reservation._id)]);
    assert.deepEqual(responses.map((res) => res.status), [200, 200]);
    assert.equal((await Event.findById(event.id)).reservedSeats, 0);
    assert.equal((await verify(organizer, reservation.tickets[0].code)).status, 409);
    assert.equal((await book(otherAttendee)).status, 201);
  });

  test("Solo un verificador autorizado puede consumir el QR, una vez", async () => {
    const { body: { reservation } } = await book(attendee);
    const [{ code }] = reservation.tickets;
    assert.equal((await verify(otherOrganizer, code)).status, 404);
    assert.equal((await verify(attendee, code)).status, 403);
    const responses = await Promise.all([verify(organizer, code), verify(admin, code)]);
    assert.deepEqual(responses.map((res) => res.status).sort(), [200, 409]);
    assert.equal((await cancel(attendee, reservation._id)).status, 409);
    assert.ok((await Reservation.findById(reservation._id)).tickets[0].usedAt instanceof Date);
  });

  test("Las reservas alimentan las estadísticas y cancelar el evento invalida el QR", async () => {
    const { body: { reservation } } = await book(attendee);
    const { body: { events } } = await request(app).get("/api/organizer/stats").set(auth(organizer));
    assert.partialDeepStrictEqual(events.find((item) => item.id === event.id), { ticketsSold: 1, available: 0 });

    const cancelled = await request(app).patch("/api/events/" + event.id + "/cancel").set(auth(organizer));
    assert.equal(cancelled.status, 200);
    assert.equal((await verify(organizer, reservation.tickets[0].code)).status, 409);
    assert.equal((await book(attendee)).status, 409);
  });

  test("Protege las funciones administrativas e integra categorías en eventos", async () => {
    assert.equal((await request(app).get("/api/admin/stats").set(auth(attendee))).status, 403);
    assert.equal((await request(app).get("/api/admin/reservations").set(auth(admin))).status, 200);

    const category = () => request(app).put("/api/categories/cine").send({ name: "Cine" });
    assert.equal((await category().set(auth(organizer))).status, 403);
    assert.equal((await category().set(auth(admin))).status, 200);
    const catalog = await request(app).get("/api/categories");
    assert.equal(catalog.body.categories.cine, "Cine");

    const created = await request(app).post("/api/events").set(auth(organizer))
      .send({ ...validEvent(), category: "cine" });
    assert.equal(created.status, 201);
    assert.equal(created.body.event.category, "cine");
  });
});
