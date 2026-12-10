
const { rateLimit } = require("express-rate-limit");

// Limitar solicitudes de reenvío de verificación
const emailVerificationLimiter = rateLimit({
  // Ventana de 15 minutos
  windowMs: 15 * 60 * 1000,

  // Máximo 5 solicitudes por dirección IP
  limit: 5,

  // Respuesta cuando se supera el límite
  message: {
    message:
      "Has realizado demasiadas solicitudes de verificación. Inténtalo nuevamente en 15 minutos."
  },

  standardHeaders: "draft-8",

  legacyHeaders: false
});

module.exports = emailVerificationLimiter;
