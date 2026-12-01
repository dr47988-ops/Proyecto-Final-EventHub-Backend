const mongoose = require("mongoose");

const commentSchema = new mongoose.Schema(
  {
    event: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    rating: {
      type: Number,
      required: [true, "La calificación es obligatoria"],
      min: 1,
      max: 5
    },

    text: {
      type: String,
      required: [true, "El comentario es obligatorio"],
      trim: true,
      maxlength: 500
    }
  },
  {
    timestamps: true
  }
);

// Un usuario solo puede comentar una vez por evento
commentSchema.index({ event: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("Comment", commentSchema);
