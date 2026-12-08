// Utilidades compartidas por el CSV y el PDF

export const STATUS = { draft: "Borrador", published: "Publicado", cancelled: "Cancelado" };

export function formatDate(date) {
  return new Date(date).toLocaleString("es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Costa_Rica"
  });
}

export function formatDay(date) {
  return new Date(date).toLocaleDateString("es-CR", { dateStyle: "medium", timeZone: "America/Costa_Rica" });
}

export function money(amount) {
  return "CRC " + Math.round(amount).toLocaleString("es-CR");
}

export function periodLabel({ from, to }) {
  if (!from && !to) return "Todos los eventos";
  if (from && to) return `Del ${formatDay(from)} al ${formatDay(to)}`;
  return from ? `Desde el ${formatDay(from)}` : `Hasta el ${formatDay(to)}`;
}
