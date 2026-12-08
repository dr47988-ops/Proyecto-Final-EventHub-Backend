const mongoose = require("mongoose");
const Report = require("../models/Report");
const { requestReport } = require("../services/reportService");
const { getReadUrl } = require("../services/storageService");

const DOWNLOAD_EXPIRES = 5 * 60; // 5 minutos

const parseDate = (value) => {
  if (value === undefined || value === null || value === "") return undefined;
  const date = new Date(value);
  return typeof value === "string" && !Number.isNaN(date.getTime()) ? date : null;
};

// ======================================
// GENERAR REPORTE (Express -> API Gateway -> Lambda)
// ======================================
const createReport = async (req, res, next) => {
  try {
    const { format = "pdf" } = req.body ?? {};
    const from = parseDate(req.body?.from);
    const to = parseDate(req.body?.to);

    if (!["pdf", "csv"].includes(format)) {
      return res.status(400).json({ message: "El formato debe ser pdf o csv" });
    }
    if (from === null || to === null || (from && to && from > to)) {
      return res.status(400).json({ message: "El periodo del reporte no es válido" });
    }

    const result = await requestReport({
      organizerId: req.user.id,
      format,
      from: from?.toISOString(),
      to: to?.toISOString()
    });

    const report = await Report.create({
      owner: req.user.id,
      key: result.key,
      format: result.format,
      size: result.size,
      events: result.events,
      from,
      to,
      source: "manual"
    });

    return res.status(201).json({ message: "Reporte generado correctamente", report });
  } catch (error) {
    if (error.statusCode) return res.status(error.statusCode).json({ message: error.message });
    next(error);
  }
};

// ======================================
// LISTAR MIS REPORTES
// ======================================
const listReports = async (req, res, next) => {
  try {
    const reports = await Report.find({ owner: req.user.id }).sort({ createdAt: -1 }).limit(50);
    return res.status(200).json({ reports });
  } catch (error) {
    next(error);
  }
};

// ======================================
// DESCARGAR REPORTE (URL firmada de S3 que vence en 5 minutos)
// ======================================
const downloadReport = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Identificador de reporte inválido" });
    }

    const report = await Report.findById(req.params.id);
    if (!report || (req.user.role !== "admin" && String(report.owner) !== req.user.id)) {
      return res.status(404).json({ message: "Reporte no encontrado" });
    }

    const url = await getReadUrl(report.key, DOWNLOAD_EXPIRES);
    return res.status(200).json({ url, expiresIn: DOWNLOAD_EXPIRES });
  } catch (error) {
    next(error);
  }
};

module.exports = { createReport, listReports, downloadReport };
