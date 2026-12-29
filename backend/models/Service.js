const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    owner: { type: String, required: true, trim: true },
    environment: {
      type: String,
      enum: ['Prod', 'Staging', 'Dev'],
      default: 'Prod',
    },
    tier: {
      type: String,
      enum: ['Critical', 'High', 'Standard'],
      default: 'High',
    },
    description: { type: String, default: '' },
    position: {
      x: { type: Number, default: 100 },
      y: { type: Number, default: 100 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Service', serviceSchema);