const {
  IMAGE_TYPES,
  MAX_IMAGE_SIZE,
  createEventImageUpload
} = require("../services/storageService");

// ======================================
// SOLICITAR SUBIDA DE IMAGEN DE EVENTO
// Devuelve una URL firmada para subir el archivo directo a S3
// ======================================
const requestEventImageUpload = async (req, res, next) => {
  try {
    const { contentType, size } = req.body ?? {};

    if (!Object.hasOwn(IMAGE_TYPES, contentType)) {
      return res.status(400).json({ message: "La imagen debe ser JPG, PNG o WEBP" });
    }

    if (!Number.isInteger(size) || size < 1 || size > MAX_IMAGE_SIZE) {
      return res.status(400).json({ message: "La imagen debe pesar como máximo 5 MB" });
    }

    const upload = await createEventImageUpload(req.user.id, contentType);
    return res.status(201).json(upload);
  } catch (error) {
    next(error);
  }
};

module.exports = { requestEventImageUpload };
