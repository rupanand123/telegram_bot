/**
 * DB Helper — wraps MongoDB operations with connection checks
 * Returns null/empty results when MongoDB is not connected
 */

const mongoose = require('mongoose');

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Safe findOne — returns null if DB is offline
 */
async function safeFind(Model, query) {
  if (!isDbConnected()) return null;
  try {
    return await Model.findOne(query);
  } catch {
    return null;
  }
}

/**
 * Safe find — returns [] if DB is offline
 */
async function safeFindMany(Model, query) {
  if (!isDbConnected()) return [];
  try {
    return await Model.find(query);
  } catch {
    return [];
  }
}

/**
 * Safe findOneAndUpdate — returns null if DB is offline
 */
async function safeFindOneAndUpdate(Model, filter, update, options = {}) {
  if (!isDbConnected()) return null;
  try {
    return await Model.findOneAndUpdate(filter, update, options);
  } catch {
    return null;
  }
}

/**
 * Safe create — returns null if DB is offline
 */
async function safeCreate(Model, data) {
  if (!isDbConnected()) {
    throw new Error('Database not connected. Please install MongoDB to use this feature.');
  }
  return await Model.create(data);
}

/**
 * Safe updateMany — returns null if DB is offline
 */
async function safeUpdateMany(Model, filter, update) {
  if (!isDbConnected()) return null;
  try {
    return await Model.updateMany(filter, update);
  } catch {
    return null;
  }
}

module.exports = { isDbConnected, safeFind, safeFindMany, safeFindOneAndUpdate, safeCreate, safeUpdateMany };
