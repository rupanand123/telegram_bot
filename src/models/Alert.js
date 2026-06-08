const mongoose = require('mongoose');

const AlertSchema = new mongoose.Schema({
  userId: { type: Number, required: true },
  symbol: { type: String, required: true },
  type: {
    type: String,
    enum: ['price_above', 'price_below', 'percent_change', 'rsi_above', 'rsi_below', 'volume_above'],
    required: true,
  },
  targetValue: { type: Number, required: true },
  currentValue: { type: Number },
  isActive: { type: Boolean, default: true },
  triggered: { type: Boolean, default: false },
  triggeredAt: { type: Date },
  repeat: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  message: { type: String },
});

AlertSchema.index({ userId: 1, isActive: 1 });
AlertSchema.index({ symbol: 1, isActive: 1 });

module.exports = mongoose.model('Alert', AlertSchema);
