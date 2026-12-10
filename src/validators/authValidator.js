
const { body, validationResult } = require("express-validator");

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

// ======================================
// VALIDAR REGISTRO
// ======================================
const validateRegister = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("El nombre es obligatorio"),

  body("email")
    .trim()
    .isEmail()
    .withMessage("Ingrese un correo válido")
    .normalizeEmail(),

  body("password")
    .isString()
    .withMessage("La contraseña debe ser un texto")
    .bail()
    .isLength({ min: 8, max: 72 })
    .withMessage(
      "La contraseña debe tener entre 8 y 72 caracteres"
    ),

  validateRequest
];

// ======================================
// VALIDAR INICIO DE SESIÓN
// ======================================
const validateLogin = [
  body("email")
    .trim()
    .isEmail()
    .withMessage("Ingrese un correo válido")
    .normalizeEmail(),

  body("password")
    .notEmpty()
    .withMessage("La contraseña es obligatoria"),

  validateRequest
];

// ======================================
// VALIDAR SOLICITUD DE RECUPERACIÓN
// ======================================
const validateForgotPassword = [
  body("email")
    .trim()
    .isEmail()
    .withMessage("Ingrese un correo válido")
    .normalizeEmail(),

  validateRequest
];

// ======================================
// VALIDAR REENVÍO DE VERIFICACIÓN
// ======================================
const validateResendVerification = [
  body("email")
    .isString()
    .withMessage("El correo debe ser un texto")
    .bail()
    .trim()
    .isEmail()
    .withMessage("Ingrese un correo válido")
    .normalizeEmail(),

  validateRequest
];

// ======================================
// EXPORTAR VALIDADORES
// ======================================
module.exports = {
  validateRegister,
  validateLogin,
  validateForgotPassword,
  validateResendVerification
};
