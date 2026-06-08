const mongoose = require('mongoose');

const WatchlistSchema = new mongoose.Schema({
  userId: { type: Number, required: true },
  name: { type: String, default: 'My Watchlist' },
  symbols: [
    {
      symbol: { type: String, required: true },
      addedAt: { type: Date, default: Date.now },
      notes: { type: String, default: '' },
    },
  ],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Watchlist', WatchlistSchema);

