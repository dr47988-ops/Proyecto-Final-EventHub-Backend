const express = require("express");

const authMiddleware = require("../middlewares/authMiddleware");
const optionalAuth = require("../middlewares/optionalAuth");
const authorizeRoles = require("../middlewares/roleMiddleware");

const {
  validateCreateEvent,
  validateUpdateEvent,
  validateEventFilters,
  validateComment
} = require("../validators/eventValidator");

const {
  createEvent,
  getEvents,
  getMyEvents,
  getEventById,
  updateEvent,
  publishEvent,
  cancelEvent
} = require("../controllers/eventController");

const {
  getComments,
  createComment
} = require("../controllers/commentController");

const router = express.Router();

/**
 * @swagger
 * /api/events:
 *   get:
 *     tags:
 *       - Eventos
 *     summary: Listar eventos publicados
 *     description: Catálogo público con búsqueda, filtros, orden y paginación.
 *     parameters:
 *       - in: query
 *         name: q
 *         schema: { type: string }
 *         description: Texto a buscar en título y descripción
 *       - in: query
 *         name: category
 *         schema:
 *           type: string
 *         description: Código de categoría disponible en GET /api/categories
 *       - in: query
 *         name: city
 *         schema: { type: string }
 *       - in: query
 *         name: minPrice
 *         schema: { type: number }
 *       - in: query
 *         name: maxPrice
 *         schema: { type: number }
 *       - in: query
 *         name: dateFrom
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: dateTo
 *         schema: { type: string, format: date }
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [date_asc, date_desc, price_asc, price_desc, newest]
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 9, maximum: 50 }
 *     responses:
 *       200:
 *         description: Eventos obtenidos correctamente
 *       400:
 *         description: Filtros inválidos
 */
router.get("/", validateEventFilters, getEvents);

/**
 * @swagger
 * /api/events/mine:
 *   get:
 *     tags:
 *       - Eventos
 *     summary: Eventos del organizador autenticado
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Eventos obtenidos correctamente
 *       401:
 *         description: No autenticado
 *       403:
 *         description: Solo organizadores y administradores
 */
router.get("/mine", authMiddleware, authorizeRoles("organizer", "admin"), getMyEvents);

/**
 * @swagger
 * /api/events:
 *   post:
 *     tags:
 *       - Eventos
 *     summary: Crear un evento (queda en borrador)
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [title, description, category, date, city, address, capacity]
 *             properties:
 *               title: { type: string, example: Festival de Jazz }
 *               description: { type: string, example: Una noche de música en vivo }
 *               category: { type: string, example: music }
 *               date: { type: string, format: date-time }
 *               endDate: { type: string, format: date-time }
 *               city: { type: string, example: San José }
 *               address: { type: string, example: Teatro Nacional }
 *               imageUrl: { type: string, example: "https://ejemplo.com/imagen.jpg" }
 *               imageKey: { type: string, description: "Clave devuelta por POST /api/uploads/event-image. En las respuestas, imageUrl trae una URL firmada que vence en 1 hora." }
 *               price: { type: number, example: 15000 }
 *               capacity: { type: integer, example: 200 }
 *     responses:
 *       201:
 *         description: Evento creado correctamente
 *       400:
 *         description: Datos inválidos
 *       401:
 *         description: No autenticado
 *       403:
 *         description: Solo organizadores y administradores
 */
router.post(
  "/",
  authMiddleware,
  authorizeRoles("organizer", "admin"),
  validateCreateEvent,
  createEvent
);

/**
 * @swagger
 * /api/events/{id}:
 *   get:
 *     tags:
 *       - Eventos
 *     summary: Consultar el detalle de un evento
 *     description: Los borradores solo los ven su organizador y los administradores.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Evento obtenido correctamente
 *       400:
 *         description: Identificador inválido
 *       404:
 *         description: Evento no encontrado
 */
router.get("/:id", optionalAuth, getEventById);

/**
 * @swagger
 * /api/events/{id}:
 *   put:
 *     tags:
 *       - Eventos
 *     summary: Editar un evento
 *     description: Solo el organizador responsable o un administrador. Se pueden enviar solo los campos a cambiar.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               title: { type: string }
 *               description: { type: string }
 *               category: { type: string }
 *               date: { type: string, format: date-time }
 *               endDate: { type: string, format: date-time }
 *               city: { type: string }
 *               address: { type: string }
 *               imageUrl: { type: string }
 *               imageKey: { type: string, description: "Clave devuelta por POST /api/uploads/event-image; vacía para quitar la imagen" }
 *               price: { type: number }
 *               capacity: { type: integer }
 *     responses:
 *       200:
 *         description: Evento actualizado correctamente
 *       400:
 *         description: Datos inválidos o evento cancelado
 *       401:
 *         description: No autenticado
 *       403:
 *         description: Sin permisos sobre este evento
 *       404:
 *         description: Evento no encontrado
 */
router.put(
  "/:id",
  authMiddleware,
  authorizeRoles("organizer", "admin"),
  validateUpdateEvent,
  updateEvent
);

/**
 * @swagger
 * /api/events/{id}/publish:
 *   patch:
 *     tags:
 *       - Eventos
 *     summary: Publicar un evento en borrador
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Evento publicado correctamente
 *       400:
 *         description: El evento no está en borrador
 *       403:
 *         description: Sin permisos sobre este evento
 *       404:
 *         description: Evento no encontrado
 */
router.patch(
  "/:id/publish",
  authMiddleware,
  authorizeRoles("organizer", "admin"),
  publishEvent
);

/**
 * @swagger
 * /api/events/{id}/cancel:
 *   patch:
 *     tags:
 *       - Eventos
 *     summary: Cancelar un evento
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Evento cancelado correctamente
 *       400:
 *         description: El evento ya está cancelado
 *       403:
 *         description: Sin permisos sobre este evento
 *       404:
 *         description: Evento no encontrado
 */
router.patch(
  "/:id/cancel",
  authMiddleware,
  authorizeRoles("organizer", "admin"),
  cancelEvent
);

/**
 * @swagger
 * /api/events/{id}/comments:
 *   get:
 *     tags:
 *       - Comentarios
 *     summary: Listar comentarios de un evento con su promedio
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *     responses:
 *       200:
 *         description: Comentarios, promedio y total
 *       400:
 *         description: Identificador inválido
 */
router.get("/:id/comments", getComments);

/**
 * @swagger
 * /api/events/{id}/comments:
 *   post:
 *     tags:
 *       - Comentarios
 *     summary: Comentar y calificar un evento
 *     description: Requiere reserva confirmada, evento publicado y no ser el organizador. Un comentario por usuario.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [rating, text]
 *             properties:
 *               rating: { type: integer, minimum: 1, maximum: 5, example: 5 }
 *               text: { type: string, example: Excelente evento }
 *     responses:
 *       201:
 *         description: Comentario creado correctamente
 *       400:
 *         description: Datos inválidos
 *       401:
 *         description: No autenticado
 *       403:
 *         description: No cumple las reglas de participación
 *       404:
 *         description: Evento no encontrado
 *       409:
 *         description: Ya comentaste este evento
 */
router.post("/:id/comments", authMiddleware, validateComment, createComment);

module.exports = router;
