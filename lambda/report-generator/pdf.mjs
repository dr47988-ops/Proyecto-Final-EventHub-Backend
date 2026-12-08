import PDFDocument from "pdfkit";
import { STATUS, formatDate, money, periodLabel } from "./format.mjs";

const COLUMNS = [
  { label: "Evento", width: 150, value: (r) => r.title },
  { label: "Fecha", width: 95, value: (r) => formatDate(r.date) },
  { label: "Estado", width: 60, value: (r) => STATUS[r.status] || r.status },
  { label: "Cap.", width: 40, value: (r) => r.capacity, align: "right" },
  { label: "Vendidas", width: 50, value: (r) => r.ticketsSold, align: "right" },
  { label: "Ocup.", width: 45, value: (r) => `${r.occupancy}%`, align: "right" },
  { label: "Canc.", width: 35, value: (r) => r.cancelledReservations, align: "right" },
  { label: "Verif.", width: 35, value: (r) => r.checkedIn, align: "right" },
  { label: "Ingresos", width: 85, value: (r) => money(r.revenue), align: "right" }
];

export function toPdf(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", layout: "landscape", margin: 40, info: { Title: "Reporte EventHub" } });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = doc.page.margins.left;

    // Encabezado
    doc.fillColor("#4f46e5").fontSize(20).font("Helvetica-Bold").text("EventHub - Reporte de eventos");
    doc.moveDown(0.3).fillColor("#1f2937").fontSize(11).font("Helvetica")
      .text(`Organizador: ${report.organizer.name}${report.organizer.email ? ` (${report.organizer.email})` : ""}`)
      .text(`Periodo: ${periodLabel(report.period)}`)
      .text(`Generado: ${formatDate(report.generatedAt)}`);

    // Resumen
    const t = report.totals;
    doc.moveDown().font("Helvetica-Bold").fontSize(13).text("Resumen");
    doc.font("Helvetica").fontSize(11)
      .text(`Eventos: ${t.events} (publicados: ${t.published}, cancelados: ${t.cancelled})`)
      .text(`Entradas vendidas: ${t.ticketsSold} de ${t.capacity} (ocupación ${t.occupancy}%)`)
      .text(`Reservas confirmadas: ${t.confirmedReservations} - canceladas: ${t.cancelledReservations}`)
      .text(`Entradas verificadas en la entrada: ${t.checkedIn}`)
      .text(`Ingresos: ${money(t.revenue)}`);

    doc.moveDown().font("Helvetica-Bold").fontSize(13).text("Detalle por evento");
    doc.moveDown(0.4);

    const drawRow = (values, bold) => {
      const y = doc.y;
      let x = left;
      doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(9);
      const heights = COLUMNS.map((col, i) =>
        doc.heightOfString(String(values[i]), { width: col.width - 6 }));
      const height = Math.max(...heights) + 6;

      if (y + height > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        return drawRow(values, bold);
      }

      if (bold) doc.rect(left, y, COLUMNS.reduce((s, c) => s + c.width, 0), height).fill("#eef2ff").fillColor("#1f2937");
      COLUMNS.forEach((col, i) => {
        doc.text(String(values[i]), x + 3, y + 3, { width: col.width - 6, align: col.align || "left" });
        x += col.width;
      });
      doc.x = left;
      doc.y = y + height;
      doc.moveTo(left, doc.y).lineTo(x, doc.y).strokeColor("#e5e7eb").stroke();
    };

    drawRow(COLUMNS.map((c) => c.label), true);
    if (!report.rows.length) {
      doc.moveDown(0.5).font("Helvetica-Oblique").fontSize(10).text("No hay eventos en este periodo.", left);
    }
    report.rows.forEach((row) => drawRow(COLUMNS.map((c) => c.value(row)), false));

    doc.end();
  });
}
