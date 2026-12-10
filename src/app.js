const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const loggerMiddleware = require("./middlewares/loggerMiddleware");
const authRoutes = require("./routes/authRoutes");
const adminUserRoutes = require("./routes/adminUserRoutes");
const eventRoutes = require("./routes/eventRoutes");
const commentRoutes = require("./routes/commentRoutes");
const organizerRoutes = require("./routes/organizerRoutes");
const reservationRoutes = require("./routes/reservationRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const reportRoutes = require("./routes/reportRoutes");
const errorMiddleware = require("./middlewares/errorMiddleware");

const swaggerSpec = require("./config/scalar");
const { apiReference } = require("@scalar/express-api-reference");

const app = express();
app.use(loggerMiddleware);

// ======================================
// SEGURIDAD CON HELMET
// ======================================

const scalarHelmet = helmet({
  contentSecurityPolicy: {
    directives: {
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        "https://cdn.jsdelivr.net"
      ],
      scriptSrcAttr: ["'none'"]
    }
  }
});

const generalHelmet = helmet();

app.use((req, res, next) => {
  if (req.path.startsWith("/reference")) {
    return scalarHelmet(req, res, next);
  }

  return generalHelmet(req, res, next);
});

// ======================================
// CONFIGURACIÓN DE CORS
// ======================================

const allowedOrigins = (
  process.env.FRONTEND_URL || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"]
  })
);

// ======================================
// MIDDLEWARES
// ======================================

app.use(express.json());
app.use(cookieParser());

// ======================================
// RUTA DE PRUEBA
// ======================================

app.get("/", (req, res) => {
  res.status(200).json({
    mensaje: "Bienvenido a la API de EventHub",
    estado: "Servidor funcionando correctamente"
  });
});

// ======================================
// RUTAS DE AUTENTICACIÓN
// ======================================

app.use("/api/auth", authRoutes);
app.use("/api/admin", adminUserRoutes);

// ======================================
// EVENTOS, COMENTARIOS Y ORGANIZADOR
// ======================================

app.use("/api/events", eventRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/organizer", organizerRoutes);
app.use("/api/reservations", reservationRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/reports", reportRoutes);

// ======================================
// DOCUMENTACIÓN SCALAR
// ======================================

app.use(
  "/reference",
  apiReference({
    content: swaggerSpec,
    theme: "purple"
  })
);

// ======================================
// MANEJO CENTRALIZADO DE ERRORES
// ======================================

app.use(errorMiddleware);

// ======================================
// EXPORTAR APLICACIÓN
// ======================================

module.exports = app;