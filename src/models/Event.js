const mongoose = require("mongoose");

// Categorías disponibles para los eventos
const CATEGORIES = [
  "music",
  "sports",
  "technology",
  "art",
  "food",
  "business",
  "education",
  "other"
];

const eventSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "El título es obligatorio"],
      trim: true,
      minlength: 3,
      maxlength: 120
    },

    description: {
      type: String,
      required: [true, "La descripción es obligatoria"],
      trim: true,
      maxlength: 2000
    },

    category: {
      type: String,
      match: /^[a-z][a-z0-9-]{1,39}$/,
      required: [true, "La categoría es obligatoria"]
    },

    // Fecha de inicio y de fin (opcional)
    date: {
      type: Date,
      required: [true, "La fecha es obligatoria"]
    },

    endDate: {
      type: Date
    },

    // Ubicación
    city: {
      type: String,
      required: [true, "La ciudad es obligatoria"],
      trim: true,
      maxlength: 80
    },

    address: {
      type: String,
      required: [true, "La dirección es obligatoria"],
      trim: true,
      maxlength: 200
    },

    // URL de la imagen (la carga a S3 la hace la Persona 4)
    imageUrl: {
      type: String,
      trim: true,
      default: ""
    },

    price: {
      type: Number,
      min: 0,
      default: 0
    },

    capacity: {
      type: Number,
      required: [true, "La capacidad es obligatoria"],
      min: 1
    },

    reservedSeats: { type: Number, default: 0 },
    ticketChecks: { type: Number, default: 0, select: false },

    status: {
      type: String,
      enum: ["draft", "published", "cancelled"],
      default: "draft"
    },

    // Organizador responsable
    organizer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

eventSchema.index({ status: 1, date: 1 });

const Event = mongoose.model("Event", eventSchema);

Event.CATEGORIES = CATEGORIES;

module.exports = Event;
