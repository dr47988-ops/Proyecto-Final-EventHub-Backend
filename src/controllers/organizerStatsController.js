const mongoose = require("mongoose");
const Event = require("../models/Event");
const Comment = require("../models/Comment");

const round = (n) => Math.round(n * 10) / 10;

// ======================================
// ESTADÍSTICAS DEL ORGANIZADOR
// Usa consultas de agregación sobre reservas y comentarios
// ======================================
const getOrganizerStats = async (req, res, next) => {
  try {
    const events = await Event.find({ organizer: req.user.id }).sort({ date: 1 });
    const eventIds = events.map((e) => e._id);

    // El modelo Reservation lo crea la Persona 3
    const Reservation = mongoose.models.Reservation;

    const [reservationStats, ratingStats] = await Promise.all([
      Reservation
        ? Reservation.aggregate([
            { $match: { event: { $in: eventIds }, status: "confirmed" } },
            {
              $group: {
                _id: "$event",
                reservations: { $sum: 1 },
                tickets: { $sum: "$quantity" }
              }
            }
          ])
        : [],
      Comment.aggregate([
        { $match: { event: { $in: eventIds } } },
        {
          $group: {
            _id: "$event",
            average: { $avg: "$rating" },
            comments: { $sum: 1 }
          }
        }
      ])
    ]);

    const resById = new Map(reservationStats.map((r) => [String(r._id), r]));
    const ratingById = new Map(ratingStats.map((r) => [String(r._id), r]));

    const eventsData = events.map((event) => {
      const reserved = resById.get(String(event._id));
      const rating = ratingById.get(String(event._id));
      const tickets = reserved ? reserved.tickets : 0;

      return {
        id: event._id,
        title: event.title,
        date: event.date,
        status: event.status,
        capacity: event.capacity,
        reservations: reserved ? reserved.reservations : 0,
        ticketsSold: tickets,
        available: Math.max(event.capacity - tickets, 0),
        occupancy: round((tickets / event.capacity) * 100),
        revenue: tickets * event.price,
        averageRating: rating ? round(rating.average) : 0,
        commentsCount: rating ? rating.comments : 0
      };
    });

    const count = (status) => events.filter((e) => e.status === status).length;
    const totalCapacity = eventsData.reduce((sum, e) => sum + e.capacity, 0);
    const totalTickets = eventsData.reduce((sum, e) => sum + e.ticketsSold, 0);
    const rated = eventsData.filter((e) => e.commentsCount > 0);

    return res.status(200).json({
      summary: {
        totalEvents: events.length,
        published: count("published"),
        draft: count("draft"),
        cancelled: count("cancelled"),
        reservations: eventsData.reduce((sum, e) => sum + e.reservations, 0),
        ticketsSold: totalTickets,
        revenue: eventsData.reduce((sum, e) => sum + e.revenue, 0),
        occupancy: totalCapacity ? round((totalTickets / totalCapacity) * 100) : 0,
        averageRating: rated.length
          ? round(rated.reduce((sum, e) => sum + e.averageRating, 0) / rated.length)
          : 0
      },
      events: eventsData
    });
  } catch (error) {
    next(error);
  }
};

module.exports = { getOrganizerStats };
