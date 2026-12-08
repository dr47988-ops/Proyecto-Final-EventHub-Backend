const mongoose = require("mongoose");

// Reporte generado por la Lambda y guardado en S3
const reportSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  key: { type: String, required: true, unique: true },
  format: { type: String, enum: ["pdf", "csv"], required: true },
  source: { type: String, enum: ["manual", "scheduled"], default: "manual" },
  size: { type: Number, default: 0 },
  events: { type: Number, default: 0 },
  from: Date,
  to: Date
}, { timestamps: true });

reportSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model("Report", reportSchema);
