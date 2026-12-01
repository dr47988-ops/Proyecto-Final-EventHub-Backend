const request = require("supertest");
const mongoose = require("mongoose");

jest.mock("@scalar/express-api-reference", () => ({
  apiReference: () => (req, res, next) => next()
}));

jest.mock("../src/models/User", () => ({ findById: jest.fn() }));

jest.mock("../src/models/Event", () => ({
  CATEGORIES: ["music", "other"],
  findById: jest.fn()
}));

jest.mock("../src/models/Comment", () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn(),
  aggregate: jest.fn()
}));

const User = require("../src/models/User");
const Event = require("../src/models/Event");
const Comment = require("../src/models/Comment");
const app = require("../src/app");
const { users, EVENT_ID, COMMENT_ID, mockUsers, tokenFor, chain, makeEvent } = require("./helpers");

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });
const body = { rating: 5, text: "Excelente evento" };

const makeComment = (userId) => ({
  _id: COMMENT_ID,
  user: userId,
  rating: 4,
  text: "Bueno",
  save: jest.fn().mockResolvedValue(true),
  deleteOne: jest.fn().mockResolvedValue(true)
});

describe("COMENTARIOS Y CALIFICACIONES - EVENTHUB", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsers(User);
    delete mongoose.models.Reservation;
  });

  afterAll(() => {
    delete mongoose.models.Reservation;
  });

  describe("GET /api/events/:id/comments", () => {
    test("Devuelve comentarios y promedio", async () => {
      Comment.find.mockReturnValue(chain([{ rating: 5, text: "Genial" }]));
      Comment.aggregate.mockResolvedValue([{ _id: null, average: 4.26, total: 12 }]);

      const res = await request(app).get(`/api/events/${EVENT_ID}/comments`);

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ average: 4.3, total: 12, pages: 2 });
    });

    test("Sin comentarios el promedio es 0", async () => {
      Comment.find.mockReturnValue(chain([]));
      Comment.aggregate.mockResolvedValue([]);

      const res = await request(app).get(`/api/events/${EVENT_ID}/comments`);

      expect(res.body).toMatchObject({ average: 0, total: 0 });
    });

    test("Rechaza un identificador inválido", async () => {
      const res = await request(app).get("/api/events/abc/comments");
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/events/:id/comments", () => {
    beforeEach(() => {
      Event.findById.mockResolvedValue(makeEvent({ status: "published" }));
      Comment.findOne.mockResolvedValue(null);
      Comment.create.mockImplementation(async (data) => ({ _id: COMMENT_ID, ...data }));
    });

    test("Requiere autenticación", async () => {
      const res = await request(app).post(`/api/events/${EVENT_ID}/comments`).send(body);
      expect(res.status).toBe(401);
    });

    test("Un asistente puede comentar", async () => {
      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.attendee))
        .send(body);

      expect(res.status).toBe(201);
      expect(Comment.create).toHaveBeenCalledWith(
        expect.objectContaining({ user: users.attendee._id, rating: 5 })
      );
    });

    test("Rechaza calificaciones fuera de 1 a 5", async () => {
      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.attendee))
        .send({ rating: 6, text: "Hola" });

      expect(res.status).toBe(400);
    });

    test("Rechaza comentarios vacíos", async () => {
      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.attendee))
        .send({ rating: 3, text: "   " });

      expect(res.status).toBe(400);
    });

    test("El organizador no puede comentar su propio evento", async () => {
      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.organizer))
        .send(body);

      expect(res.status).toBe(403);
    });

    test("No se comenta un evento en borrador", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "draft" }));

      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.attendee))
        .send(body);

      expect(res.status).toBe(404);
    });

    test("Solo se comenta una vez por evento", async () => {
      Comment.findOne.mockResolvedValue(makeComment(users.attendee._id));

      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.attendee))
        .send(body);

      expect(res.status).toBe(409);
    });

    test("Exige reserva confirmada cuando existe el módulo de reservas", async () => {
      const findOne = jest.fn().mockResolvedValue(null);
      mongoose.models.Reservation = { findOne };

      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.attendee))
        .send(body);

      expect(res.status).toBe(403);
      expect(findOne).toHaveBeenCalledWith(
        expect.objectContaining({ user: users.attendee._id, status: "confirmed" })
      );
    });

    test("Con reserva confirmada sí puede comentar", async () => {
      mongoose.models.Reservation = { findOne: jest.fn().mockResolvedValue({ _id: "r1" }) };

      const res = await request(app)
        .post(`/api/events/${EVENT_ID}/comments`)
        .set(auth(users.attendee))
        .send(body);

      expect(res.status).toBe(201);
    });
  });

  describe("PUT /api/comments/:id", () => {
    test("El autor edita su comentario", async () => {
      const comment = makeComment(users.attendee._id);
      Comment.findById.mockResolvedValue(comment);

      const res = await request(app)
        .put(`/api/comments/${COMMENT_ID}`)
        .set(auth(users.attendee))
        .send({ rating: 2, text: "Cambié de opinión" });

      expect(res.status).toBe(200);
      expect(comment.rating).toBe(2);
      expect(comment.save).toHaveBeenCalled();
    });

    test("Otro usuario no puede editarlo", async () => {
      Comment.findById.mockResolvedValue(makeComment(users.attendee._id));

      const res = await request(app)
        .put(`/api/comments/${COMMENT_ID}`)
        .set(auth(users.otherOrganizer))
        .send(body);

      expect(res.status).toBe(403);
    });

    test("Ni el administrador edita comentarios ajenos", async () => {
      Comment.findById.mockResolvedValue(makeComment(users.attendee._id));

      const res = await request(app)
        .put(`/api/comments/${COMMENT_ID}`)
        .set(auth(users.admin))
        .send(body);

      expect(res.status).toBe(403);
    });

    test("Devuelve 404 si no existe", async () => {
      Comment.findById.mockResolvedValue(null);

      const res = await request(app)
        .put(`/api/comments/${COMMENT_ID}`)
        .set(auth(users.attendee))
        .send(body);

      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/comments/:id", () => {
    test("El autor elimina su comentario", async () => {
      const comment = makeComment(users.attendee._id);
      Comment.findById.mockResolvedValue(comment);

      const res = await request(app)
        .delete(`/api/comments/${COMMENT_ID}`)
        .set(auth(users.attendee));

      expect(res.status).toBe(200);
      expect(comment.deleteOne).toHaveBeenCalled();
    });

    test("Otro usuario no puede eliminarlo", async () => {
      const comment = makeComment(users.attendee._id);
      Comment.findById.mockResolvedValue(comment);

      const res = await request(app)
        .delete(`/api/comments/${COMMENT_ID}`)
        .set(auth(users.otherOrganizer));

      expect(res.status).toBe(403);
      expect(comment.deleteOne).not.toHaveBeenCalled();
    });

    test("El administrador puede moderar", async () => {
      const comment = makeComment(users.attendee._id);
      Comment.findById.mockResolvedValue(comment);

      const res = await request(app)
        .delete(`/api/comments/${COMMENT_ID}`)
        .set(auth(users.admin));

      expect(res.status).toBe(200);
    });
  });
});
