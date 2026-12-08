import { randomBytes, timingSafeEqual } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getDb } from "./db.mjs";
import { buildReport } from "./reports.mjs";
import { toCsv } from "./csv.mjs";
import { toPdf } from "./pdf.mjs";

const FORMATS = {
  pdf: { contentType: "application/pdf", render: toPdf },
  csv: { contentType: "text/csv; charset=utf-8", render: toCsv }
};

const s3 = new S3Client({});

export class BadRequest extends Error {}

// Valida la solicitud de reporte
export function parseRequest(input) {
  const { organizerId, format = "pdf", from, to } = input ?? {};

  if (typeof organizerId !== "string" || !/^[a-f0-9]{24}$/i.test(organizerId)) {
    throw new BadRequest("organizerId inválido");
  }
  if (!Object.hasOwn(FORMATS, format)) throw new BadRequest("El formato debe ser pdf o csv");

  const date = (value, name) => {
    if (value === undefined || value === null || value === "") return undefined;
    const parsed = new Date(value);
    if (typeof value !== "string" || Number.isNaN(parsed.getTime())) throw new BadRequest(`${name} no es una fecha válida`);
    return parsed;
  };
  const fromDate = date(from, "from");
  const toDate = date(to, "to");
  if (fromDate && toDate && fromDate > toDate) throw new BadRequest("from no puede ser posterior a to");

  return { organizerId: organizerId.toLowerCase(), format, from: fromDate, to: toDate };
}

// Genera el archivo, lo guarda en S3 y devuelve su clave
export async function generateReport(request, deps = {}) {
  const { db = await getDb(), putObject = (cmd) => s3.send(cmd), now = new Date() } = deps;
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("S3_BUCKET no está configurado");

  const report = await buildReport(db, request);
  report.generatedAt = now;
  const { contentType, render } = FORMATS[request.format];
  const body = await render(report);

  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\..+/, "");
  const key = `reports/${request.organizerId}/${stamp}-${randomBytes(3).toString("hex")}.${request.format}`;

  await putObject(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body,
    ContentType: contentType,
    ContentDisposition: `attachment; filename="eventhub-reporte-${stamp}.${request.format}"`
  }));

  return {
    key,
    format: request.format,
    size: body.length,
    events: report.totals.events,
    generatedAt: now.toISOString()
  };
}

// Compara el secreto en tiempo constante
export function validSecret(received, expected) {
  if (!expected || typeof received !== "string") return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const json = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body)
});

// Solicitud desde Express a través de API Gateway (HTTP API, payload 2.0)
export async function handleHttp(event, deps) {
  const headers = Object.fromEntries(
    Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));

  if (!validSecret(headers["x-internal-secret"], process.env.REPORTS_API_SECRET)) {
    return json(401, { message: "No autorizado" });
  }

  let input;
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || "", "base64").toString() : event.body;
    input = JSON.parse(raw || "{}");
  } catch {
    return json(400, { message: "El cuerpo debe ser JSON" });
  }

  try {
    const result = await generateReport(parseRequest(input), deps);
    console.log("Reporte generado", JSON.stringify({ key: result.key, size: result.size }));
    return json(201, result);
  } catch (error) {
    if (error instanceof BadRequest) return json(400, { message: error.message });
    console.error("Error al generar el reporte:", error);
    return json(500, { message: "No se pudo generar el reporte" });
  }
}

export const handler = async (event) => {
  // Llamada desde API Gateway
  if (event?.requestContext?.http) return handleHttp(event);

  // Llamada desde EventBridge Scheduler (Fase 4)
  if (event?.job === "daily") {
    const { runDailyJob } = await import("./daily.mjs");
    return runDailyJob();
  }

  // Invocación directa (por ejemplo, el botón "Test" de la consola de Lambda)
  return generateReport(parseRequest(event));
};
