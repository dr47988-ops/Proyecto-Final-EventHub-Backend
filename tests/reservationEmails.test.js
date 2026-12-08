jest.mock("../src/models/Event");
jest.mock("../src/models/Reservation");
jest.mock("../src/models/User");
jest.mock("../src/services/emailService", () => ({
  isEmailConfigured: jest.fn(() => true),
  sendReservationConfirmedEmail: jest.fn(),
  sendReservationCancelledEmail: jest.fn()
}));

const mongoose = require("mongoose");
const Event = require("../src/models/Event");
const Reservation = require("../src/models/Reservation");
const User = require("../src/models/User");
const email = require("../src/services/emailService");
const { book, cancel } = require("../src/controllers/reservationController");

const EVENT_ID = "607f1f77bcf86cd799439021";
const RESERVATION_ID = "807f1f77bcf86cd799439041";
const attendee = { id: "507f1f77bcf86cd799439013", name: "Asistente", email: "att@test.com", role: "attendee" };
const admin = { id: "507f1f77bcf86cd799439014", name: "Admin", email: "admin@test.com", role: "admin" };

const response = () => {
  const res = {};
  res.status = jest.fn(() => res);
  res.json = jest.fn(() => res);
  return res;
};

// Espera a que terminen las promesas del envío en segundo plano
const flush = () => new Promise((resolve) => setImmediate(resolve));

const cancellable = () => ({
  _id: RESERVATION_ID,
  user: attendee.id,
  event: EVENT_ID,
  quantity: 2,
  status: "confirmed",
  tickets: [{ code: "a" }],
  save: jest.fn()
});

beforeEach(() => {
  jest.clearAllMocks();
  email.isEmailConfigured.mockReturnValue(true);
  jest.spyOn(mongoose.connection, "transaction").mockImplementation((fn) => fn({}));
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

describe("Correos de reservas", () => {
  test("Una reserva creada envía la confirmación al asistente", async () => {
    const created = { _id: RESERVATION_ID, eventTitle: "Concierto" };
    Event.findOneAndUpdate.mockResolvedValue({ title: "Concierto", date: new Date(), price: 10 });
    Reservation.create.mockResolvedValue([created]);
    const res = response();

    await book({ body: { eventId: EVENT_ID, quantity: 2 }, user: attendee }, res);
    await flush();

    expect(res.status).toHaveBeenCalledWith(201);
    expect(email.sendReservationConfirmedEmail).toHaveBeenCalledWith("att@test.com", created);
  });

  test("Si el correo falla, la reserva responde 201 igualmente", async () => {
    Event.findOneAndUpdate.mockResolvedValue({ title: "Concierto", date: new Date(), price: 10 });
    Reservation.create.mockResolvedValue([{ _id: RESERVATION_ID }]);
    email.sendReservationConfirmedEmail.mockRejectedValue(new Error("SES caído"));
    const res = response();

    await book({ body: { eventId: EVENT_ID, quantity: 1 }, user: attendee }, res);
    await flush();

    expect(res.status).toHaveBeenCalledWith(201);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("confirmación"), "SES caído");
  });

  test("Sin cupos no se envía ningún correo", async () => {
    Event.findOneAndUpdate.mockResolvedValue(null);
    const res = response();

    await book({ body: { eventId: EVENT_ID, quantity: 1 }, user: attendee }, res);
    await flush();

    expect(res.status).toHaveBeenCalledWith(409);
    expect(email.sendReservationConfirmedEmail).not.toHaveBeenCalled();
  });

  test("Sin SES configurado no se intenta enviar", async () => {
    email.isEmailConfigured.mockReturnValue(false);
    Event.findOneAndUpdate.mockResolvedValue({ title: "Concierto", date: new Date(), price: 10 });
    Reservation.create.mockResolvedValue([{ _id: RESERVATION_ID }]);

    await book({ body: { eventId: EVENT_ID, quantity: 1 }, user: attendee }, response());
    await flush();

    expect(email.sendReservationConfirmedEmail).not.toHaveBeenCalled();
  });

  test("Cuando un administrador cancela, el correo va al dueño de la reserva", async () => {
    const reservation = cancellable();
    Reservation.findOne.mockReturnValue({ session: () => Promise.resolve(reservation) });
    Event.updateOne.mockResolvedValue({ matchedCount: 1 });
    User.findById.mockReturnValue({ select: () => Promise.resolve({ email: "att@test.com" }) });
    const res = response();

    await cancel({ params: { id: RESERVATION_ID }, user: admin }, res);
    await flush();

    expect(res.status).toHaveBeenCalledWith(200);
    expect(User.findById).toHaveBeenCalledWith(attendee.id);
    expect(email.sendReservationCancelledEmail).toHaveBeenCalledWith("att@test.com", reservation);
  });

  test("Cancelar una reserva ya cancelada no repite el correo", async () => {
    Reservation.findOne.mockReturnValue({
      session: () => Promise.resolve({ ...cancellable(), status: "cancelled" })
    });
    const res = response();

    await cancel({ params: { id: RESERVATION_ID }, user: attendee }, res);
    await flush();

    expect(res.status).toHaveBeenCalledWith(200);
    expect(email.sendReservationCancelledEmail).not.toHaveBeenCalled();
  });

  test("Una cancelación rechazada no envía correo", async () => {
    Reservation.findOne.mockReturnValue({ session: () => Promise.resolve(cancellable()) });
    Event.updateOne.mockResolvedValue({ matchedCount: 0 });
    const res = response();

    await cancel({ params: { id: RESERVATION_ID }, user: attendee }, res);
    await flush();

    expect(res.status).toHaveBeenCalledWith(409);
    expect(email.sendReservationCancelledEmail).not.toHaveBeenCalled();
  });
});
