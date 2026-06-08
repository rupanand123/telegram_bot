const mongoose = require('mongoose');

const HoldingSchema = new mongoose.Schema({
  symbol: { type: String, required: true },
  companyName: { type: String },
  exchange: { type: String },
  quantity: { type: Number, required: true },
  avgBuyPrice: { type: Number, required: true },
  sector: { type: String },
  addedAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const PortfolioSchema = new mongoose.Schema({
  userId: { type: Number, required: true, unique: true },
  holdings: [HoldingSchema],
  totalInvested: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Portfolio', PortfolioSchema);

