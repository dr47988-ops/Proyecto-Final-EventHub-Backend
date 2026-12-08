import { ObjectId } from "mongodb";

const round = (n) => Math.round(n * 10) / 10;

// Obtiene de MongoDB los datos del reporte de un organizador.
// Si se indica un periodo, solo incluye los eventos cuya fecha cae en él.
export async function buildReport(db, { organizerId, from, to }) {
  const organizer = new ObjectId(organizerId);

  const filter = { organizer };
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = from;
    if (to) filter.date.$lte = to;
  }

  const [user, events] = await Promise.all([
    db.collection("users").findOne({ _id: organizer }, { projection: { name: 1, email: 1 } }),
    db.collection("events")
      .find(filter, { projection: { title: 1, date: 1, status: 1, city: 1, capacity: 1, price: 1 } })
      .sort({ date: 1 })
      .toArray()
  ]);

  const stats = events.length
    ? await db.collection("reservations").aggregate([
        { $match: { event: { $in: events.map((e) => e._id) } } },
        {
          $group: {
            _id: "$event",
            confirmed: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] } },
            cancelled: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
            tickets: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, "$quantity", 0] } },
            revenue: {
              $sum: {
                $cond: [{ $eq: ["$status", "confirmed"] }, { $multiply: ["$quantity", "$unitPrice"] }, 0]
              }
            },
            checkedIn: {
              $sum: {
                $size: {
                  $filter: {
                    input: { $ifNull: ["$tickets", []] },
                    as: "t",
                    cond: { $ifNull: ["$$t.usedAt", false] }
                  }
                }
              }
            }
          }
        }
      ]).toArray()
    : [];

  return summarize({ organizer: user, events, stats, from, to });
}

// Combina eventos y estadísticas en filas y totales (función pura, fácil de probar)
export function summarize({ organizer, events, stats, from, to, generatedAt = new Date() }) {
  const byEvent = new Map(stats.map((s) => [String(s._id), s]));

  const rows = events.map((event) => {
    const s = byEvent.get(String(event._id)) || {};
    const tickets = s.tickets || 0;
    return {
      title: event.title,
      date: event.date,
      city: event.city || "",
      status: event.status,
      capacity: event.capacity,
      ticketsSold: tickets,
      available: Math.max(event.capacity - tickets, 0),
      occupancy: event.capacity ? round((tickets / event.capacity) * 100) : 0,
      confirmedReservations: s.confirmed || 0,
      cancelledReservations: s.cancelled || 0,
      checkedIn: s.checkedIn || 0,
      revenue: s.revenue || 0
    };
  });

  const sum = (field) => rows.reduce((total, row) => total + row[field], 0);
  const capacity = sum("capacity");
  const ticketsSold = sum("ticketsSold");

  return {
    organizer: { name: organizer?.name || "Organizador", email: organizer?.email || "" },
    period: { from: from || null, to: to || null },
    generatedAt,
    totals: {
      events: rows.length,
      published: rows.filter((r) => r.status === "published").length,
      cancelled: rows.filter((r) => r.status === "cancelled").length,
      capacity,
      ticketsSold,
      occupancy: capacity ? round((ticketsSold / capacity) * 100) : 0,
      confirmedReservations: sum("confirmedReservations"),
      cancelledReservations: sum("cancelledReservations"),
      checkedIn: sum("checkedIn"),
      revenue: sum("revenue")
    },
    rows
  };
}
