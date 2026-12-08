const { SESv2Client, SendEmailCommand } = require("@aws-sdk/client-sesv2");

// Cliente de Amazon SES (las credenciales se leen de AWS_ACCESS_KEY_ID y AWS_SECRET_ACCESS_KEY)
let client;
function getClient() {
  if (!client) {
    client = new SESv2Client({ region: process.env.AWS_REGION || "us-east-1" });
  }
  return client;
}

function isEmailConfigured() {
  return Boolean(process.env.SES_FROM);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatDate(date) {
  return new Date(date).toLocaleString("es-CR", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "America/Costa_Rica"
  });
}

function frontendUrl(path) {
  return `${process.env.FRONTEND_URL || "http://localhost:5173"}${path}`;
}

// Envía un correo con texto plano y, si se indica, una versión HTML
async function sendEmail({ to, subject, text, html }) {
  if (!isEmailConfigured()) {
    throw new Error("SES_FROM no está configurado");
  }

  const body = { Text: { Data: text, Charset: "UTF-8" } };
  if (html) body.Html = { Data: html, Charset: "UTF-8" };

  const result = await getClient().send(new SendEmailCommand({
    FromEmailAddress: process.env.SES_FROM,
    Destination: { ToAddresses: [to] },
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: body
      }
    }
  }));

  return result.MessageId;
}

// Plantilla HTML sencilla para los correos de reservas
function layout(title, paragraphs, link) {
  const content = paragraphs.map((p) => `<p>${p}</p>`).join("");
  const button = link
    ? `<p><a href="${escapeHtml(link.url)}" style="background:#4f46e5;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(link.label)}</a></p>`
    : "";
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1f2937">
<h2 style="color:#4f46e5">${escapeHtml(title)}</h2>${content}${button}
<p style="color:#6b7280;font-size:12px">Equipo EventHub</p></div>`;
}

// Enviar correo de verificación
async function sendVerificationEmail(email, token) {
  const verificationUrl = frontendUrl(`/verify-email?token=${encodeURIComponent(token)}`);

  return sendEmail({
    to: email,
    subject: "Verifica tu correo - EventHub",
    text: `Bienvenido a EventHub.

Para verificar tu correo electrónico, abre este enlace:

${verificationUrl}

Este enlace vence en 30 minutos.

Si no creaste esta cuenta, ignora este mensaje.`
  });
}

// Enviar correo de recuperación de contraseña
async function sendPasswordResetEmail(email, token) {
  const resetUrl = frontendUrl(`/reset-password?token=${encodeURIComponent(token)}`);

  return sendEmail({
    to: email,
    subject: "Recupera tu contraseña - EventHub",
    text: `Hola,

Recibimos una solicitud para restablecer la contraseña
de tu cuenta de EventHub.

Para crear una nueva contraseña, abre este enlace:

${resetUrl}

Este enlace vence en 30 minutos y solo puede
utilizarse una vez.

Si no solicitaste cambiar tu contraseña,
puedes ignorar este mensaje.

Equipo EventHub`
  });
}

// Confirmación de una reserva
async function sendReservationConfirmedEmail(email, reservation) {
  const url = frontendUrl("/reservations");
  const date = formatDate(reservation.eventDate);
  const total = reservation.unitPrice * reservation.quantity;
  const codes = (reservation.tickets || []).map((t) => t.code);

  return sendEmail({
    to: email,
    subject: `Reserva confirmada: ${reservation.eventTitle} - EventHub`,
    text: `Hola ${reservation.attendeeName},

Tu reserva para "${reservation.eventTitle}" está confirmada.

Fecha: ${date}
Entradas: ${reservation.quantity}
Total: ${total}

Códigos de tus entradas:
${codes.join("\n")}

Puedes ver tus entradas y sus códigos QR en: ${url}

Equipo EventHub`,
    html: layout("Reserva confirmada", [
      `Hola ${escapeHtml(reservation.attendeeName)},`,
      `Tu reserva para <strong>${escapeHtml(reservation.eventTitle)}</strong> está confirmada.`,
      `Fecha: ${escapeHtml(date)}<br>Entradas: ${reservation.quantity}<br>Total: ${total}`,
      `Códigos de tus entradas:<br>${codes.map(escapeHtml).join("<br>")}`
    ], { url, label: "Ver mis entradas" })
  });
}

// Cancelación de una reserva
async function sendReservationCancelledEmail(email, reservation) {
  const url = frontendUrl("/events");
  const date = formatDate(reservation.eventDate);

  return sendEmail({
    to: email,
    subject: `Reserva cancelada: ${reservation.eventTitle} - EventHub`,
    text: `Hola ${reservation.attendeeName},

Tu reserva de ${reservation.quantity} entrada(s) para "${reservation.eventTitle}" (${date}) fue cancelada.
Las entradas ya no son válidas.

Puedes buscar otros eventos en: ${url}

Equipo EventHub`,
    html: layout("Reserva cancelada", [
      `Hola ${escapeHtml(reservation.attendeeName)},`,
      `Tu reserva de ${reservation.quantity} entrada(s) para <strong>${escapeHtml(reservation.eventTitle)}</strong> (${escapeHtml(date)}) fue cancelada.`,
      "Las entradas ya no son válidas."
    ], { url, label: "Ver eventos" })
  });
}

// Recordatorio de un evento próximo (lo usa la tarea programada)
async function sendEventReminderEmail(email, reservation) {
  const url = frontendUrl("/reservations");
  const date = formatDate(reservation.eventDate);

  return sendEmail({
    to: email,
    subject: `Recordatorio: ${reservation.eventTitle} es pronto - EventHub`,
    text: `Hola ${reservation.attendeeName},

Te recordamos que "${reservation.eventTitle}" es el ${date}.
Tienes ${reservation.quantity} entrada(s). Lleva tus códigos QR: ${url}

Equipo EventHub`,
    html: layout("Tu evento es pronto", [
      `Hola ${escapeHtml(reservation.attendeeName)},`,
      `Te recordamos que <strong>${escapeHtml(reservation.eventTitle)}</strong> es el ${escapeHtml(date)}.`,
      `Tienes ${reservation.quantity} entrada(s). No olvides tus códigos QR.`
    ], { url, label: "Ver mis entradas" })
  });
}

module.exports = {
  isEmailConfigured,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendReservationConfirmedEmail,
  sendReservationCancelledEmail,
  sendEventReminderEmail
};
