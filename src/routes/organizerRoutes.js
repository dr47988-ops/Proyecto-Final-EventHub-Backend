const express = require("express");

const authMiddleware = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/roleMiddleware");
const { getOrganizerStats } = require("../controllers/organizerStatsController");

const router = express.Router();

/**
 * @swagger
 * /api/organizer/stats:
 *   get:
 *     tags:
 *       - Organizador
 *     summary: Estadísticas del organizador
 *     description: Resumen y detalle por evento de reservas, disponibilidad, ocupación, ingresos y calificaciones.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Estadísticas obtenidas correctamente
 *       401:
 *         description: No autenticado
 *       403:
 *         description: Solo organizadores y administradores
 */
router.get(
  "/stats",
  authMiddleware,
  authorizeRoles("organizer", "admin"),
  getOrganizerStats
);

module.exports = router;
