const authMiddleware = require("./authMiddleware");

// Si la solicitud trae token, lo valida; si no, deja pasar como visitante.
const optionalAuth = (req, res, next) => {
  if (!req.headers.authorization) {
    return next();
  }

  return authMiddleware(req, res, next);
};

module.exports = optionalAuth;
