const mongoose = require("mongoose");
const Event = require("../models/Event");
const Comment = require("../models/Comment");

// El modelo Reservation lo crea la Persona 3.
// Se espera: { event, user, quantity, status: "confirmed" | "cancelled" }
const getReservationModel = () => mongoose.models.Reservation;

// ======================================
// LISTAR COMENTARIOS DE UN EVENTO + PROMEDIO
// ======================================
const getComments = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Identificador de evento inválido" });
    }

    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = 10;
    const eventId = new mongoose.Types.ObjectId(id);

    const [comments, stats] = await Promise.all([
      Comment.find({ event: eventId })
        .populate("user", "name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Comment.aggregate([
        { $match: { event: eventId } },
        { $group: { _id: null, average: { $avg: "$rating" }, total: { $sum: 1 } } }
      ])
    ]);

    const average = stats[0] ? Math.round(stats[0].average * 10) / 10 : 0;
    const total = stats[0] ? stats[0].total : 0;

    return res.status(200).json({
      comments,
      average,
      total,
      page,
      pages: Math.ceil(total / limit)
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// CREAR COMENTARIO
// Reglas: evento publicado, no ser el organizador,
// tener una reserva confirmada y comentar una sola vez
// ======================================
const createComment = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Identificador de evento inválido" });
    }

    const event = await Event.findById(id);

    if (!event || event.status !== "published") {
      return res.status(404).json({ message: "Evento no encontrado" });
    }

    if (String(event.organizer) === req.user.id) {
      return res.status(403).json({
        message: "El organizador no puede comentar su propio evento"
      });
    }

    const Reservation = getReservationModel();

    if (Reservation) {
      const reservation = await Reservation.findOne({
        event: event._id,
        user: req.user.id,
        status: "confirmed"
      });

      if (!reservation) {
        return res.status(403).json({
          message: "Debes tener una reserva confirmada para comentar"
        });
      }
    }

    const existing = await Comment.findOne({ event: event._id, user: req.user.id });

    if (existing) {
      return res.status(409).json({
        message: "Ya comentaste este evento. Puedes editar tu comentario"
      });
    }

    const comment = await Comment.create({
      event: event._id,
      user: req.user.id,
      rating: req.body.rating,
      text: req.body.text
    });

    return res.status(201).json({
      message: "Comentario creado correctamente",
      comment
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// EDITAR COMENTARIO PROPIO
// ======================================
const updateComment = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Identificador de comentario inválido" });
    }

    const comment = await Comment.findById(id);

    if (!comment) {
      return res.status(404).json({ message: "Comentario no encontrado" });
    }

    if (String(comment.user) !== req.user.id) {
      return res.status(403).json({
        message: "Solo puedes editar tus propios comentarios"
      });
    }

    comment.rating = req.body.rating;
    comment.text = req.body.text;
    await comment.save();

    return res.status(200).json({
      message: "Comentario actualizado correctamente",
      comment
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// ELIMINAR COMENTARIO
// El autor puede borrar el suyo; el admin puede moderar cualquiera
// ======================================
const deleteComment = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Identificador de comentario inválido" });
    }

    const comment = await Comment.findById(id);

    if (!comment) {
      return res.status(404).json({ message: "Comentario no encontrado" });
    }

    const isOwner = String(comment.user) === req.user.id;

    if (!isOwner && req.user.role !== "admin") {
      return res.status(403).json({
        message: "Solo puedes eliminar tus propios comentarios"
      });
    }

    await comment.deleteOne();

    return res.status(200).json({ message: "Comentario eliminado correctamente" });
  } catch (error) {
    next(error);
  }
};

module.exports = { getComments, createComment, updateComment, deleteComment };
