require('dotenv').config();

const config = {
  telegram: {
    token: process.env.TELEGRAM_BOT_TOKEN,
  },
  gemini: {
    apiKey: process.env.GEMINI_API_KEY,
    model: 'gemini-2.0-flash',
  },
  mongodb: {
    uri: process.env.MONGODB_URI || process.env.MONGO_URL || 'mongodb://localhost:27017/stockbot',
  },
  redis: {
    host: process.env.REDISHOST || process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDISPORT || process.env.REDIS_PORT || '6379'),
    password: process.env.REDISPASSWORD || process.env.REDIS_PASSWORD || undefined,
    enabled: process.env.REDIS_ENABLED !== 'false',
  },
  newsApi: {
    key: process.env.NEWS_API_KEY || '',
    baseUrl: 'https://newsapi.org/v2',
  },
  alphaVantage: {
    key: process.env.ALPHA_VANTAGE_KEY || 'demo',
  },
  cache: {
    ttl: parseInt(process.env.CACHE_TTL || '300'),
  },
  alerts: {
    checkInterval: parseInt(process.env.ALERT_CHECK_INTERVAL || '5'),
  },
  port: parseInt(process.env.PORT || '3000'),
};

module.exports = config;
