const { randomUUID } = require("node:crypto");
const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");
const { createPresignedPost } = require("@aws-sdk/s3-presigned-post");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

// El bucket es privado: se sube y se consulta solo con URLs firmadas.
const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
const UPLOAD_EXPIRES = 5 * 60; // 5 minutos para subir
const IMAGE_READ_EXPIRES = 60 * 60; // 1 hora para ver la imagen

const EVENT_IMAGE_KEY =
  /^events\/images\/[a-f0-9]{24}\/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.(?:jpg|png|webp)$/;

let client;
function getClient() {
  if (!client) {
    client = new S3Client({ region: process.env.AWS_REGION || "us-east-1" });
  }
  return client;
}

function bucket() {
  if (!process.env.S3_BUCKET) throw new Error("S3_BUCKET no está configurado");
  return process.env.S3_BUCKET;
}

// Prepara una subida directa del navegador a S3.
// S3 rechaza el archivo si el tipo o el tamaño no coinciden con la política firmada.
async function createEventImageUpload(userId, contentType) {
  const key = `events/images/${userId}/${randomUUID()}.${IMAGE_TYPES[contentType]}`;

  const { url, fields } = await createPresignedPost(getClient(), {
    Bucket: bucket(),
    Key: key,
    Conditions: [
      ["content-length-range", 1, MAX_IMAGE_SIZE],
      ["eq", "$Content-Type", contentType]
    ],
    Fields: { "Content-Type": contentType },
    Expires: UPLOAD_EXPIRES
  });

  return { url, fields, key, expiresIn: UPLOAD_EXPIRES };
}

// URL temporal para leer un objeto privado
function getReadUrl(key, expiresIn = IMAGE_READ_EXPIRES) {
  return getSignedUrl(getClient(), new GetObjectCommand({ Bucket: bucket(), Key: key }), { expiresIn });
}

// Un organizador solo puede usar imágenes que subió él mismo
function isOwnEventImageKey(key, userId) {
  return EVENT_IMAGE_KEY.test(key) && key.startsWith(`events/images/${userId}/`);
}

module.exports = {
  IMAGE_TYPES,
  MAX_IMAGE_SIZE,
  EVENT_IMAGE_KEY,
  createEventImageUpload,
  getReadUrl,
  isOwnEventImageKey
};
