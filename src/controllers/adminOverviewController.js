const User = require("../models/User");
const Event = require("../models/Event");
const Comment = require("../models/Comment");
const Reservation = require("../models/Reservation");

const stats = async (req, res) => {
  const [users, organizers, events, reservations, comments, [tickets]] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: "organizer" }),
    Event.countDocuments(),
    Reservation.countDocuments(),
    Comment.countDocuments(),
    Reservation.aggregate([
      { $match: { status: "confirmed" } },
      { $group: {
        _id: null,
        confirmed: { $sum: "$quantity" },
        used: { $sum: { $size: { $filter: { input: "$tickets", cond: { $ne: [{ $ifNull: ["$$this.usedAt", null] }, null] } } } } }
      } }
    ])
  ]);

  res.json({ users, organizers, events, reservations, comments, tickets: tickets?.confirmed ?? 0, used: tickets?.used ?? 0 });
};

const list = (model, fields, populate) => async (req, res) => {
  const page = Math.max(1, Math.min(10000, Math.floor(Number(req.query.page) || 1)));
  const query = model.find().select(fields).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20);
  if (populate) query.populate(populate);
  const [items, total] = await Promise.all([query, model.countDocuments()]);
  res.json({ items, page, pages: Math.ceil(total / 20) });
};

module.exports = {
  stats,
  events: list(Event, "title date status category organizer capacity reservedSeats", { path: "organizer", select: "name" }),
  reservations: list(Reservation, "eventTitle eventDate attendeeName quantity status event", { path: "event", select: "status" }),
  comments: list(Comment, "event user text rating", [{ path: "user", select: "name" }, { path: "event", select: "title" }])
};
