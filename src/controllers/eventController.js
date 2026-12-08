const mongoose = require("mongoose");
const Event = require("../models/Event");
const { getReadUrl, isOwnEventImageKey } = require("../services/storageService");

// Campos que el organizador puede enviar
const EVENT_FIELDS = [
  "title",
  "description",
  "category",
  "date",
  "endDate",
  "city",
  "address",
  "imageUrl",
  "imageKey",
  "price",
  "capacity"
];

const SORT_OPTIONS = {
  date_asc: { date: 1 },
  date_desc: { date: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  newest: { createdAt: -1 }
};

// Solo el organizador del evento o un administrador pueden gestionarlo
const canManage = (event, user) =>
  user.role === "admin" || String(event.organizer) === user.id;

// Una imagen nueva debe ser una que subió el mismo usuario
const validImageKey = (req, currentKey) => {
  const key = req.body.imageKey;
  return !key || key === currentKey || isOwnEventImageKey(key, req.user.id);
};

// Copia los campos permitidos del cuerpo al evento o a los datos nuevos
const assignFields = (target, body) => {
  EVENT_FIELDS.forEach((field) => {
    if (body[field] !== undefined) target[field] = body[field];
  });
  // La imagen de S3 reemplaza a la URL externa; una clave vacía quita la imagen subida
  if (body.imageKey) target.imageUrl = "";
  if (body.imageKey === "" || body.imageKey === null) target.imageKey = undefined;
};

// Respuesta del evento: si la imagen está en S3, imageUrl es una URL firmada temporal
const withImage = async (event) => {
  const data = typeof event?.toJSON === "function" ? event.toJSON() : { ...event };
  if (data.imageKey) {
    try {
      data.imageUrl = await getReadUrl(data.imageKey);
    } catch (error) {
      console.error("Error al firmar la imagen del evento:", error.message);
    }
  }
  return data;
};

const withImages = (events) => Promise.all(events.map(withImage));

// Escapar texto para usarlo en una expresión regular
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Buscar el evento por id y validar el identificador
const findEvent = async (id, res) => {
  if (!mongoose.isValidObjectId(id)) {
    res.status(400).json({ message: "Identificador de evento inválido" });
    return null;
  }

  const event = await Event.findById(id);

  if (!event) {
    res.status(404).json({ message: "Evento no encontrado" });
    return null;
  }

  return event;
};

// ======================================
// CREAR EVENTO (queda en borrador)
// ======================================
const createEvent = async (req, res, next) => {
  try {
    if (!validImageKey(req)) {
      return res.status(403).json({ message: "Solo puedes usar imágenes que subiste tú" });
    }

    const data = {};
    assignFields(data, req.body);

    const event = await Event.create({
      ...data,
      organizer: req.user.id,
      status: "draft"
    });

    return res.status(201).json({
      message: "Evento creado correctamente",
      event: await withImage(event)
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// LISTAR EVENTOS PUBLICADOS
// Búsqueda, filtros, orden y paginación
// ======================================
const getEvents = async (req, res, next) => {
  try {
    const {
      q,
      category,
      city,
      minPrice,
      maxPrice,
      dateFrom,
      dateTo,
      sort = "date_asc"
    } = req.query;

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 9;

    const filter = { status: "published" };

    // Por defecto solo eventos que aún no han pasado
    filter.date = { $gte: dateFrom ? new Date(dateFrom) : new Date() };
    if (dateTo) filter.date.$lte = new Date(dateTo);

    if (q) {
      const regex = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ title: regex }, { description: regex }];
    }

    if (category) filter.category = category;
    if (city) filter.city = new RegExp(escapeRegex(city), "i");

    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.price = {};
      if (minPrice !== undefined) filter.price.$gte = Number(minPrice);
      if (maxPrice !== undefined) filter.price.$lte = Number(maxPrice);
    }

    const [events, total] = await Promise.all([
      Event.find(filter)
        .populate("organizer", "name")
        .sort(SORT_OPTIONS[sort])
        .skip((page - 1) * limit)
        .limit(limit),
      Event.countDocuments(filter)
    ]);

    return res.status(200).json({
      events: await withImages(events),
      total,
      page,
      pages: Math.ceil(total / limit)
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// EVENTOS DEL ORGANIZADOR AUTENTICADO
// ======================================
const getMyEvents = async (req, res, next) => {
  try {
    const events = await Event.find({ organizer: req.user.id }).sort({
      createdAt: -1
    });

    return res.status(200).json({ events: await withImages(events) });
  } catch (error) {
    next(error);
  }
};

// ======================================
// DETALLE DE UN EVENTO
// Los borradores solo los ve su organizador o un administrador
// ======================================
const getEventById = async (req, res, next) => {
  try {
    const found = await findEvent(req.params.id, res);
    if (!found) return;

    const event = await found.populate("organizer", "name");

    const isPublic = event.status !== "draft";
    const organizerId = String(event.organizer._id || event.organizer);
    const isManager =
      req.user && (req.user.role === "admin" || req.user.id === organizerId);

    if (!isPublic && !isManager) {
      return res.status(404).json({ message: "Evento no encontrado" });
    }

    return res.status(200).json({ event: await withImage(event) });
  } catch (error) {
    next(error);
  }
};

// ======================================
// EDITAR EVENTO
// ======================================
const updateEvent = async (req, res, next) => {
  try {
    const event = await findEvent(req.params.id, res);
    if (!event) return;

    if (!canManage(event, req.user)) {
      return res.status(403).json({
        message: "Solo el organizador del evento puede editarlo"
      });
    }

    if (event.status === "cancelled") {
      return res.status(400).json({
        message: "No se puede editar un evento cancelado"
      });
    }

    if (!validImageKey(req, event.imageKey)) {
      return res.status(403).json({ message: "Solo puedes usar imágenes que subiste tú" });
    }

    assignFields(event, req.body);

    if (event.endDate && event.endDate < event.date) {
      return res.status(400).json({
        message: "La fecha de fin no puede ser anterior al inicio"
      });
    }

    if (event.capacity < (event.reservedSeats ?? 0)) {
      return res.status(409).json({ message: "La capacidad no puede ser menor a los cupos reservados" });
    }

    // Mongoose incluye esta condición en la escritura, aunque lleguen reservas después de la lectura.
    event.$where = {
      status: { $ne: "cancelled" },
      $expr: { $lte: [{ $ifNull: ["$reservedSeats", 0] }, Number(event.capacity)] }
    };
    try {
      await event.save();
    } catch (error) {
      if (error.name !== "DocumentNotFoundError") throw error;
      return res.status(409).json({ message: "El estado o los cupos cambiaron. Recarga el evento." });
    }

    return res.status(200).json({
      message: "Evento actualizado correctamente",
      event: await withImage(event)
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// PUBLICAR EVENTO
// ======================================
const publishEvent = async (req, res, next) => {
  try {
    const event = await findEvent(req.params.id, res);
    if (!event) return;

    if (!canManage(event, req.user)) {
      return res.status(403).json({
        message: "Solo el organizador del evento puede publicarlo"
      });
    }

    if (event.status !== "draft") {
      return res.status(400).json({
        message: "Solo se pueden publicar eventos en borrador"
      });
    }

    event.status = "published";
    await event.save();

    return res.status(200).json({
      message: "Evento publicado correctamente",
      event: await withImage(event)
    });
  } catch (error) {
    next(error);
  }
};

// ======================================
// CANCELAR EVENTO
// ======================================
const cancelEvent = async (req, res, next) => {
  try {
    const event = await findEvent(req.params.id, res);
    if (!event) return;

    if (!canManage(event, req.user)) {
      return res.status(403).json({
        message: "Solo el organizador del evento puede cancelarlo"
      });
    }

    if (event.status === "cancelled") {
      return res.status(400).json({
        message: "El evento ya está cancelado"
      });
    }

    event.status = "cancelled";
    await event.save();

    return res.status(200).json({
      message: "Evento cancelado correctamente",
      event: await withImage(event)
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createEvent,
  getEvents,
  getMyEvents,
  getEventById,
  updateEvent,
  publishEvent,
  cancelEvent
};
