const express = require("express");
const Category = require("../models/Category");
const auth = require("../middlewares/authMiddleware");
const authorize = require("../middlewares/roleMiddleware");

const router = express.Router();
const defaults = {
  music: "Música", sports: "Deportes", technology: "Tecnología", art: "Arte",
  food: "Gastronomía", business: "Negocios", education: "Educación", other: "Otros"
};

router.get("/", async (req, res) => {
  const categories = { ...defaults };
  for (const category of await Category.find()) categories[category.id] = category.name;
  res.json({ categories });
});

router.put("/:slug", auth, authorize("admin"), async (req, res) => {
  const { slug } = req.params;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(slug) || slug === "constructor" || !name || name.length > 60) {
    return res.status(400).json({ message: "Usa un código válido y un nombre de hasta 60 caracteres" });
  }
  await Category.updateOne({ _id: slug }, { $set: { name } }, { upsert: true, runValidators: true });
  res.json({ message: "Categoría guardada" });
});

/**
 * @swagger
 * /api/categories:
 *   get:
 *     summary: Listar categorías de eventos
 *     tags: [Categorías]
 *     responses:
 *       200:
 *         description: Operación exitosa
 */

/**
 * @swagger
 * /api/categories/{slug}:
 *   put:
 *     summary: Crear o renombrar una categoría (administrador)
 *     tags: [Categorías]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name: {"type":"string","minLength":1,"maxLength":60}
 *     responses:
 *       200:
 *         description: Operación exitosa
 *       400:
 *         description: Datos inválidos
 *       401:
 *         description: Autenticación requerida
 *       403:
 *         description: Permisos insuficientes
 */

module.exports = router;
