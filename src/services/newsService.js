const axios = require('axios');
const config = require('../config/config');
const cache = require('./cacheService');

const NEWS_CATEGORIES = {
  india: 'India stock market NSE BSE SEBI',
  us: 'US stock market NYSE NASDAQ S&P 500',
  tech: 'technology stocks Apple Microsoft Tesla',
  banking: 'banking finance HDFC SBI JPMorgan Goldman',
  crypto: 'cryptocurrency Bitcoin Ethereum blockchain',
  economy: 'economy inflation interest rates GDP Federal Reserve RBI',
};

async function fetchNews(category = 'india', page = 1) {
  const cacheKey = `news:${category}:${page}`;
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  const query = NEWS_CATEGORIES[category] || NEWS_CATEGORIES.india;

  // Try NewsAPI first
  if (config.newsApi.key && config.newsApi.key !== 'your_newsapi_key_here') {
    try {
      const response = await axios.get(`${config.newsApi.baseUrl}/everything`, {
        params: {
          q: query,
          language: 'en',
          sortBy: 'publishedAt',
          pageSize: 8,
          page,
          apiKey: config.newsApi.key,
        },
        timeout: 8000,
      });

      const articles = (response.data.articles || []).map(a => ({
        title: a.title,
        description: a.description,
        url: a.url,
        source: a.source?.name,
        publishedAt: a.publishedAt,
      }));

      await cache.set(cacheKey, articles, 900); // 15 min
      return articles;
    } catch (err) {
      console.error('NewsAPI error:', err.message);
    }
  }

  // Fallback: GNews API (no key needed for basic)
  try {
    const response = await axios.get('https://gnews.io/api/v4/search', {
      params: {
        q: query.split(' ').slice(0, 3).join(' '),
        lang: 'en',
        max: 8,
        token: 'free', // public endpoint
      },
      timeout: 8000,
    });

    const articles = (response.data.articles || []).map(a => ({
      title: a.title,
      description: a.description,
      url: a.url,
      source: a.source?.name,
      publishedAt: a.publishedAt,
    }));

    await cache.set(cacheKey, articles, 900);
    return articles;
  } catch {}

  // Final fallback: static message
  return [];
}

async function fetchStockNews(symbol) {
  const cacheKey = `news:symbol:${symbol}`;
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  if (config.newsApi.key && config.newsApi.key !== 'your_newsapi_key_here') {
    try {
      const response = await axios.get(`${config.newsApi.baseUrl}/everything`, {
        params: {
          q: symbol,
          language: 'en',
          sortBy: 'publishedAt',
          pageSize: 5,
          apiKey: config.newsApi.key,
        },
        timeout: 8000,
      });

      const articles = (response.data.articles || []).slice(0, 5).map(a => ({
        title: a.title,
        url: a.url,
        source: a.source?.name,
        publishedAt: a.publishedAt,
      }));

      await cache.set(cacheKey, articles, 600);
      return articles;
    } catch (err) {
      console.error('Stock news error:', err.message);
    }
  }

  return [];
}

module.exports = { fetchNews, fetchStockNews, NEWS_CATEGORIES };
