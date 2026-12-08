const request = require("supertest");

process.env.AWS_REGION = "us-east-1";
process.env.AWS_ACCESS_KEY_ID = "AKIATESTTESTTESTTEST";
process.env.AWS_SECRET_ACCESS_KEY = "secreto-de-prueba";
process.env.S3_BUCKET = "bucket-pruebas";

jest.mock("@scalar/express-api-reference", () => ({
  apiReference: () => (req, res, next) => next()
}));
jest.mock("../src/models/User", () => ({ findById: jest.fn() }));
jest.mock("../src/models/Report", () => ({ create: jest.fn(), find: jest.fn(), findById: jest.fn() }));

const User = require("../src/models/User");
const Report = require("../src/models/Report");
const app = require("../src/app");
const { users, mockUsers, tokenFor } = require("./helpers");

const auth = (user) => ({ Authorization: `Bearer ${tokenFor(user)}` });
const REPORT_ID = "907f1f77bcf86cd799439051";
const orgKey = `reports/${users.organizer._id}/20261207T120000-abcdef.pdf`;

const lambdaResponse = (status, body) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });

beforeEach(() => {
  jest.clearAllMocks();
  mockUsers(User);
  process.env.REPORTS_API_URL = "https://api.test/reports";
  process.env.REPORTS_API_SECRET = "secreto-compartido";
  global.fetch = jest.fn();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe("POST /api/reports", () => {
  test("Requiere autenticación y rol de organizador", async () => {
    expect((await request(app).post("/api/reports")).status).toBe(401);
    expect((await request(app).post("/api/reports").set(auth(users.attendee))).status).toBe(403);
  });

  test("Llama a API Gateway con el secreto y el organizador autenticado, y registra el reporte", async () => {
    fetch.mockReturnValue(lambdaResponse(201, { key: orgKey, format: "pdf", size: 1234, events: 3 }));
    Report.create.mockImplementation(async (data) => ({ _id: REPORT_ID, ...data }));

    const res = await request(app)
      .post("/api/reports")
      .set(auth(users.organizer))
      .send({ format: "pdf", from: "2027-01-01", organizerId: users.otherOrganizer._id });

    expect(res.status).toBe(201);
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe("https://api.test/reports");
    expect(options.method).toBe("POST");
    expect(options.headers["x-internal-secret"]).toBe("secreto-compartido");
    expect(JSON.parse(options.body)).toEqual({
      organizerId: users.organizer._id,
      format: "pdf",
      from: "2027-01-01T00:00:00.000Z"
    });
    expect(Report.create).toHaveBeenCalledWith(expect.objectContaining({
      owner: users.organizer._id, key: orgKey, source: "manual", size: 1234
    }));
  });

  test.each([
    [{ format: "xlsx" }],
    [{ from: "no-es-fecha" }],
    [{ from: "2027-02-01", to: "2027-01-01" }]
  ])("Rechaza solicitudes inválidas: %j", async (body) => {
    const res = await request(app).post("/api/reports").set(auth(users.organizer)).send(body);
    expect(res.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  test("Responde 502 si la Lambda falla y no registra nada", async () => {
    fetch.mockReturnValue(lambdaResponse(500, { message: "detalle interno" }));

    const res = await request(app).post("/api/reports").set(auth(users.organizer)).send({});

    expect(res.status).toBe(502);
    expect(res.body.message).not.toContain("interno");
    expect(Report.create).not.toHaveBeenCalled();
  });

  test("Responde 502 si API Gateway no responde", async () => {
    fetch.mockRejectedValue(new Error("timeout"));
    const res = await request(app).post("/api/reports").set(auth(users.organizer)).send({});
    expect(res.status).toBe(502);
  });

  test("No acepta una clave de otro organizador", async () => {
    fetch.mockReturnValue(lambdaResponse(201, { key: `reports/${users.otherOrganizer._id}/x.pdf` }));
    const res = await request(app).post("/api/reports").set(auth(users.organizer)).send({});
    expect(res.status).toBe(502);
    expect(Report.create).not.toHaveBeenCalled();
  });

  test("Responde 503 si el servicio no está configurado", async () => {
    delete process.env.REPORTS_API_URL;
    const res = await request(app).post("/api/reports").set(auth(users.organizer)).send({});
    expect(res.status).toBe(503);
  });
});

describe("GET /api/reports", () => {
  test("Lista solo los reportes del usuario", async () => {
    const query = { sort: jest.fn().mockReturnThis(), limit: jest.fn().mockResolvedValue([{ key: orgKey }]) };
    Report.find.mockReturnValue(query);

    const res = await request(app).get("/api/reports").set(auth(users.organizer));

    expect(res.status).toBe(200);
    expect(Report.find).toHaveBeenCalledWith({ owner: users.organizer._id });
    expect(res.body.reports).toHaveLength(1);
  });
});

describe("GET /api/reports/:id/download", () => {
  test("El dueño recibe una URL firmada que vence en 5 minutos", async () => {
    Report.findById.mockResolvedValue({ owner: users.organizer._id, key: orgKey });

    const res = await request(app).get(`/api/reports/${REPORT_ID}/download`).set(auth(users.organizer));

    expect(res.status).toBe(200);
    expect(res.body.url).toContain(`bucket-pruebas.s3.us-east-1.amazonaws.com/${orgKey}`);
    expect(res.body.url).toContain("X-Amz-Expires=300");
  });

  test("Otro organizador no puede descargarlo", async () => {
    Report.findById.mockResolvedValue({ owner: users.organizer._id, key: orgKey });
    const res = await request(app).get(`/api/reports/${REPORT_ID}/download`).set(auth(users.otherOrganizer));
    expect(res.status).toBe(404);
  });

  test("Un administrador puede descargarlo", async () => {
    Report.findById.mockResolvedValue({ owner: users.organizer._id, key: orgKey });
    const res = await request(app).get(`/api/reports/${REPORT_ID}/download`).set(auth(users.admin));
    expect(res.status).toBe(200);
  });

  test("Rechaza identificadores inválidos", async () => {
    const res = await request(app).get("/api/reports/abc/download").set(auth(users.organizer));
    expect(res.status).toBe(400);
  });
});
