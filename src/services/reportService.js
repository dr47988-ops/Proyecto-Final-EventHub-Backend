// Comunicación entre Express y la función serverless de reportes
// (AWS Lambda expuesta con Amazon API Gateway)
const REQUEST_TIMEOUT = 30000;

class ReportServiceError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function requestReport({ organizerId, format, from, to }) {
  const url = process.env.REPORTS_API_URL;
  const secret = process.env.REPORTS_API_SECRET;
  if (!url || !secret) {
    throw new ReportServiceError("El servicio de reportes no está configurado", 503);
  }

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-secret": secret },
      body: JSON.stringify({ organizerId, format, from, to }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });
  } catch (error) {
    console.error("Error al llamar al servicio de reportes:", error.message);
    throw new ReportServiceError("No se pudo contactar el servicio de reportes");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("El servicio de reportes respondió", response.status, data.message);
    throw new ReportServiceError(
      response.status === 400 ? data.message || "Solicitud de reporte inválida" : "No se pudo generar el reporte",
      response.status === 400 ? 400 : 502
    );
  }

  if (typeof data.key !== "string" || !data.key.startsWith(`reports/${organizerId}/`)) {
    throw new ReportServiceError("Respuesta inválida del servicio de reportes");
  }

  return data;
}

module.exports = { requestReport, ReportServiceError };
