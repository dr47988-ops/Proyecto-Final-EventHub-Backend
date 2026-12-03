const mongoose = require("mongoose");

module.exports = mongoose.model("Category", new mongoose.Schema({
  _id: { type: String, required: true },
  name: { type: String, required: true, trim: true, maxlength: 60 }
}));
