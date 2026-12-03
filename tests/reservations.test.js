const request = require("supertest");

jest.mock("@scalar/express-api-reference", () => ({
  apiReference: () => (req, res, next) => next()
}));

const app = require("../src/app");

test("Las reservas y la administración requieren autenticación", async () => {
  const responses = await Promise.all([
    request(app).post("/api/reservations"),
    request(app).get("/api/reservations/mine"),
    request(app).post("/api/reservations/tickets/verify"),
    request(app).get("/api/admin/stats"),
    request(app).put("/api/categories/cine")
  ]);
  expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401, 401]);
});
