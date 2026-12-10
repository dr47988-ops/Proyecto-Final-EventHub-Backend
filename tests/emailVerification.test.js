const request = require("supertest");

// ======================================
// SIMULAR MODELOS Y SERVICIOS
// ======================================

jest.mock("../src/models/User", () => ({
  findOne: jest.fn(),
  findById: jest.fn(),
  create: jest.fn()
}));

jest.mock("../src/services/emailVerificationService", () => ({
  createEmailVerificationToken: jest.fn(),
  hashToken: jest.fn()
}));

jest.mock("../src/services/emailService", () => ({
  sendVerificationEmail: jest.fn(),
  sendPasswordResetEmail: jest.fn()
}));

jest.mock("@scalar/express-api-reference", () => ({
  apiReference: () => (req, res, next) => next()
}));

// ======================================
// IMPORTACIONES
// ======================================

const User = require("../src/models/User");

const {
  createEmailVerificationToken
} = require("../src/services/emailVerificationService");

const {
  sendVerificationEmail
} = require("../src/services/emailService");

const app = require("../src/app");

const endpoint = "/api/auth/resend-verification";

const usuarioPendiente = {
  _id: "usuario123",
  email: "daniela@test.com",
  isActive: true,
  isEmailVerified: false
};

const mensajeGenerico =
  "Si existe una cuenta activa pendiente de verificación, recibirás un nuevo enlace cuando el servicio de correo esté disponible.";

// ======================================
// PRUEBAS DE REENVÍO DE VERIFICACIÓN
// ======================================

describe("PRUEBAS DE REENVÍO DE VERIFICACIÓN - EVENTHUB", () => {

  beforeEach(() => {
    jest.resetAllMocks();
  });

  // ======================================
  // PRUEBA 1: REENVÍO CORRECTO
  // ======================================

  test("Debe reenviar el correo de verificación correctamente", async () => {

    User.findOne.mockResolvedValue(usuarioPendiente);

    createEmailVerificationToken.mockResolvedValue(
      "nuevo-token-verificacion"
    );

    sendVerificationEmail.mockResolvedValue(true);

    const response = await request(app)
      .post(endpoint)
      .send({
        email: "daniela@test.com"
      });

    expect(response.status).toBe(200);

    expect(User.findOne).toHaveBeenCalledWith({
      email: "daniela@test.com",
      isActive: true,
      isEmailVerified: false
    });

    expect(createEmailVerificationToken)
      .toHaveBeenCalledWith("usuario123");

    expect(sendVerificationEmail)
      .toHaveBeenCalledWith(
        "daniela@test.com",
        "nuevo-token-verificacion"
      );

    expect(response.body.message).toBe(mensajeGenerico);
  });

  // ======================================
  // PRUEBA 2: CORREO INEXISTENTE
  // ======================================

  test("Debe responder de forma genérica si el correo no existe", async () => {

    User.findOne.mockResolvedValue(null);

    const response = await request(app)
      .post(endpoint)
      .send({
        email: "inexistente@test.com"
      });

    expect(response.status).toBe(200);

    expect(response.body.message).toBe(mensajeGenerico);

    expect(createEmailVerificationToken)
      .not.toHaveBeenCalled();

    expect(sendVerificationEmail)
      .not.toHaveBeenCalled();
  });

  // ======================================
  // PRUEBA 3: CUENTA YA VERIFICADA
  // ======================================

  test("No debe reenviar correos a cuentas ya verificadas", async () => {

    const usuarioVerificado = {
      ...usuarioPendiente,
      isEmailVerified: true
    };

    User.findOne.mockImplementation(async (filter) => {
      return Object.entries(filter).every(
        ([key, value]) => usuarioVerificado[key] === value
      )
        ? usuarioVerificado
        : null;
    });

    const response = await request(app)
      .post(endpoint)
      .send({
        email: "daniela@test.com"
      });

    expect(response.status).toBe(200);

    expect(response.body.message).toBe(mensajeGenerico);

    expect(User.findOne).toHaveBeenCalledWith({
      email: "daniela@test.com",
      isActive: true,
      isEmailVerified: false
    });

    expect(createEmailVerificationToken)
      .not.toHaveBeenCalled();

    expect(sendVerificationEmail)
      .not.toHaveBeenCalled();
  });

  // ======================================
  // PRUEBA 4: CORREO INVÁLIDO
  // ======================================

  test("Debe rechazar una dirección de correo inválida", async () => {

    const response = await request(app)
      .post(endpoint)
      .send({
        email: "correo-invalido"
      });

    expect(response.status).toBe(400);

    expect(response.body.message)
      .toBe("Datos de entrada inválidos");

    expect(User.findOne).not.toHaveBeenCalled();

    expect(sendVerificationEmail)
      .not.toHaveBeenCalled();
  });

  // ======================================
  // PRUEBA 5: ERROR DEL SERVICIO DE CORREO
  // ======================================

  test("Debe manejar correctamente un error del servicio de correo", async () => {

    User.findOne.mockResolvedValue(usuarioPendiente);

    createEmailVerificationToken.mockResolvedValue(
      "token-prueba"
    );

    sendVerificationEmail.mockRejectedValue(
      new Error("Servicio de correo no disponible")
    );

    const consoleSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    try {
      const response = await request(app)
        .post(endpoint)
        .send({
          email: "daniela@test.com"
        });

      expect(response.status).toBe(200);

      expect(response.body.message).toBe(mensajeGenerico);

      expect(sendVerificationEmail)
        .toHaveBeenCalledTimes(1);

      expect(consoleSpy).toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  // ======================================
  // PRUEBA 6: LÍMITE DE SOLICITUDES
  // ======================================

  test("Debe bloquear solicitudes que excedan el límite permitido", async () => {

    const response = await request(app)
      .post(endpoint)
      .send({
        email: "daniela@test.com"
      });

    expect(response.status).toBe(429);

    expect(response.body.message).toContain(
      "Has realizado demasiadas solicitudes de verificación"
    );

    expect(User.findOne).not.toHaveBeenCalled();

    expect(sendVerificationEmail)
      .not.toHaveBeenCalled();
  });

});