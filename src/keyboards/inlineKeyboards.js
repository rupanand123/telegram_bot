/**
 * All Telegram Inline Keyboard layouts
 */

function mainMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '📈 Analyze Stock', callback_data: 'menu:analyze' },
        { text: '📊 Dashboard', callback_data: 'menu:dashboard' },
      ],
      [
        { text: '🔥 Top Gainers', callback_data: 'menu:gainers' },
        { text: '📉 Top Losers', callback_data: 'menu:losers' },
      ],
      [
        { text: '🚀 Market Scanner', callback_data: 'menu:scanner' },
        { text: '📰 Market News', callback_data: 'menu:news' },
      ],
      [
        { text: '💼 Portfolio', callback_data: 'menu:portfolio' },
        { text: '⭐ Watchlist', callback_data: 'menu:watchlist' },
      ],
      [
        { text: '🔔 My Alerts', callback_data: 'menu:alerts' },
        { text: '⚙️ Settings', callback_data: 'menu:settings' },
      ],
    ],
  };
}

function stockActionsKeyboard(symbol) {
  return {
    inline_keyboard: [
      [
        { text: '📊 AI Analysis', callback_data: `analyze:${symbol}` },
        { text: '📈 Price Chart', callback_data: `chart:line:1y:${symbol}` },
      ],
      [
        { text: '🕯 Candlestick', callback_data: `chart:candle:3mo:${symbol}` },
        { text: '📉 RSI Chart', callback_data: `chart:rsi:1y:${symbol}` },
      ],
      [
        { text: '⭐ Add to Watchlist', callback_data: `watchlist:add:${symbol}` },
        { text: '🔔 Set Alert', callback_data: `alert:new:${symbol}` },
      ],
      [
        { text: '📰 Latest News', callback_data: `news:symbol:${symbol}` },
        { text: '🏠 Main Menu', callback_data: 'menu:main' },
      ],
    ],
  };
}

function chartTimeframeKeyboard(symbol, chartType = 'line') {
  return {
    inline_keyboard: [
      [
        { text: '1D', callback_data: `chart:${chartType}:1d:${symbol}` },
        { text: '5D', callback_data: `chart:${chartType}:5d:${symbol}` },
        { text: '1M', callback_data: `chart:${chartType}:1mo:${symbol}` },
        { text: '3M', callback_data: `chart:${chartType}:3mo:${symbol}` },
      ],
      [
        { text: '6M', callback_data: `chart:${chartType}:6mo:${symbol}` },
        { text: '1Y', callback_data: `chart:${chartType}:1y:${symbol}` },
        { text: '5Y', callback_data: `chart:${chartType}:5y:${symbol}` },
        { text: 'MAX', callback_data: `chart:${chartType}:max:${symbol}` },
      ],
      [
        { text: '📈 Line', callback_data: `chart:line:1y:${symbol}` },
        { text: '🕯 Candle', callback_data: `chart:candle:3mo:${symbol}` },
        { text: '📊 Volume', callback_data: `chart:volume:1y:${symbol}` },
      ],
      [
        { text: '📉 RSI', callback_data: `chart:rsi:1y:${symbol}` },
        { text: '〰️ MACD', callback_data: `chart:macd:1y:${symbol}` },
        { text: '🔙 Back', callback_data: `stock:${symbol}` },
      ],
    ],
  };
}

function scannerKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '🔥 Top Gainers', callback_data: 'scanner:gainers' },
        { text: '📉 Top Losers', callback_data: 'scanner:losers' },
      ],
      [
        { text: '📈 Most Active', callback_data: 'scanner:actives' },
        { text: '🚀 Breakouts', callback_data: 'scanner:breakouts' },
      ],
      [
        { text: '💰 High Dividend', callback_data: 'scanner:dividend' },
        { text: '⚡ Momentum', callback_data: 'scanner:momentum' },
      ],
      [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
    ],
  };
}

function newsKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '🇮🇳 India Market', callback_data: 'news:india' },
        { text: '🇺🇸 US Market', callback_data: 'news:us' },
      ],
      [
        { text: '💻 Technology', callback_data: 'news:tech' },
        { text: '🏦 Banking', callback_data: 'news:banking' },
      ],
      [
        { text: '🪙 Crypto', callback_data: 'news:crypto' },
        { text: '📊 Economy', callback_data: 'news:economy' },
      ],
      [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
    ],
  };
}

function alertTypeKeyboard(symbol) {
  return {
    inline_keyboard: [
      [
        { text: '📈 Price Above', callback_data: `alert:type:price_above:${symbol}` },
        { text: '📉 Price Below', callback_data: `alert:type:price_below:${symbol}` },
      ],
      [
        { text: '📊 % Change', callback_data: `alert:type:percent_change:${symbol}` },
        { text: '🔊 Volume Spike', callback_data: `alert:type:volume_above:${symbol}` },
      ],
      [
        { text: '📉 RSI Oversold (<30)', callback_data: `alert:preset:rsi_below:30:${symbol}` },
        { text: '📈 RSI Overbought (>70)', callback_data: `alert:preset:rsi_above:70:${symbol}` },
      ],
      [{ text: '🔙 Cancel', callback_data: `stock:${symbol}` }],
    ],
  };
}

function portfolioKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '➕ Add Holding', callback_data: 'portfolio:add' },
        { text: '📊 View Holdings', callback_data: 'portfolio:view' },
      ],
      [
        { text: '📈 P&L Report', callback_data: 'portfolio:pnl' },
        { text: '🗑 Remove Stock', callback_data: 'portfolio:remove' },
      ],
      [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
    ],
  };
}

function watchlistKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '➕ Add Symbol', callback_data: 'watchlist:add_prompt' },
        { text: '🔄 Refresh Prices', callback_data: 'watchlist:refresh' },
      ],
      [
        { text: '🗑 Remove Symbol', callback_data: 'watchlist:remove_prompt' },
        { text: '📊 Analyze All', callback_data: 'watchlist:analyze_all' },
      ],
      [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
    ],
  };
}

function dashboardKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '🔄 Refresh', callback_data: 'dashboard:refresh' },
        { text: '📊 AI Summary', callback_data: 'dashboard:ai_summary' },
      ],
      [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
    ],
  };
}

function settingsKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: '💰 Currency: INR', callback_data: 'settings:currency:INR' },
        { text: '💵 Currency: USD', callback_data: 'settings:currency:USD' },
      ],
      [
        { text: '🔔 Alerts: ON', callback_data: 'settings:alerts:on' },
        { text: '🔕 Alerts: OFF', callback_data: 'settings:alerts:off' },
      ],
      [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
    ],
  };
}

function searchResultsKeyboard(results) {
  const keyboard = results.slice(0, 8).map(r => [
    {
      text: `${r.symbol} — ${(r.longname || r.shortname || '').substring(0, 30)}`,
      callback_data: `stock:${r.symbol}`,
    },
  ]);
  keyboard.push([{ text: '🏠 Main Menu', callback_data: 'menu:main' }]);
  return { inline_keyboard: keyboard };
}

function backToStockKeyboard(symbol) {
  return {
    inline_keyboard: [
      [
        { text: '🔙 Back to Stock', callback_data: `stock:${symbol}` },
        { text: '🏠 Main Menu', callback_data: 'menu:main' },
      ],
    ],
  };
}

module.exports = {
  mainMenuKeyboard,
  stockActionsKeyboard,
  chartTimeframeKeyboard,
  scannerKeyboard,
  newsKeyboard,
  alertTypeKeyboard,
  portfolioKeyboard,
  watchlistKeyboard,
  dashboardKeyboard,
  settingsKeyboard,
  searchResultsKeyboard,
  backToStockKeyboard,
};
