const express = require("express");
const auth = require("../middlewares/authMiddleware");
const authorize = require("../middlewares/roleMiddleware");
const { book, history, cancel, verify } = require("../controllers/reservationController");

const router = express.Router();
router.use(auth);

router.post("/", book);
router.get("/mine", history);
router.patch("/:id/cancel", cancel);
router.post("/tickets/verify", authorize("organizer", "admin"), verify);

/**
 * @swagger
 * /api/reservations:
 *   post:
 *     summary: Crear reserva y emitir entradas
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [eventId, quantity]
 *             properties:
 *               eventId: {"type":"string"}
 *               quantity: {"type":"integer","minimum":1,"maximum":20}
 *     responses:
 *       201:
 *         description: Reserva confirmada
 *       400:
 *         description: Datos inválidos
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 *       409:
 *         description: Operación incompatible con el estado o la disponibilidad
 */

/**
 * @swagger
 * /api/reservations/mine:
 *   get:
 *     summary: Consultar el historial personal
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         schema: { type: integer, minimum: 1 }
 *     responses:
 *       200:
 *         description: Operación exitosa
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 */

/**
 * @swagger
 * /api/reservations/{id}/cancel:
 *   patch:
 *     summary: Cancelar una reserva y liberar cupos
 *     tags: [Reservas]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Operación exitosa
 *       400:
 *         description: Datos inválidos
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 *       404:
 *         description: Recurso no encontrado
 *       409:
 *         description: Operación incompatible con el estado o la disponibilidad
 */

/**
 * @swagger
 * /api/reservations/tickets/verify:
 *   post:
 *     summary: Verificar y consumir una entrada (organizador responsable o administrador)
 *     tags: [Entradas]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code]
 *             properties:
 *               code: {"type":"string","format":"uuid"}
 *     responses:
 *       200:
 *         description: Operación exitosa
 *       400:
 *         description: Datos inválidos
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 *       404:
 *         description: Recurso no encontrado
 *       409:
 *         description: Operación incompatible con el estado o la disponibilidad
 */

module.exports = router;
