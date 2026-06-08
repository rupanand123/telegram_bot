const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema({
  telegramId: { type: Number, required: true, unique: true },
  username: { type: String },
  firstName: { type: String },
  lastName: { type: String },
  language: { type: String, default: 'en' },
  currency: { type: String, default: 'INR' },
  joinedAt: { type: Date, default: Date.now },
  lastActive: { type: Date, default: Date.now },
  settings: {
    notifications: { type: Boolean, default: true },
    theme: { type: String, default: 'dark' },
    defaultExchange: { type: String, default: 'NSE' },
  },
});

UserSchema.methods.touch = function () {
  this.lastActive = new Date();
  return this.save();
};

module.exports = mongoose.model('User', UserSchema);
