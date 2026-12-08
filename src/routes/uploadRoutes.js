const express = require("express");

const authMiddleware = require("../middlewares/authMiddleware");
const authorizeRoles = require("../middlewares/roleMiddleware");
const { requestEventImageUpload } = require("../controllers/uploadController");

const router = express.Router();

/**
 * @swagger
 * /api/uploads/event-image:
 *   post:
 *     tags:
 *       - Archivos (S3)
 *     summary: Solicitar una URL firmada para subir la imagen de un evento
 *     description: |
 *       El bucket de S3 es privado. Este endpoint devuelve una URL firmada (POST de S3)
 *       que vence en 5 minutos. El navegador sube el archivo directo a S3 enviando
 *       `fields` y el archivo en un `multipart/form-data`. Luego se guarda `key` como
 *       `imageKey` del evento. S3 rechaza archivos de otro tipo o de más de 5 MB.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [contentType, size]
 *             properties:
 *               contentType: { type: string, enum: [image/jpeg, image/png, image/webp] }
 *               size: { type: integer, description: Tamaño en bytes (máximo 5 MB), example: 204800 }
 *     responses:
 *       201:
 *         description: URL firmada para subir la imagen
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 url: { type: string }
 *                 fields: { type: object }
 *                 key: { type: string, example: "events/images/507f1f77bcf86cd799439011/uuid.jpg" }
 *                 expiresIn: { type: integer, example: 300 }
 *       400:
 *         description: Tipo o tamaño de archivo no permitido
 *       401:
 *         description: No autenticado
 *       403:
 *         description: Solo organizadores y administradores
 */
router.post(
  "/event-image",
  authMiddleware,
  authorizeRoles("organizer", "admin"),
  requestEventImageUpload
);

module.exports = router;
