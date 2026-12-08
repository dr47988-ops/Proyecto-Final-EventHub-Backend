const { body, query, validationResult } = require("express-validator");
const Event = require("../models/Event");
const Category = require("../models/Category");
const { EVENT_IMAGE_KEY } = require("../services/storageService");

const validCategory = async (value) => {
  if (Event.CATEGORIES.includes(value)) return;
  if (typeof value !== "string" || !/^[a-z][a-z0-9-]{1,39}$/.test(value) ||
      !await Category.exists({ _id: value })) {
    throw new Error("Categoría inválida");
  }
};

// Revisar los errores de validación
const validateRequest = (req, res, next) => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: "Datos de entrada inválidos",
      errors: errors.array()
    });
  }

  next();
};

// Reglas de los campos del evento.
// Al crear todos son obligatorios; al editar solo se validan los enviados.
const eventFields = (required) => {
  const field = (name) => {
    const chain = body(name);
    return required ? chain.exists({ values: "falsy" }).withMessage(`El campo ${name} es obligatorio`).bail() : chain.optional();
  };

  return [
    field("title")
      .isString().trim()
      .isLength({ min: 3, max: 120 })
      .withMessage("El título debe tener entre 3 y 120 caracteres"),

    field("description")
      .isString().trim()
      .isLength({ min: 1, max: 2000 })
      .withMessage("La descripción debe tener entre 1 y 2000 caracteres"),

    field("category")
      .custom(validCategory)
      .withMessage("Categoría inválida"),

    field("date")
      .isISO8601()
      .withMessage("La fecha no es válida")
      .bail()
      .custom((value) => new Date(value) > new Date())
      .withMessage("La fecha debe ser futura"),

    body("endDate")
      .optional({ values: "null" })
      .isISO8601()
      .withMessage("La fecha de fin no es válida")
      .bail()
      .custom((value, { req }) => {
        if (!req.body.date) return true;
        return new Date(value) >= new Date(req.body.date);
      })
      .withMessage("La fecha de fin no puede ser anterior al inicio"),

    field("city")
      .isString().trim()
      .isLength({ min: 1, max: 80 })
      .withMessage("La ciudad debe tener entre 1 y 80 caracteres"),

    field("address")
      .isString().trim()
      .isLength({ min: 1, max: 200 })
      .withMessage("La dirección debe tener entre 1 y 200 caracteres"),

    body("imageUrl")
      .optional({ values: "falsy" })
      .isURL({ protocols: ["http", "https"], require_protocol: true })
      .withMessage("La URL de la imagen no es válida"),

    body("imageKey")
      .optional({ values: "null" })
      .custom((value) => value === "" || EVENT_IMAGE_KEY.test(value))
      .withMessage("La imagen subida no es válida"),

    body("price")
      .optional()
      .isFloat({ min: 0 })
      .withMessage("El precio debe ser mayor o igual a 0"),

    field("capacity")
      .isInt({ min: 1 })
      .withMessage("La capacidad debe ser un entero mayor a 0")
  ];
};

const validateCreateEvent = [...eventFields(true), validateRequest];
const validateUpdateEvent = [...eventFields(false), validateRequest];

// Filtros del catálogo
const validateEventFilters = [
  query("page").optional().isInt({ min: 1 }).withMessage("Página inválida"),
  query("limit").optional().isInt({ min: 1, max: 50 }).withMessage("Límite inválido"),
  query("category").optional().custom(validCategory).withMessage("Categoría inválida"),
  query("minPrice").optional().isFloat({ min: 0 }).withMessage("Precio mínimo inválido"),
  query("maxPrice").optional().isFloat({ min: 0 }).withMessage("Precio máximo inválido"),
  query("dateFrom").optional().isISO8601().withMessage("Fecha inicial inválida"),
  query("dateTo").optional().isISO8601().withMessage("Fecha final inválida"),
  query("sort")
    .optional()
    .isIn(["date_asc", "date_desc", "price_asc", "price_desc", "newest"])
    .withMessage("Orden inválido"),
  validateRequest
];

// Comentarios
const validateComment = [
  body("rating")
    .isInt({ min: 1, max: 5 })
    .withMessage("La calificación debe ser un número entre 1 y 5"),

  body("text")
    .isString()
    .withMessage("El comentario debe ser un texto")
    .bail()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage("El comentario debe tener entre 1 y 500 caracteres"),

  validateRequest
];

module.exports = {
  validateCreateEvent,
  validateUpdateEvent,
  validateEventFilters,
  validateComment
};
