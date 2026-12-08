const mongoose = require("mongoose");

const ticketSchema = new mongoose.Schema({
  code: { type: String, required: true },
  usedAt: Date
}, { _id: false });

const reservationSchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", required: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  quantity: { type: Number, required: true, min: 1 },
  status: { type: String, enum: ["confirmed", "cancelled"], default: "confirmed" },
  attendeeName: { type: String, required: true },
  eventTitle: { type: String, required: true },
  eventDate: { type: Date, required: true },
  unitPrice: { type: Number, required: true },
  tickets: [ticketSchema],
  cancelledAt: Date,
  // Lo marca la tarea diaria (Lambda) para enviar el recordatorio una sola vez
  reminderSentAt: { type: Date, default: null }
}, { timestamps: true });

reservationSchema.index({ event: 1, user: 1, status: 1 });
reservationSchema.index({ user: 1, createdAt: -1 });
reservationSchema.index({ "tickets.code": 1 }, { unique: true });

module.exports = mongoose.model("Reservation", reservationSchema);
