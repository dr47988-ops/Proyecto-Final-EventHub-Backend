import { STATUS } from "./format.mjs";

const HEADERS = [
  ["title", "Evento"],
  ["date", "Fecha"],
  ["city", "Ciudad"],
  ["status", "Estado"],
  ["capacity", "Capacidad"],
  ["ticketsSold", "Entradas vendidas"],
  ["available", "Disponibles"],
  ["occupancy", "Ocupación (%)"],
  ["confirmedReservations", "Reservas confirmadas"],
  ["cancelledReservations", "Reservas canceladas"],
  ["checkedIn", "Entradas verificadas"],
  ["revenue", "Ingresos (CRC)"]
];

// Escapa un valor para CSV. Los textos que empiezan con = + - @ se prefijan con '
// para que Excel no los ejecute como fórmulas (inyección de CSV).
export function csvCell(value) {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[",\r\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsv(report) {
  const lines = [HEADERS.map(([, label]) => csvCell(label)).join(",")];

  for (const row of report.rows) {
    lines.push(HEADERS.map(([key]) => csvCell(key === "status" ? STATUS[row.status] || row.status : row[key])).join(","));
  }

  const t = report.totals;
  lines.push([
    "TOTAL", "", "", `${t.events} eventos`, t.capacity, t.ticketsSold, t.capacity - t.ticketsSold,
    t.occupancy, t.confirmedReservations, t.cancelledReservations, t.checkedIn, t.revenue
  ].map(csvCell).join(","));

  // BOM para que Excel reconozca UTF-8 (tildes y ñ)
  return Buffer.from("﻿" + lines.join("\r\n") + "\r\n", "utf8");
}
