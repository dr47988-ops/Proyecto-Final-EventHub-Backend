const express = require("express");

const authMiddleware = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/roleMiddleware");
const { createReport, listReports, downloadReport } = require("../controllers/reportController");

const router = express.Router();

router.use(authMiddleware, authorizeRoles("organizer", "admin"));

/**
 * @swagger
 * /api/reports:
 *   post:
 *     tags:
 *       - Reportes (Lambda)
 *     summary: Generar un reporte PDF o CSV de mis eventos
 *     description: |
 *       Express llama por HTTPS a Amazon API Gateway, que invoca la función AWS Lambda
 *       `report-generator`. La Lambda consulta MongoDB, genera el archivo, lo guarda
 *       en S3 (`reports/{organizerId}/...`) y devuelve su clave. Express registra el
 *       reporte en la colección `reports`.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               format: { type: string, enum: [pdf, csv], default: pdf }
 *               from: { type: string, format: date, description: Fecha inicial de los eventos (opcional) }
 *               to: { type: string, format: date, description: Fecha final de los eventos (opcional) }
 *     responses:
 *       201:
 *         description: Reporte generado y registrado
 *       400:
 *         description: Formato o periodo inválido
 *       401:
 *         description: No autenticado
 *       403:
 *         description: Solo organizadores y administradores
 *       502:
 *         description: Falló la función serverless
 *       503:
 *         description: El servicio de reportes no está configurado
 *   get:
 *     tags:
 *       - Reportes (Lambda)
 *     summary: Listar mis reportes (manuales y programados)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Lista de reportes, del más reciente al más antiguo
 */
router.post("/", createReport);
router.get("/", listReports);

/**
 * @swagger
 * /api/reports/{id}/download:
 *   get:
 *     tags:
 *       - Reportes (Lambda)
 *     summary: Obtener una URL firmada para descargar un reporte
 *     description: Solo el dueño del reporte o un administrador. La URL de S3 vence en 5 minutos.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: "{ url, expiresIn }"
 *       404:
 *         description: Reporte no encontrado
 */
router.get("/:id/download", downloadReport);

module.exports = router;
