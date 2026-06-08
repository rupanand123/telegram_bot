const Redis = require('ioredis');
const config = require('../config/config');

let client = null;
let isConnected = false;

const inMemoryCache = new Map();
const inMemoryTTL = new Map();

function getFromMemory(key) {
  const expiry = inMemoryTTL.get(key);
  if (expiry && Date.now() > expiry) {
    inMemoryCache.delete(key);
    inMemoryTTL.delete(key);
    return null;
  }
  return inMemoryCache.get(key) || null;
}

function setInMemory(key, value, ttl) {
  inMemoryCache.set(key, value);
  inMemoryTTL.set(key, Date.now() + ttl * 1000);
}

async function initRedis() {
  if (!config.redis.enabled) return;
  try {
    client = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password,
      lazyConnect: true,
      connectTimeout: 3000,
      retryStrategy: () => null, // don't retry
    });
    await client.connect();
    isConnected = true;
    console.log('✅ Redis connected');
  } catch (err) {
    console.log('⚠️  Redis not available, using in-memory cache');
    isConnected = false;
  }
}

async function get(key) {
  try {
    if (isConnected && client) {
      const value = await client.get(key);
      return value ? JSON.parse(value) : null;
    }
  } catch {
    isConnected = false;
  }
  return getFromMemory(key);
}

async function set(key, value, ttl = config.cache.ttl) {
  try {
    if (isConnected && client) {
      await client.setex(key, ttl, JSON.stringify(value));
      return;
    }
  } catch {
    isConnected = false;
  }
  setInMemory(key, value, ttl);
}

async function del(key) {
  try {
    if (isConnected && client) {
      await client.del(key);
      return;
    }
  } catch {
    isConnected = false;
  }
  inMemoryCache.delete(key);
  inMemoryTTL.delete(key);
}

async function flush() {
  try {
    if (isConnected && client) {
      await client.flushall();
    }
  } catch {}
  inMemoryCache.clear();
  inMemoryTTL.clear();
}

module.exports = { initRedis, get, set, del, flush };
