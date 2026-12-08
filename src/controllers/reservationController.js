const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const Event = require("../models/Event");
const Reservation = require("../models/Reservation");
const User = require("../models/User");
const {
  isEmailConfigured,
  sendReservationConfirmedEmail,
  sendReservationCancelledEmail
} = require("../services/emailService");

// Envía el correo sin retrasar la respuesta: si falla, la reserva no se ve afectada.
const notify = (label, task) => {
  if (!isEmailConfigured()) return;
  Promise.resolve()
    .then(task)
    .catch((error) => console.error(`Error al enviar ${label}:`, error.message));
};

const book = async (req, res) => {
  const { eventId, quantity } = req.body ?? {};
  if (!mongoose.isObjectIdOrHexString(eventId) ||
      !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    return res.status(400).json({ message: "Indica un evento y entre 1 y 20 entradas" });
  }

  const reservation = await mongoose.connection.transaction(async (session) => {
    // La modificación del evento serializa las reservas que compiten por sus cupos.
    const event = await Event.findOneAndUpdate({
      _id: eventId,
      status: "published",
      date: { $gt: new Date() },
      $expr: { $gte: [{ $subtract: ["$capacity", { $ifNull: ["$reservedSeats", 0] }] }, quantity] }
    }, { $inc: { reservedSeats: quantity } }, { session });

    if (!event) return null;

    const [created] = await Reservation.create([{
      event: eventId,
      user: req.user.id,
      quantity,
      attendeeName: req.user.name,
      eventTitle: event.title,
      eventDate: event.date,
      unitPrice: event.price,
      tickets: Array.from({ length: quantity }, () => ({ code: randomUUID() }))
    }], { session });

    return created;
  });

  if (!reservation) {
    return res.status(409).json({ message: "El evento no admite la reserva o no tiene suficientes cupos" });
  }

  notify("confirmación de reserva", () => sendReservationConfirmedEmail(req.user.email, reservation));
  return res.status(201).json({ reservation });
};

const history = async (req, res) => {
  const page = Math.max(1, Math.min(10000, Math.floor(Number(req.query.page) || 1)));
  const filter = { user: req.user.id };
  const [reservations, total] = await Promise.all([
    Reservation.find(filter).populate("event", "title date status")
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20),
    Reservation.countDocuments(filter)
  ]);
  res.json({ reservations, page, pages: Math.ceil(total / 20) });
};

const cancel = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ message: "Identificador de reserva inválido" });
  }

  const result = await mongoose.connection.transaction(async (session) => {
    const filter = { _id: id };
    if (req.user.role !== "admin") filter.user = req.user.id;
    const reservation = await Reservation.findOne(filter).session(session);
    if (!reservation) return { status: 404 };
    if (reservation.status === "cancelled") return { status: 200 };
    if (reservation.tickets.some((ticket) => ticket.usedAt)) return { status: 409 };

    const event = await Event.updateOne({
      _id: reservation.event,
      $or: [{ status: "cancelled" }, { date: { $gt: new Date() } }]
    }, { $inc: { reservedSeats: -reservation.quantity } }, { session });
    if (!event.matchedCount) return { status: 409 };

    reservation.status = "cancelled";
    reservation.cancelledAt = new Date();
    await reservation.save({ session });
    return { status: 200, cancelled: reservation };
  });

  const messages = {
    200: "Reserva cancelada",
    404: "Reserva no encontrada",
    409: "El evento ya empezó o una de las entradas ya fue utilizada"
  };
  if (result.cancelled) {
    const reservation = result.cancelled;
    notify("cancelación de reserva", async () => {
      // Si cancela un administrador, el correo va al dueño de la reserva.
      const owner = await User.findById(reservation.user).select("email");
      if (owner?.email) await sendReservationCancelledEmail(owner.email, reservation);
    });
  }
  res.status(result.status).json({ message: messages[result.status] });
};

const verify = async (req, res) => {
  const code = req.body?.code;
  if (typeof code !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(code)) {
    return res.status(400).json({ message: "Código de entrada inválido" });
  }

  const result = await mongoose.connection.transaction(async (session) => {
    const reservation = await Reservation.findOne({ "tickets.code": code }).session(session);
    if (!reservation) return { status: 404, message: "Entrada no encontrada" };

    const event = await Event.findById(reservation.event).session(session);
    if (req.user.role !== "admin" && String(event?.organizer) !== req.user.id) {
      return { status: 404, message: "Entrada no encontrada" };
    }

    const ticket = reservation.tickets.find((item) => item.code === code);
    if (event?.status !== "published" || reservation.status !== "confirmed" || ticket.usedAt) {
      return { status: 409, message: "La entrada fue utilizada o ya no es válida" };
    }

    // Bloquea el documento del evento para que una cancelación concurrente ordene con la verificación.
    await Event.updateOne({ _id: event._id }, { $inc: { ticketChecks: 1 } }, { session });
    ticket.usedAt = new Date();
    await reservation.save({ session });

    return {
      status: 200,
      message: "Entrada verificada",
      ticket: { attendeeName: reservation.attendeeName, eventTitle: event.title, usedAt: ticket.usedAt }
    };
  });
  const { status, ...body } = result;
  res.status(status).json(body);
};

module.exports = { book, history, cancel, verify };
