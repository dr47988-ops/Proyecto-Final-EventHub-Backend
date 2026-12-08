const request = require("supertest");

// Credenciales falsas: firmar URLs es un cálculo local, no se llama a AWS.
process.env.AWS_REGION = "us-east-1";
process.env.AWS_ACCESS_KEY_ID = "AKIATESTTESTTESTTEST";
process.env.AWS_SECRET_ACCESS_KEY = "secreto-de-prueba";
process.env.S3_BUCKET = "bucket-pruebas";

jest.mock("@scalar/express-api-reference", () => ({
  apiReference: () => (req, res, next) => next()
}));
jest.mock("../src/models/Category", () => ({ exists: jest.fn().mockResolvedValue(null) }));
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
const { users, EVENT_ID, mockUsers, tokenFor, chain, validEvent, makeEvent } = require("./helpers");

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });
const UUID = "0b0c3e1a-1111-4222-8333-444455556666";
const ownKey = `events/images/${users.organizer._id}/${UUID}.jpg`;
const otherKey = `events/images/${users.otherOrganizer._id}/${UUID}.png`;

beforeEach(() => {
  jest.clearAllMocks();
  mockUsers(User);
});

describe("POST /api/uploads/event-image", () => {
  const upload = (user, body) => {
    const req = request(app).post("/api/uploads/event-image");
    if (user) req.set(auth(user));
    return req.send(body);
  };

  test("Requiere autenticación", async () => {
    expect((await upload(null, { contentType: "image/png", size: 100 })).status).toBe(401);
  });

  test("Un asistente no puede subir imágenes", async () => {
    expect((await upload(users.attendee, { contentType: "image/png", size: 100 })).status).toBe(403);
  });

  test.each([
    [{ contentType: "image/gif", size: 100 }],
    [{ contentType: "application/pdf", size: 100 }],
    [{ contentType: "image/png", size: 0 }],
    [{ contentType: "image/png", size: 5 * 1024 * 1024 + 1 }],
    [{ contentType: "image/png", size: "100" }],
    [{}]
  ])("Rechaza tipo o tamaño inválido: %j", async (body) => {
    expect((await upload(users.organizer, body)).status).toBe(400);
  });

  test("Devuelve una subida firmada con límite de tamaño y clave del usuario", async () => {
    const res = await upload(users.organizer, { contentType: "image/webp", size: 2048 });

    expect(res.status).toBe(201);
    expect(res.body.url).toContain("bucket-pruebas");
    expect(res.body.key).toMatch(new RegExp(`^events/images/${users.organizer._id}/[0-9a-f-]{36}\\.webp$`));
    expect(res.body.fields).toEqual(expect.objectContaining({
      key: res.body.key,
      "Content-Type": "image/webp",
      Policy: expect.any(String),
      "X-Amz-Signature": expect.any(String)
    }));

    const policy = JSON.parse(Buffer.from(res.body.fields.Policy, "base64").toString());
    expect(policy.conditions).toEqual(expect.arrayContaining([
      ["content-length-range", 1, 5 * 1024 * 1024],
      ["eq", "$Content-Type", "image/webp"]
    ]));
  });
});

describe("Imágenes de eventos en S3", () => {
  test("Crear un evento con una imagen propia guarda la clave y responde una URL firmada", async () => {
    Event.create.mockImplementation(async (data) => ({ _id: EVENT_ID, ...data }));

    const res = await request(app)
      .post("/api/events")
      .set(auth(users.organizer))
      .send({ ...validEvent(), imageUrl: "https://externa.com/a.jpg", imageKey: ownKey });

    expect(res.status).toBe(201);
    expect(Event.create).toHaveBeenCalledWith(expect.objectContaining({ imageKey: ownKey, imageUrl: "" }));
    expect(res.body.event.imageUrl).toContain(`bucket-pruebas.s3.us-east-1.amazonaws.com/${ownKey}`);
    expect(res.body.event.imageUrl).toContain("X-Amz-Expires=3600");
  });

  test("No permite usar una imagen subida por otro usuario", async () => {
    const res = await request(app)
      .post("/api/events")
      .set(auth(users.organizer))
      .send({ ...validEvent(), imageKey: otherKey });

    expect(res.status).toBe(403);
    expect(Event.create).not.toHaveBeenCalled();
  });

  test("Rechaza claves con otro formato", async () => {
    const res = await request(app)
      .post("/api/events")
      .set(auth(users.organizer))
      .send({ ...validEvent(), imageKey: "reports/otro/archivo.pdf" });

    expect(res.status).toBe(400);
  });

  test("Al editar se puede conservar la imagen actual aunque la haya subido otro", async () => {
    const event = makeEvent({ imageKey: otherKey });
    Event.findById.mockResolvedValue(event);

    const res = await request(app)
      .put(`/api/events/${EVENT_ID}`)
      .set(auth(users.admin))
      .send({ title: "Nuevo título", imageKey: otherKey });

    expect(res.status).toBe(200);
    expect(event.imageKey).toBe(otherKey);
  });

  test("Una clave vacía quita la imagen subida", async () => {
    const event = makeEvent({ imageKey: ownKey });
    Event.findById.mockResolvedValue(event);

    const res = await request(app)
      .put(`/api/events/${EVENT_ID}`)
      .set(auth(users.organizer))
      .send({ imageKey: "" });

    expect(res.status).toBe(200);
    expect(event.imageKey).toBeUndefined();
  });

  test("El catálogo firma las imágenes de S3 y conserva las URL externas", async () => {
    Event.find.mockReturnValue(chain([
      { _id: EVENT_ID, title: "Con S3", imageKey: ownKey, imageUrl: "" },
      { _id: EVENT_ID, title: "Externa", imageUrl: "https://externa.com/a.jpg" }
    ]));
    Event.countDocuments.mockResolvedValue(2);

    const res = await request(app).get("/api/events");

    expect(res.status).toBe(200);
    expect(res.body.events[0].imageUrl).toContain("X-Amz-Signature=");
    expect(res.body.events[1].imageUrl).toBe("https://externa.com/a.jpg");
  });
});
