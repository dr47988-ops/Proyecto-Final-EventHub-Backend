import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { getDb } from "./db.mjs";
import { generateReport } from "./index.mjs";
import { formatDate } from "./format.mjs";

const DAY = 24 * 60 * 60 * 1000;
const ses = new SESv2Client({});

const escapeHtml = (value) => String(value ?? "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");

const frontendUrl = (path) => `${process.env.FRONTEND_URL || "http://localhost:5173"}${path}`;

// Inicio del día actual en Costa Rica (UTC-6, sin horario de verano)
export function startOfCostaRicaDay(now) {
  const shifted = new Date(now.getTime() - 6 * 60 * 60 * 1000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 6));
}

function sesSender(command) {
  return ses.send(command);
}

function email(to, subject, text, html) {
  if (!process.env.SES_FROM) throw new Error("SES_FROM no está configurado");
  return new SendEmailCommand({
    FromEmailAddress: process.env.SES_FROM,
    Destination: { ToAddresses: [to] },
    Content: {
      Simple: {
        Subject: { Data: subject, Charset: "UTF-8" },
        Body: { Text: { Data: text, Charset: "UTF-8" }, Html: { Data: html, Charset: "UTF-8" } }
      }
    }
  });
}

function layout(title, paragraphs, link) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1f2937">
<h2 style="color:#4f46e5">${escapeHtml(title)}</h2>${paragraphs.map((p) => `<p>${p}</p>`).join("")}
<p><a href="${escapeHtml(link.url)}" style="background:#4f46e5;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(link.label)}</a></p>
<p style="color:#6b7280;font-size:12px">Equipo EventHub - mensaje automático</p></div>`;
}

// 1. Reporte diario para cada organizador con eventos activos
async function dailyReports({ db, now, putObject, send }) {
  const since = new Date(now.getTime() - DAY);
  const organizerIds = await db.collection("events")
    .distinct("organizer", { status: "published", date: { $gte: since } });

  const todayStart = startOfCostaRicaDay(now);
  const result = { organizers: organizerIds.length, created: 0, skipped: 0, emailed: 0, failed: 0 };

  for (const organizerId of organizerIds) {
    try {
      // Evita duplicados si la programación se ejecuta más de una vez en el mismo día
      const already = await db.collection("reports").findOne({
        owner: organizerId, source: "scheduled", createdAt: { $gte: todayStart }
      });
      if (already) {
        result.skipped++;
        continue;
      }

      const report = await generateReport(
        { organizerId: String(organizerId), format: "pdf" },
        { db, putObject, now }
      );

      await db.collection("reports").insertOne({
        owner: organizerId,
        key: report.key,
        format: report.format,
        source: "scheduled",
        size: report.size,
        events: report.events,
        createdAt: now,
        updatedAt: now,
        __v: 0
      });
      result.created++;

      const user = await db.collection("users").findOne({ _id: organizerId }, { projection: { name: 1, email: 1 } });
      if (user?.email) {
        const url = frontendUrl("/organizer");
        await send(email(
          user.email,
          "Tu reporte diario está listo - EventHub",
          `Hola ${user.name || ""},\n\nTu reporte diario de eventos (${formatDate(now)}) ya está disponible.\nDescárgalo desde tu panel: ${url}\n\nEquipo EventHub`,
          layout("Tu reporte diario está listo", [
            `Hola ${escapeHtml(user.name || "")},`,
            `Generamos tu reporte de eventos del ${escapeHtml(formatDate(now))} con ${report.events} evento(s).`
          ], { url, label: "Ver mis reportes" })
        ));
        result.emailed++;
      }
    } catch (error) {
      result.failed++;
      console.error("Error en el reporte diario del organizador", String(organizerId), error.message);
    }
  }

  return result;
}

// 2. Recordatorios de eventos que ocurren en las próximas 24 horas
async function reminders({ db, now, send }) {
  const events = await db.collection("events")
    .find({ status: "published", date: { $gt: now, $lte: new Date(now.getTime() + DAY) } },
      { projection: { title: 1, date: 1, city: 1, address: 1 } })
    .toArray();

  const result = { events: events.length, sent: 0, failed: 0 };
  if (!events.length) return result;

  const eventsById = new Map(events.map((e) => [String(e._id), e]));
  const reservations = await db.collection("reservations")
    .find({ event: { $in: events.map((e) => e._id) }, status: "confirmed", reminderSentAt: null },
      { projection: { event: 1, user: 1, quantity: 1, attendeeName: 1 } })
    .toArray();

  for (const reservation of reservations) {
    // Se marca antes de enviar: si la tarea corre dos veces, el correo sale una sola vez
    const claimed = await db.collection("reservations").updateOne(
      { _id: reservation._id, reminderSentAt: null },
      { $set: { reminderSentAt: now } }
    );
    if (!claimed.modifiedCount) continue;

    try {
      const event = eventsById.get(String(reservation.event));
      const user = await db.collection("users").findOne({ _id: reservation.user }, { projection: { email: 1 } });
      if (!user?.email) continue;

      const url = frontendUrl("/reservations");
      const when = formatDate(event.date);
      const place = [event.address, event.city].filter(Boolean).join(", ");

      await send(email(
        user.email,
        `Recordatorio: ${event.title} es pronto - EventHub`,
        `Hola ${reservation.attendeeName},\n\nTe recordamos que "${event.title}" es el ${when}${place ? ` en ${place}` : ""}.\nTienes ${reservation.quantity} entrada(s). Lleva tus códigos QR: ${url}\n\nEquipo EventHub`,
        layout("Tu evento es pronto", [
          `Hola ${escapeHtml(reservation.attendeeName)},`,
          `Te recordamos que <strong>${escapeHtml(event.title)}</strong> es el ${escapeHtml(when)}${place ? ` en ${escapeHtml(place)}` : ""}.`,
          `Tienes ${reservation.quantity} entrada(s). No olvides tus códigos QR.`
        ], { url, label: "Ver mis entradas" })
      ));
      result.sent++;
    } catch (error) {
      result.failed++;
      console.error("Error al enviar recordatorio de la reserva", String(reservation._id), error.message);
      // Se libera la marca para que una ejecución posterior pueda reintentar
      await db.collection("reservations").updateOne(
        { _id: reservation._id, reminderSentAt: now },
        { $set: { reminderSentAt: null } }
      ).catch(() => {});
    }
  }

  return result;
}

// Tarea diaria invocada por EventBridge Scheduler con { "job": "daily" }
export async function runDailyJob(deps = {}) {
  const {
    db = await getDb(),
    now = new Date(),
    putObject,
    send = sesSender
  } = deps;

  console.log("Tarea diaria iniciada", now.toISOString());
  const result = {
    job: "daily",
    startedAt: now.toISOString(),
    reports: await dailyReports({ db, now, putObject, send }),
    reminders: await reminders({ db, now, send })
  };
  console.log("Tarea diaria terminada", JSON.stringify(result));
  return result;
}
