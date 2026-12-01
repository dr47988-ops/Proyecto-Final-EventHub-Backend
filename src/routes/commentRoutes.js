const express = require("express");

const authMiddleware = require("../middlewares/authMiddleware");
const { validateComment } = require("../validators/eventValidator");
const {
  updateComment,
  deleteComment
} = require("../controllers/commentController");

const router = express.Router();

router.use(authMiddleware);

/**
 * @swagger
 * /api/comments/{id}:
 *   put:
 *     tags:
 *       - Comentarios
 *     summary: Editar un comentario propio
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
 *               rating: { type: integer, minimum: 1, maximum: 5 }
 *               text: { type: string }
 *     responses:
 *       200:
 *         description: Comentario actualizado correctamente
 *       400:
 *         description: Datos inválidos
 *       403:
 *         description: El comentario no es tuyo
 *       404:
 *         description: Comentario no encontrado
 */
router.put("/:id", validateComment, updateComment);

/**
 * @swagger
 * /api/comments/{id}:
 *   delete:
 *     tags:
 *       - Comentarios
 *     summary: Eliminar un comentario propio (o cualquiera si eres admin)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Comentario eliminado correctamente
 *       403:
 *         description: El comentario no es tuyo
 *       404:
 *         description: Comentario no encontrado
 */
router.delete("/:id", deleteComment);

module.exports = router;
