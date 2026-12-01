const request = require("supertest");
const mongoose = require("mongoose");

jest.mock("@scalar/express-api-reference", () => ({
  apiReference: () => (req, res, next) => next()
}));

jest.mock("../src/models/User", () => ({ findById: jest.fn() }));
jest.mock("../src/models/Event", () => ({ CATEGORIES: ["music"], find: jest.fn() }));
jest.mock("../src/models/Comment", () => ({ aggregate: jest.fn() }));

const User = require("../src/models/User");
const Event = require("../src/models/Event");
const Comment = require("../src/models/Comment");
const app = require("../src/app");
const { users, mockUsers, tokenFor, chain } = require("./helpers");

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

const events = [
  { _id: "e1", title: "Jazz", date: new Date(), status: "published", capacity: 100, price: 1000 },
  { _id: "e2", title: "Rock", date: new Date(), status: "draft", capacity: 50, price: 0 }
];

describe("ESTADÍSTICAS DEL ORGANIZADOR - EVENTHUB", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsers(User);
    Event.find.mockReturnValue(chain(events));
    Comment.aggregate.mockResolvedValue([{ _id: "e1", average: 4.5, comments: 2 }]);
    mongoose.models.Reservation = {
      aggregate: jest.fn().mockResolvedValue([{ _id: "e1", reservations: 5, tickets: 25 }])
    };
  });

  afterAll(() => {
    delete mongoose.models.Reservation;
  });

  test("Requiere autenticación", async () => {
    const res = await request(app).get("/api/organizer/stats");
    expect(res.status).toBe(401);
  });

  test("Un asistente no tiene acceso", async () => {
    const res = await request(app).get("/api/organizer/stats").set(auth(users.attendee));
    expect(res.status).toBe(403);
  });

  test("Consulta solo los eventos del organizador", async () => {
    await request(app).get("/api/organizer/stats").set(auth(users.organizer));
    expect(Event.find).toHaveBeenCalledWith({ organizer: users.organizer._id });
  });

  test("Calcula ocupación, disponibilidad e ingresos por evento", async () => {
    const res = await request(app).get("/api/organizer/stats").set(auth(users.organizer));

    expect(res.status).toBe(200);
    expect(res.body.events[0]).toMatchObject({
      ticketsSold: 25,
      available: 75,
      occupancy: 25,
      revenue: 25000,
      averageRating: 4.5
    });
    expect(res.body.events[1]).toMatchObject({ ticketsSold: 0, available: 50, occupancy: 0 });
  });

  test("Calcula el resumen general", async () => {
    const res = await request(app).get("/api/organizer/stats").set(auth(users.organizer));

    expect(res.body.summary).toMatchObject({
      totalEvents: 2,
      published: 1,
      draft: 1,
      cancelled: 0,
      reservations: 5,
      ticketsSold: 25,
      revenue: 25000,
      occupancy: 16.7,
      averageRating: 4.5
    });
  });

  test("Filtra solo reservas confirmadas en la consulta de MongoDB", async () => {
    await request(app).get("/api/organizer/stats").set(auth(users.organizer));

    const pipeline = mongoose.models.Reservation.aggregate.mock.calls[0][0];
    expect(pipeline[0].$match.status).toBe("confirmed");
  });

  test("Funciona sin el módulo de reservas (todo en cero)", async () => {
    delete mongoose.models.Reservation;

    const res = await request(app).get("/api/organizer/stats").set(auth(users.organizer));

    expect(res.status).toBe(200);
    expect(res.body.summary.ticketsSold).toBe(0);
  });
});
