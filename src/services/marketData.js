/**
 * Market Data Service
 * Uses Yahoo Finance API via direct HTTP calls (no ESM issues)
 * Supports ALL global stocks: NSE, BSE, NYSE, NASDAQ, Crypto, Forex, ETFs, Commodities
 */

const axios = require('axios');
const cache = require('./cacheService');

// Yahoo Finance v8 API headers
const YF_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  Origin: 'https://finance.yahoo.com',
  Referer: 'https://finance.yahoo.com',
};

const YF_BASE = 'https://query1.finance.yahoo.com';
const YF_BASE2 = 'https://query2.finance.yahoo.com';

/**
 * Helper: try both Yahoo Finance query endpoints
 */
async function yfGet(path, params = {}, base = YF_BASE) {
  try {
    const res = await axios.get(`${base}${path}`, {
      params,
      headers: YF_HEADERS,
      timeout: 12000,
    });
    return res.data;
  } catch (err) {
    if (base === YF_BASE) {
      // Retry with query2
      return yfGet(path, params, YF_BASE2);
    }
    throw err;
  }
}

/**
 * Search for stocks globally
 */
async function searchSymbol(query) {
  const cacheKey = `search:${query.toLowerCase().trim()}`;
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  // First try: direct symbol lookup (most reliable)
  const directSymbol = query.trim().toUpperCase().replace(/\s+/g, '');
  const directResults = [];

  // Try direct Yahoo Finance autocomplete API
  try {
    const res = await axios.get('https://ac.finance.yahoo.com/v6/finance/autocomplete', {
      params: { query, lang: 'en-US', region: 'US', corsDomain: 'finance.yahoo.com' },
      headers: YF_HEADERS,
      timeout: 8000,
    });
    const items = res.data?.ResultSet?.Result || [];
    if (items.length > 0) {
      const quotes = items.slice(0, 12).map(r => ({
        symbol: r.symbol,
        longname: r.name,
        shortname: r.name,
        exchDisp: r.exchDisp || r.exch,
        typeDisp: r.typeDisp || r.type,
        quoteType: mapType(r.typeDisp || r.type),
        exchange: r.exchDisp || r.exch,
      }));
      await cache.set(cacheKey, quotes, 600);
      return quotes;
    }
  } catch {}

  // Second try: Yahoo Finance search v1
  try {
    const data = await yfGet('/v1/finance/search', {
      q: query,
      quotesCount: 12,
      newsCount: 0,
      enableFuzzyQuery: true,
      enableCb: false,
    });

    const quotes = (data?.finance?.result?.[0]?.quotes || [])
      .filter(q => q.symbol && q.quoteType);

    if (quotes.length > 0) {
      await cache.set(cacheKey, quotes, 600);
      return quotes;
    }
  } catch {}

  // Third try: Try direct quote lookup if query looks like a symbol
  if (/^[A-Z0-9.\-^]{1,15}$/i.test(query.trim())) {
    const suffixes = ['', '.NS', '.BO', '-USD', '=F', '=X'];
    const tryResults = [];
    for (const suffix of suffixes) {
      const sym = directSymbol + suffix;
      try {
        const q = await getQuote(sym);
        if (q && q.regularMarketPrice) {
          tryResults.push({
            symbol: sym,
            longname: q.longName || q.shortName || sym,
            shortname: q.shortName || sym,
            quoteType: q.quoteType,
            exchange: q.exchange,
          });
        }
      } catch {}
    }
    if (tryResults.length > 0) {
      await cache.set(cacheKey, tryResults, 600);
      return tryResults;
    }
  }

  return [];
}

function mapType(typeStr) {
  if (!typeStr) return 'EQUITY';
  const t = typeStr.toUpperCase();
  if (t.includes('ETF')) return 'ETF';
  if (t.includes('FUND') || t.includes('MUTUAL')) return 'MUTUALFUND';
  if (t.includes('CRYPTO') || t.includes('CURRENCY')) return 'CRYPTOCURRENCY';
  if (t.includes('FUTURE')) return 'FUTURE';
  if (t.includes('INDEX')) return 'INDEX';
  return 'EQUITY';
}



/**
 * Get real-time quote for a symbol
 */
async function getQuote(symbol) {
  const cacheKey = `quote:${symbol}`;
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  try {
    const data = await yfGet('/v8/finance/chart/' + encodeURIComponent(symbol), {
      interval: '1d',
      range: '1d',
      includePrePost: false,
    });

    const result = data?.chart?.result?.[0];
    if (!result) return null;

    const meta = result.meta;
    const quote = {
      symbol: meta.symbol,
      shortName: meta.shortName || meta.symbol,
      longName: meta.longName || meta.shortName || meta.symbol,
      currency: meta.currency,
      exchange: meta.exchangeName || meta.exchange,
      quoteType: meta.instrumentType || 'EQUITY',
      regularMarketPrice: meta.regularMarketPrice || meta.chartPreviousClose,
      regularMarketChange: (meta.regularMarketPrice || 0) - (meta.chartPreviousClose || 0),
      regularMarketChangePercent: meta.chartPreviousClose
        ? (((meta.regularMarketPrice || 0) - meta.chartPreviousClose) / meta.chartPreviousClose) * 100
        : 0,
      regularMarketDayHigh: meta.regularMarketDayHigh,
      regularMarketDayLow: meta.regularMarketDayLow,
      regularMarketVolume: meta.regularMarketVolume,
      regularMarketPreviousClose: meta.chartPreviousClose,
      fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
      marketState: meta.marketState,
      averageDailyVolume3Month: meta.averageDailyVolume3Month,
      trailingPE: meta.trailingPE,
      marketCap: meta.marketCap,
      dividendYield: meta.dividendYield,
    };

    await cache.set(cacheKey, quote, 60);
    return quote;
  } catch (err) {
    console.error(`Quote error for ${symbol}:`, err.message);
    return null;
  }
}

/**
 * Get real-time quotes for multiple symbols
 */
async function getQuotes(symbols) {
  const results = {};
  await Promise.allSettled(
    symbols.map(async sym => {
      const q = await getQuote(sym);
      if (q) results[sym] = q;
    })
  );
  return results;
}

/**
 * Get historical OHLCV data
 */
async function getHistorical(symbol, period = '1y', interval = '1d') {
  const cacheKey = `hist:${symbol}:${period}:${interval}`;
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  try {
    const data = await yfGet('/v8/finance/chart/' + encodeURIComponent(symbol), {
      range: period,
      interval: interval,
      includePrePost: false,
    });

    const result = data?.chart?.result?.[0];
    if (!result) return [];

    const timestamps = result.timestamp || [];
    const ohlcv = result.indicators?.quote?.[0] || {};

    const candles = timestamps.map((ts, i) => ({
      date: new Date(ts * 1000),
      open: ohlcv.open?.[i],
      high: ohlcv.high?.[i],
      low: ohlcv.low?.[i],
      close: ohlcv.close?.[i],
      volume: ohlcv.volume?.[i],
    })).filter(c => c.close != null);

    await cache.set(cacheKey, candles, 300);
    return candles;
  } catch (err) {
    console.error(`Historical error for ${symbol}:`, err.message);
    return [];
  }
}

/**
 * Get market movers using Yahoo Finance screener
 */
async function getMarketMovers(type = 'day_gainers') {
  const cacheKey = `movers:${type}`;
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  try {
    const data = await yfGet('/v1/finance/screener/predefined/saved', {
      scrIds: type,
      count: 10,
      formatted: false,
    });

    const quotes = data?.finance?.result?.[0]?.quotes || [];
    const normalized = quotes.map(q => ({
      symbol: q.symbol,
      shortName: q.shortName || q.longName || q.symbol,
      currency: q.currency,
      regularMarketPrice: q.regularMarketPrice,
      regularMarketChange: q.regularMarketChange,
      regularMarketChangePercent: q.regularMarketChangePercent,
      regularMarketVolume: q.regularMarketVolume,
    }));

    await cache.set(cacheKey, normalized, 300);
    return normalized;
  } catch (err) {
    console.error(`Movers error (${type}):`, err.message);
    return [];
  }
}

/**
 * Dashboard symbols map
 */
const DASHBOARD_SYMBOLS = {
  'NIFTY 50': '^NSEI',
  SENSEX: '^BSESN',
  BANKNIFTY: '^NSEBANK',
  NASDAQ: '^IXIC',
  'S&P 500': '^GSPC',
  'DOW JONES': '^DJI',
  VIX: '^VIX',
  Gold: 'GC=F',
  Silver: 'SI=F',
  'Crude Oil': 'CL=F',
  Bitcoin: 'BTC-USD',
  Ethereum: 'ETH-USD',
};

/**
 * Get all dashboard data in parallel
 */
async function getDashboardData() {
  const cacheKey = 'dashboard';
  const cached = await cache.get(cacheKey);
  if (cached) return cached;

  const data = {};

  await Promise.allSettled(
    Object.entries(DASHBOARD_SYMBOLS).map(async ([name, sym]) => {
      try {
        const q = await getQuote(sym);
        if (q) {
          data[name] = {
            symbol: sym,
            price: q.regularMarketPrice,
            change: q.regularMarketChange,
            changePercent: q.regularMarketChangePercent,
            currency: q.currency,
          };
        }
      } catch {
        data[name] = null;
      }
    })
  );

  await cache.set(cacheKey, data, 120);
  return data;
}

module.exports = {
  searchSymbol,
  getQuote,
  getQuotes,
  getHistorical,
  getMarketMovers,
  getDashboardData,
  DASHBOARD_SYMBOLS,
};
