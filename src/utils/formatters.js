/**
 * Message formatters for Telegram output
 */

/**
 * Format currency with symbol
 */
function formatPrice(price, currency = 'USD') {
  if (!price && price !== 0) return 'N/A';
  const sym = currency === 'INR' ? '₹' : currency === 'EUR' ? '€' : '$';
  if (price >= 1000) return `${sym}${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  return `${sym}${price.toFixed(2)}`;
}

/**
 * Format market cap
 */
function formatMarketCap(cap, currency = 'USD') {
  if (!cap) return 'N/A';
  const sym = currency === 'INR' ? '₹' : '$';
  if (cap >= 1e12) return `${sym}${(cap / 1e12).toFixed(2)}T`;
  if (cap >= 1e9) return `${sym}${(cap / 1e9).toFixed(2)}B`;
  if (cap >= 1e6) return `${sym}${(cap / 1e6).toFixed(2)}M`;
  return `${sym}${cap.toLocaleString()}`;
}

/**
 * Format volume
 */
function formatVolume(vol) {
  if (!vol) return 'N/A';
  if (vol >= 1e9) return `${(vol / 1e9).toFixed(2)}B`;
  if (vol >= 1e6) return `${(vol / 1e6).toFixed(2)}M`;
  if (vol >= 1e3) return `${(vol / 1e3).toFixed(1)}K`;
  return vol.toString();
}

/**
 * Format price change with arrow
 */
function formatChange(change, changePercent) {
  if (!change && change !== 0) return 'N/A';
  const arrow = change >= 0 ? '▲' : '▼';
  const emoji = change >= 0 ? '🟢' : '🔴';
  return `${emoji} ${arrow} ${Math.abs(change).toFixed(2)} (${Math.abs(changePercent || 0).toFixed(2)}%)`;
}

/**
 * Format quote type
 */
function formatQuoteType(type) {
  const types = {
    EQUITY: '📈 Stock',
    ETF: '📊 ETF',
    MUTUALFUND: '💼 Mutual Fund',
    CRYPTOCURRENCY: '🪙 Crypto',
    CURRENCY: '💱 Forex',
    FUTURE: '📦 Future',
    INDEX: '📊 Index',
    OPTION: '📋 Option',
  };
  return types[type] || type;
}

/**
 * Format full stock quote message
 */
function formatQuoteMessage(quote) {
  const currency = quote.currency || 'USD';
  const price = formatPrice(quote.regularMarketPrice, currency);
  const change = formatChange(quote.regularMarketChange, quote.regularMarketChangePercent);
  const marketCap = formatMarketCap(quote.marketCap, currency);
  const volume = formatVolume(quote.regularMarketVolume);
  const high52w = formatPrice(quote.fiftyTwoWeekHigh, currency);
  const low52w = formatPrice(quote.fiftyTwoWeekLow, currency);
  const dayHigh = formatPrice(quote.regularMarketDayHigh, currency);
  const dayLow = formatPrice(quote.regularMarketDayLow, currency);

  const marketState = quote.marketState === 'REGULAR' ? '🟢 Market Open' : '🔴 Market Closed';
  const isIndian = currency === 'INR';

  return `╔══════════════════════════╗
║  ${(quote.symbol || '').padEnd(26)}║
╚══════════════════════════╝

*${quote.longName || quote.shortName || quote.symbol}*
${formatQuoteType(quote.quoteType)} • ${quote.exchange || 'N/A'} • ${marketState}

💰 *Price:* \`${price}\`
📊 *Change:* ${change}

┌─────────────────────────┐
│ 📅 *Today's Range*        │
│  High: \`${dayHigh}\`  
│  Low:  \`${dayLow}\`  
└─────────────────────────┘

┌─────────────────────────┐
│ 📆 *52-Week Range*        │
│  High: \`${high52w}\`  
│  Low:  \`${low52w}\`  
└─────────────────────────┘

📦 *Market Cap:* \`${marketCap}\`
📊 *Volume:* \`${volume}\`
${quote.trailingPE ? `📈 *P/E Ratio:* \`${quote.trailingPE.toFixed(2)}\`` : ''}
${quote.dividendYield ? `💰 *Dividend Yield:* \`${(quote.dividendYield * 100).toFixed(2)}%\`` : ''}
${quote.sector ? `🏭 *Sector:* ${quote.sector}` : ''}
${quote.industry ? `🏢 *Industry:* ${quote.industry}` : ''}

_Updated: ${new Date().toLocaleTimeString('en-IN', { timeZone: isIndian ? 'Asia/Kolkata' : 'America/New_York' })}_`;
}

/**
 * Format dashboard message
 */
function formatDashboardMessage(data) {
  const formatRow = (name, d) => {
    if (!d) return `• ${name}: ⚠️ N/A`;
    const change = d.changePercent >= 0 ? `🟢 +${d.changePercent.toFixed(2)}%` : `🔴 ${d.changePercent.toFixed(2)}%`;
    const price = d.price ? d.price.toFixed(d.price >= 1000 ? 0 : 2) : 'N/A';
    return `• *${name}:* \`${price}\` ${change}`;
  };

  const indices = ['NIFTY 50', 'SENSEX', 'BANKNIFTY', 'NASDAQ', 'S&P 500', 'DOW JONES', 'VIX'];
  const commodities = ['Gold', 'Silver', 'Crude Oil'];
  const crypto = ['Bitcoin', 'Ethereum'];

  return `📊 *MARKET DASHBOARD*
_${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}_

━━━━━ 📈 *INDICES* ━━━━━
${indices.map(n => formatRow(n, data[n])).join('\n')}

━━━━━ 🪙 *COMMODITIES* ━━━━━
${commodities.map(n => formatRow(n, data[n])).join('\n')}

━━━━━ 🔐 *CRYPTO* ━━━━━
${crypto.map(n => formatRow(n, data[n])).join('\n')}`;
}

/**
 * Format search result list
 */
function formatSearchResults(results, query) {
  if (!results.length) {
    return `❌ No results found for *"${query}"*\n\nTry searching with:\n• Full company name\n• Stock symbol (e.g., RELIANCE, AAPL)\n• Add exchange suffix: RELIANCE.NS, TCS.BO`;
  }

  const lines = results.slice(0, 10).map((r, i) => {
    const name = (r.longname || r.shortname || '').substring(0, 35);
    const type = formatQuoteType(r.quoteType);
    return `${i + 1}. *${r.symbol}* — ${name}\n   ${type} • ${r.exchange || 'N/A'}`;
  });

  return `🔍 *Search Results for "${query}"*\n\n${lines.join('\n\n')}\n\n_Tap a symbol below to view details:_`;
}

/**
 * Format watchlist message
 */
function formatWatchlistMessage(holdings, prices) {
  if (!holdings.length) {
    return `⭐ *Your Watchlist is Empty*\n\nUse /add SYMBOL to add stocks\nExample: /add RELIANCE\nExample: /add AAPL`;
  }

  const lines = holdings.map(h => {
    const q = prices[h.symbol];
    if (!q) return `• *${h.symbol}* — ⚠️ Data unavailable`;
    const change = q.regularMarketChangePercent >= 0
      ? `🟢 +${q.regularMarketChangePercent.toFixed(2)}%`
      : `🔴 ${q.regularMarketChangePercent.toFixed(2)}%`;
    const price = formatPrice(q.regularMarketPrice, q.currency);
    return `• *${h.symbol}* \`${price}\` ${change}`;
  });

  return `⭐ *Your Watchlist*\n\n${lines.join('\n')}\n\n_Last updated: ${new Date().toLocaleTimeString()}_`;
}

/**
 * Format portfolio message
 */
function formatPortfolioMessage(holdings, quotes) {
  if (!holdings.length) {
    return `💼 *Your Portfolio is Empty*\n\nUse /buy SYMBOL QUANTITY PRICE to add holdings\nExample: /buy RELIANCE 10 2500`;
  }

  let totalInvested = 0;
  let totalCurrent = 0;

  const lines = holdings.map(h => {
    const q = quotes[h.symbol];
    const currentPrice = q?.regularMarketPrice || h.avgBuyPrice;
    const invested = h.avgBuyPrice * h.quantity;
    const current = currentPrice * h.quantity;
    const pnl = current - invested;
    const pnlPct = ((pnl / invested) * 100).toFixed(2);
    totalInvested += invested;
    totalCurrent += current;

    const pnlStr = pnl >= 0 ? `🟢 +${pnlPct}%` : `🔴 ${pnlPct}%`;
    const currency = q?.currency || 'INR';
    return `*${h.symbol}* (${h.quantity} shares)\nBuy: ${formatPrice(h.avgBuyPrice, currency)} → Now: ${formatPrice(currentPrice, currency)} ${pnlStr}\nP&L: ${formatPrice(Math.abs(pnl), currency)} ${pnl >= 0 ? '📈' : '📉'}`;
  });

  const totalPnl = totalCurrent - totalInvested;
  const totalPnlPct = ((totalPnl / totalInvested) * 100).toFixed(2);
  const overallEmoji = totalPnl >= 0 ? '📈' : '📉';

  return `💼 *Portfolio Summary*

${lines.join('\n\n')}

━━━━━━━━━━━━━━━━━━━━
📦 *Total Invested:* ${formatPrice(totalInvested, 'INR')}
💰 *Current Value:* ${formatPrice(totalCurrent, 'INR')}
${overallEmoji} *Total P&L:* ${formatPrice(Math.abs(totalPnl), 'INR')} (${totalPnl >= 0 ? '+' : ''}${totalPnlPct}%)`;
}

/**
 * Format news articles
 */
function formatNewsMessage(articles, category) {
  const categoryNames = {
    india: '🇮🇳 India Market',
    us: '🇺🇸 US Market',
    tech: '💻 Technology',
    banking: '🏦 Banking',
    crypto: '🪙 Crypto',
    economy: '📊 Economy',
  };

  if (!articles.length) {
    return `📰 *${categoryNames[category] || 'Market'} News*\n\nNo news available at the moment.\nTry again later or configure a NewsAPI key.`;
  }

  const lines = articles.slice(0, 6).map((a, i) => {
    const age = formatAge(a.publishedAt);
    return `${i + 1}. [${a.title}](${a.url})\n   _${a.source} • ${age}_`;
  });

  return `📰 *${categoryNames[category] || 'Market'} News*\n\n${lines.join('\n\n')}`;
}

/**
 * Format market movers
 */
function formatMovers(stocks, type) {
  const titles = {
    gainers: '🔥 Top Gainers',
    losers: '📉 Top Losers',
    actives: '📈 Most Active',
  };

  if (!stocks.length) return `${titles[type] || 'Movers'}\n\n⚠️ Data temporarily unavailable`;

  const lines = stocks.slice(0, 10).map((s, i) => {
    const changeEmoji = (s.regularMarketChangePercent || 0) >= 0 ? '🟢' : '🔴';
    const change = `${changeEmoji} ${(s.regularMarketChangePercent || 0) >= 0 ? '+' : ''}${(s.regularMarketChangePercent || 0).toFixed(2)}%`;
    const price = formatPrice(s.regularMarketPrice, s.currency);
    const vol = formatVolume(s.regularMarketVolume);
    return `${i + 1}. *${s.symbol}* \`${price}\` ${change}\n   Vol: ${vol} • ${s.shortName || ''}`.substring(0, 120);
  });

  return `${titles[type] || 'Market Movers'}\n_${new Date().toLocaleTimeString()}_\n\n${lines.join('\n\n')}`;
}

/**
 * Format age of news
 */
function formatAge(dateStr) {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * Format alerts list
 */
function formatAlertsMessage(alerts) {
  if (!alerts.length) {
    return `🔔 *Your Alerts*\n\nNo active alerts.\n\nUse /alert to create one.\nExample: /alert RELIANCE > 3000`;
  }

  const typeLabels = {
    price_above: '📈 Price Above',
    price_below: '📉 Price Below',
    percent_change: '📊 % Change',
    volume_above: '🔊 Volume Above',
    rsi_above: '📈 RSI Above',
    rsi_below: '📉 RSI Below',
  };

  const lines = alerts.map((a, i) => {
    const label = typeLabels[a.type] || a.type;
    return `${i + 1}. *${a.symbol}* — ${label} ${a.targetValue}\n   ${a.isActive ? '🟢 Active' : '⚫ Inactive'}`;
  });

  return `🔔 *Your Alerts*\n\n${lines.join('\n\n')}`;
}

module.exports = {
  formatPrice,
  formatMarketCap,
  formatVolume,
  formatChange,
  formatQuoteType,
  formatQuoteMessage,
  formatDashboardMessage,
  formatSearchResults,
  formatWatchlistMessage,
  formatPortfolioMessage,
  formatNewsMessage,
  formatMovers,
  formatAlertsMessage,
};
