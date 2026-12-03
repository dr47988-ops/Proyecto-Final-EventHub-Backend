const request = require("supertest");

jest.mock("../src/models/Category", () => ({ exists: jest.fn().mockResolvedValue(null) }));

jest.mock("@scalar/express-api-reference", () => ({
  apiReference: () => (req, res, next) => next()
}));

jest.mock("../src/models/User", () => ({ findById: jest.fn() }));

jest.mock("../src/models/Event", () => ({
  CATEGORIES: ["music", "sports", "technology", "art", "food", "business", "education", "other"],
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
  countDocuments: jest.fn()
}));

const User = require("../src/models/User");
const Event = require("../src/models/Event");
const app = require("../src/app");
const {
  users,
  EVENT_ID,
  mockUsers,
  tokenFor,
  chain,
  futureDate,
  validEvent,
  makeEvent
} = require("./helpers");

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });

describe("EVENTOS - EVENTHUB", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUsers(User);
  });

  // ---------- CREAR ----------
  describe("POST /api/events", () => {
    test("Rechaza solicitudes sin token", async () => {
      const res = await request(app).post("/api/events").send(validEvent());
      expect(res.status).toBe(401);
    });

    test("Un asistente no puede crear eventos", async () => {
      const res = await request(app)
        .post("/api/events")
        .set(auth(users.attendee))
        .send(validEvent());
      expect(res.status).toBe(403);
    });

    test("Un organizador crea un evento en borrador", async () => {
      Event.create.mockImplementation(async (data) => ({ _id: EVENT_ID, ...data }));

      const res = await request(app)
        .post("/api/events")
        .set(auth(users.organizer))
        .send(validEvent());

      expect(res.status).toBe(201);
      expect(Event.create).toHaveBeenCalledWith(
        expect.objectContaining({ organizer: users.organizer._id, status: "draft" })
      );
    });

    test("No permite asignar otro organizador ni otro estado", async () => {
      Event.create.mockImplementation(async (data) => ({ _id: EVENT_ID, ...data }));

      await request(app)
        .post("/api/events")
        .set(auth(users.organizer))
        .send({ ...validEvent(), organizer: users.admin._id, status: "published" });

      expect(Event.create).toHaveBeenCalledWith(
        expect.objectContaining({ organizer: users.organizer._id, status: "draft" })
      );
    });

    test("Rechaza datos inválidos", async () => {
      const res = await request(app)
        .post("/api/events")
        .set(auth(users.organizer))
        .send({ ...validEvent(), capacity: 0, category: "otra", price: -5 });

      expect(res.status).toBe(400);
      expect(Event.create).not.toHaveBeenCalled();
    });

    test("Rechaza fechas pasadas", async () => {
      const res = await request(app)
        .post("/api/events")
        .set(auth(users.organizer))
        .send({ ...validEvent(), date: futureDate(-2) });

      expect(res.status).toBe(400);
    });

    test("Rechaza campos obligatorios faltantes", async () => {
      const res = await request(app)
        .post("/api/events")
        .set(auth(users.organizer))
        .send({ title: "Solo título" });

      expect(res.status).toBe(400);
    });
  });

  // ---------- LISTAR ----------
  describe("GET /api/events", () => {
    beforeEach(() => {
      Event.find.mockReturnValue(chain([{ _id: EVENT_ID, title: "Festival" }]));
      Event.countDocuments.mockResolvedValue(25);
    });

    test("Es público y devuelve paginación", async () => {
      const res = await request(app).get("/api/events?page=2&limit=10");

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ total: 25, page: 2, pages: 3 });
    });

    test("Solo consulta eventos publicados y futuros", async () => {
      await request(app).get("/api/events");

      const filter = Event.find.mock.calls[0][0];
      expect(filter.status).toBe("published");
      expect(filter.date.$gte).toBeInstanceOf(Date);
    });

    test("Aplica búsqueda y filtros", async () => {
      await request(app).get(
        "/api/events?q=jazz&category=music&city=jose&minPrice=1000&maxPrice=20000"
      );

      const filter = Event.find.mock.calls[0][0];
      expect(filter.category).toBe("music");
      expect(filter.price).toEqual({ $gte: 1000, $lte: 20000 });
      expect(filter.$or).toHaveLength(2);
      expect(filter.city).toBeInstanceOf(RegExp);
    });

    test("La búsqueda escapa caracteres especiales", async () => {
      const res = await request(app).get("/api/events?q=.*(");
      expect(res.status).toBe(200);
    });

    test("Rechaza filtros inválidos", async () => {
      const res = await request(app).get("/api/events?category=xyz&sort=raro&limit=500");
      expect(res.status).toBe(400);
    });
  });

  // ---------- DETALLE ----------
  describe("GET /api/events/:id", () => {
    test("Rechaza un identificador inválido", async () => {
      const res = await request(app).get("/api/events/123");
      expect(res.status).toBe(400);
    });

    test("Devuelve 404 si no existe", async () => {
      Event.findById.mockResolvedValue(null);
      const res = await request(app).get(`/api/events/${EVENT_ID}`);
      expect(res.status).toBe(404);
    });

    test("Un visitante ve un evento publicado", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "published" }));
      const res = await request(app).get(`/api/events/${EVENT_ID}`);
      expect(res.status).toBe(200);
    });

    test("Un visitante no ve un borrador", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "draft" }));
      const res = await request(app).get(`/api/events/${EVENT_ID}`);
      expect(res.status).toBe(404);
    });

    test("El organizador sí ve su borrador", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "draft" }));
      const res = await request(app)
        .get(`/api/events/${EVENT_ID}`)
        .set(auth(users.organizer));
      expect(res.status).toBe(200);
    });

    test("Otro organizador no ve el borrador", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "draft" }));
      const res = await request(app)
        .get(`/api/events/${EVENT_ID}`)
        .set(auth(users.otherOrganizer));
      expect(res.status).toBe(404);
    });
  });

  // ---------- MIS EVENTOS ----------
  describe("GET /api/events/mine", () => {
    test("Devuelve solo los eventos del organizador autenticado", async () => {
      Event.find.mockReturnValue(chain([makeEvent()]));

      const res = await request(app).get("/api/events/mine").set(auth(users.organizer));

      expect(res.status).toBe(200);
      expect(Event.find).toHaveBeenCalledWith({ organizer: users.organizer._id });
    });

    test("Un asistente no tiene acceso", async () => {
      const res = await request(app).get("/api/events/mine").set(auth(users.attendee));
      expect(res.status).toBe(403);
    });
  });

  // ---------- EDITAR ----------
  describe("PUT /api/events/:id", () => {
    test("El organizador edita su evento", async () => {
      const event = makeEvent();
      Event.findById.mockResolvedValue(event);

      const res = await request(app)
        .put(`/api/events/${EVENT_ID}`)
        .set(auth(users.organizer))
        .send({ title: "Nuevo título", capacity: 300 });

      expect(res.status).toBe(200);
      expect(event.title).toBe("Nuevo título");
      expect(event.capacity).toBe(300);
      expect(event.save).toHaveBeenCalled();
    });

    test("Otro organizador no puede editarlo", async () => {
      Event.findById.mockResolvedValue(makeEvent());

      const res = await request(app)
        .put(`/api/events/${EVENT_ID}`)
        .set(auth(users.otherOrganizer))
        .send({ title: "Intento" });

      expect(res.status).toBe(403);
    });

    test("Un administrador sí puede editarlo", async () => {
      Event.findById.mockResolvedValue(makeEvent());

      const res = await request(app)
        .put(`/api/events/${EVENT_ID}`)
        .set(auth(users.admin))
        .send({ title: "Editado por admin" });

      expect(res.status).toBe(200);
    });

    test("No se puede cambiar el organizador ni el estado", async () => {
      const event = makeEvent();
      Event.findById.mockResolvedValue(event);

      await request(app)
        .put(`/api/events/${EVENT_ID}`)
        .set(auth(users.organizer))
        .send({ organizer: users.admin._id, status: "published" });

      expect(event.organizer).toBe(users.organizer._id);
      expect(event.status).toBe("draft");
    });

    test("No se edita un evento cancelado", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "cancelled" }));

      const res = await request(app)
        .put(`/api/events/${EVENT_ID}`)
        .set(auth(users.organizer))
        .send({ title: "Nuevo" });

      expect(res.status).toBe(400);
    });

    test("Rechaza datos inválidos", async () => {
      const res = await request(app)
        .put(`/api/events/${EVENT_ID}`)
        .set(auth(users.organizer))
        .send({ price: -1 });

      expect(res.status).toBe(400);
    });
  });

  // ---------- PUBLICAR / CANCELAR ----------
  describe("PATCH publicar y cancelar", () => {
    test("Publica un borrador", async () => {
      const event = makeEvent();
      Event.findById.mockResolvedValue(event);

      const res = await request(app)
        .patch(`/api/events/${EVENT_ID}/publish`)
        .set(auth(users.organizer));

      expect(res.status).toBe(200);
      expect(event.status).toBe("published");
    });

    test("No publica un evento ya publicado", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "published" }));

      const res = await request(app)
        .patch(`/api/events/${EVENT_ID}/publish`)
        .set(auth(users.organizer));

      expect(res.status).toBe(400);
    });

    test("Otro organizador no puede publicar", async () => {
      Event.findById.mockResolvedValue(makeEvent());

      const res = await request(app)
        .patch(`/api/events/${EVENT_ID}/publish`)
        .set(auth(users.otherOrganizer));

      expect(res.status).toBe(403);
    });

    test("Cancela un evento publicado", async () => {
      const event = makeEvent({ status: "published" });
      Event.findById.mockResolvedValue(event);

      const res = await request(app)
        .patch(`/api/events/${EVENT_ID}/cancel`)
        .set(auth(users.organizer));

      expect(res.status).toBe(200);
      expect(event.status).toBe("cancelled");
    });

    test("No cancela dos veces", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "cancelled" }));

      const res = await request(app)
        .patch(`/api/events/${EVENT_ID}/cancel`)
        .set(auth(users.organizer));

      expect(res.status).toBe(400);
    });

    test("Otro organizador no puede cancelar", async () => {
      Event.findById.mockResolvedValue(makeEvent({ status: "published" }));

      const res = await request(app)
        .patch(`/api/events/${EVENT_ID}/cancel`)
        .set(auth(users.otherOrganizer));

      expect(res.status).toBe(403);
    });
  });
});
