require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const mongoose = require('mongoose');
const express = require('express');
const config = require('./config/config');

// Services
const cache = require('./services/cacheService');
const marketData = require('./services/marketData');
const aiAnalysis = require('./services/aiAnalysis');
const chartService = require('./services/chartService');
const newsService = require('./services/newsService');
const alertsService = require('./services/alertsService');

// Models
const User = require('./models/User');
const Watchlist = require('./models/Watchlist');
const Alert = require('./models/Alert');
const Portfolio = require('./models/Portfolio');

// Utilities
const keyboards = require('./keyboards/inlineKeyboards');
const formatters = require('./utils/formatters');
const indicators = require('./utils/indicators');
const db = require('./utils/dbHelper');

// ─── Initialize Bot ───────────────────────────────────────────────────────────
const bot = new TelegramBot(config.telegram.token, { polling: true });
console.log('🤖 Telegram bot initialized');

// ─── Connect MongoDB ──────────────────────────────────────────────────────────
mongoose.set('bufferCommands', false); // Don't buffer when MongoDB is offline
mongoose
  .connect(config.mongodb.uri, { serverSelectionTimeoutMS: 5000 })

  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.log('⚠️  MongoDB not connected:', err.message, '(running without persistence)'));

// ─── Connect Redis Cache ───────────────────────────────────────────────────────
cache.initRedis().then(() => {});

// ─── Start Alert Monitor ───────────────────────────────────────────────────────
alertsService.startAlertMonitor(bot);

// ─── Session State (in-memory for conversation flows) ─────────────────────────
const sessions = {};

function getSession(userId) {
  if (!sessions[userId]) sessions[userId] = { state: 'idle', data: {} };
  return sessions[userId];
}

function setSession(userId, state, data = {}) {
  sessions[userId] = { state, data };
}

function clearSession(userId) {
  sessions[userId] = { state: 'idle', data: {} };
}

// ─── Ensure User Exists ────────────────────────────────────────────────────────
async function ensureUser(msg) {
  try {
    const u = msg.from;
    await db.safeFindOneAndUpdate(
      User,
      { telegramId: u.id },
      {
        $setOnInsert: {
          telegramId: u.id,
          username: u.username,
          firstName: u.first_name,
          lastName: u.last_name,
          joinedAt: new Date(),
        },
        $set: { lastActive: new Date() },
      },
      { upsert: true, new: true }
    );
  } catch {}
}

// ─── Helper: Send typing indicator ────────────────────────────────────────────
function sendTyping(chatId) {
  bot.sendChatAction(chatId, 'typing').catch(() => {});
}

// ─── Handle Loading Stock Quote + Show Actions ────────────────────────────────
async function showStockInfo(chatId, symbol, messageId = null) {
  sendTyping(chatId);
  const loadingMsg = await bot.sendMessage(chatId, `⏳ Loading *${symbol}*...`, { parse_mode: 'Markdown' });

  try {
    const quote = await marketData.getQuote(symbol);
    if (!quote || !quote.regularMarketPrice) {
      await bot.editMessageText(
        `❌ Symbol *${symbol}* not found or no market data available.\n\nTry:\n• Adding exchange suffix: ${symbol}.NS (NSE) or ${symbol}.BO (BSE)\n• Search using /search ${symbol}`,
        { chat_id: chatId, message_id: loadingMsg.message_id, parse_mode: 'Markdown' }
      );
      return;
    }

    const text = formatters.formatQuoteMessage(quote);
    await bot.editMessageText(text, {
      chat_id: chatId,
      message_id: loadingMsg.message_id,
      parse_mode: 'Markdown',
      reply_markup: keyboards.stockActionsKeyboard(symbol),
    });
  } catch (err) {
    await bot.editMessageText(`❌ Error fetching *${symbol}*: ${err.message}`, {
      chat_id: chatId,
      message_id: loadingMsg.message_id,
      parse_mode: 'Markdown',
    });
  }
}

// ─── Handle Full AI Analysis ──────────────────────────────────────────────────
async function showAnalysis(chatId, symbol) {
  sendTyping(chatId);
  const loadMsg = await bot.sendMessage(chatId, `🤖 Running AI analysis for *${symbol}*...\n_This may take 10-15 seconds_`, {
    parse_mode: 'Markdown',
  });

  try {
    const [quote, historical] = await Promise.all([
      marketData.getQuote(symbol),
      marketData.getHistorical(symbol, '1y', '1d'),
    ]);

    if (!quote) {
      await bot.editMessageText(`❌ Could not fetch data for *${symbol}*`, {
        chat_id: chatId, message_id: loadMsg.message_id, parse_mode: 'Markdown',
      });
      return;
    }

    const techIndicators = historical.length >= 30
      ? indicators.calculateAll(historical)
      : { rsi: null, macd: null, bb: null, sr: { support: [], resistance: [] }, momentum: 50, sma: {} };

    const analysis = await aiAnalysis.analyzeStock({}, techIndicators, quote);

    await bot.editMessageText(
      `📊 *AI Analysis: ${symbol}*\n\n${analysis}`,
      {
        chat_id: chatId,
        message_id: loadMsg.message_id,
        parse_mode: 'Markdown',
        reply_markup: keyboards.backToStockKeyboard(symbol),
      }
    );

    // Also send a chart
    if (historical.length >= 5) {
      bot.sendChatAction(chatId, 'upload_photo').catch(() => {});
      const chartBuf = await chartService.generatePriceChart(symbol, historical, '1y');
      await bot.sendPhoto(chatId, chartBuf, {
        caption: `📈 *${symbol}* — 1 Year Price Chart`,
        parse_mode: 'Markdown',
        reply_markup: keyboards.chartTimeframeKeyboard(symbol, 'line'),
      });
    }
  } catch (err) {
    await bot.editMessageText(`❌ Analysis failed: ${err.message}`, {
      chat_id: chatId, message_id: loadMsg.message_id, parse_mode: 'Markdown',
    });
  }
}

// ─── Handle Chart Generation ──────────────────────────────────────────────────
async function showChart(chatId, chartType, period, symbol) {
  bot.sendChatAction(chatId, 'upload_photo').catch(() => {});

  const intervalMap = {
    '1d': '5m', '5d': '15m', '1mo': '1h', '3mo': '1d',
    '6mo': '1d', '1y': '1d', '5y': '1wk', 'max': '1mo',
  };
  const interval = intervalMap[period] || '1d';

  try {
    const historical = await marketData.getHistorical(symbol, period, interval);

    if (!historical.length) {
      await bot.sendMessage(chatId, `❌ No chart data for *${symbol}* (${period})`, { parse_mode: 'Markdown' });
      return;
    }

    let chartBuf;
    const closes = historical.map(d => d.close).filter(Boolean);

    switch (chartType) {
      case 'candle':
        chartBuf = await chartService.generateCandlestickChart(symbol, historical, period);
        break;
      case 'rsi':
        chartBuf = closes.length >= 20
          ? await chartService.generateRSIChart(symbol, closes)
          : await chartService.generatePriceChart(symbol, historical, period);
        break;
      case 'macd':
        chartBuf = closes.length >= 35
          ? await chartService.generateMACDChart(symbol, closes)
          : await chartService.generatePriceChart(symbol, historical, period);
        break;
      case 'volume':
        chartBuf = await chartService.generateVolumeChart(symbol, historical);
        break;
      default:
        chartBuf = await chartService.generatePriceChart(symbol, historical, period);
    }

    await bot.sendPhoto(chatId, chartBuf, {
      caption: `📊 *${symbol}* — ${chartType.charAt(0).toUpperCase() + chartType.slice(1)} Chart (${period.toUpperCase()})`,
      parse_mode: 'Markdown',
      reply_markup: keyboards.chartTimeframeKeyboard(symbol, chartType),
    });
  } catch (err) {
    await bot.sendMessage(chatId, `❌ Chart error: ${err.message}`, { parse_mode: 'Markdown' });
  }
}

// ─── /start Command ────────────────────────────────────────────────────────────
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  await ensureUser(msg);
  clearSession(msg.from.id);

  const name = msg.from.first_name || 'Trader';
  const welcomeText = `🚀 *Welcome to Stock Market Bot, ${name}!*

Your AI-powered personal stock market assistant.

*What I can do:*
📈 Real-time prices for ANY global stock
🤖 AI-powered analysis with Buy/Hold/Sell signals
📊 Interactive charts (Line, Candlestick, RSI, MACD)
⭐ Unlimited watchlists & portfolio tracking
🔔 Smart price & indicator alerts
📰 Live market news
🔥 Top gainers, losers & market scanner

*Quick Commands:*
\`/search RELIANCE\` — Search any stock
\`/analyze AAPL\` — AI analysis
\`/dashboard\` — Market overview
\`/watchlist\` — Your watchlist
\`/alert TSLA > 250\` — Set price alert
\`/portfolio\` — Track portfolio

_Supports NSE, BSE, NYSE, NASDAQ, Crypto, Forex, ETFs & more!_`;

  await bot.sendMessage(chatId, welcomeText, {
    parse_mode: 'Markdown',
    reply_markup: keyboards.mainMenuKeyboard(),
  });
});

// ─── /help Command ─────────────────────────────────────────────────────────────
bot.onText(/\/help/, async (msg) => {
  const chatId = msg.chat.id;
  await bot.sendMessage(chatId, `📖 *Stock Bot Help*

*Stock Commands:*
\`/search <query>\` — Search stocks globally
\`/analyze <symbol>\` — Full AI analysis + chart
\`/quote <symbol>\` — Quick price quote
\`/chart <symbol>\` — Generate chart

*Watchlist:*
\`/watchlist\` — View your watchlist
\`/add <symbol>\` — Add to watchlist
\`/remove <symbol>\` — Remove from watchlist

*Portfolio:*
\`/portfolio\` — View portfolio
\`/buy <symbol> <qty> <price>\` — Add holding
\`/sell <symbol>\` — Remove holding

*Alerts:*
\`/alert <symbol> > <price>\` — Price above alert
\`/alert <symbol> < <price>\` — Price below alert
\`/alerts\` — View active alerts

*Market:*
\`/dashboard\` — Market overview
\`/gainers\` — Top gainers
\`/losers\` — Top losers
\`/news\` — Market news

*Examples:*
\`/search Reliance Industries\`
\`/analyze RELIANCE.NS\`
\`/add TCS.NS\`
\`/buy INFY.NS 50 1800\`
\`/alert BTCUSD > 100000\`

_Tip: You can also just type a stock symbol directly!_`, {
    parse_mode: 'Markdown',
    reply_markup: keyboards.mainMenuKeyboard(),
  });
});

// ─── /search Command ───────────────────────────────────────────────────────────
bot.onText(/\/search (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const query = match[1].trim();
  await ensureUser(msg);

  sendTyping(chatId);
  const loadMsg = await bot.sendMessage(chatId, `🔍 Searching for *"${query}"*...`, { parse_mode: 'Markdown' });

  const results = await marketData.searchSymbol(query);
  const text = formatters.formatSearchResults(results, query);

  await bot.editMessageText(text, {
    chat_id: chatId,
    message_id: loadMsg.message_id,
    parse_mode: 'Markdown',
    disable_web_page_preview: true,
    reply_markup: keyboards.searchResultsKeyboard(results),
  });
});

// ─── /analyze Command ──────────────────────────────────────────────────────────
bot.onText(/\/analyze (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const symbol = match[1].trim().toUpperCase();
  await ensureUser(msg);
  await showAnalysis(chatId, symbol);
});

// ─── /quote Command ────────────────────────────────────────────────────────────
bot.onText(/\/quote (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const symbol = match[1].trim().toUpperCase();
  await ensureUser(msg);
  await showStockInfo(chatId, symbol);
});

// ─── /chart Command ────────────────────────────────────────────────────────────
bot.onText(/\/chart (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const symbol = match[1].trim().toUpperCase();
  await ensureUser(msg);
  await showChart(chatId, 'line', '1y', symbol);
});

// ─── /dashboard Command ────────────────────────────────────────────────────────
bot.onText(/\/dashboard/, async (msg) => {
  const chatId = msg.chat.id;
  sendTyping(chatId);
  const loadMsg = await bot.sendMessage(chatId, '📊 Loading market dashboard...', { parse_mode: 'Markdown' });

  const data = await marketData.getDashboardData();
  const text = formatters.formatDashboardMessage(data);

  await bot.editMessageText(text, {
    chat_id: chatId,
    message_id: loadMsg.message_id,
    parse_mode: 'Markdown',
    reply_markup: keyboards.dashboardKeyboard(),
  });
});

// ─── /gainers Command ──────────────────────────────────────────────────────────
bot.onText(/\/gainers/, async (msg) => {
  const chatId = msg.chat.id;
  sendTyping(chatId);
  const loadMsg = await bot.sendMessage(chatId, '🔥 Loading top gainers...', { parse_mode: 'Markdown' });
  const stocks = await marketData.getMarketMovers('day_gainers');
  const text = formatters.formatMovers(stocks, 'gainers');
  await bot.editMessageText(text, {
    chat_id: chatId, message_id: loadMsg.message_id, parse_mode: 'Markdown',
    reply_markup: keyboards.scannerKeyboard(),
  });
});

// ─── /losers Command ───────────────────────────────────────────────────────────
bot.onText(/\/losers/, async (msg) => {
  const chatId = msg.chat.id;
  sendTyping(chatId);
  const loadMsg = await bot.sendMessage(chatId, '📉 Loading top losers...', { parse_mode: 'Markdown' });
  const stocks = await marketData.getMarketMovers('day_losers');
  const text = formatters.formatMovers(stocks, 'losers');
  await bot.editMessageText(text, {
    chat_id: chatId, message_id: loadMsg.message_id, parse_mode: 'Markdown',
    reply_markup: keyboards.scannerKeyboard(),
  });
});

// ─── /watchlist Command ────────────────────────────────────────────────────────
bot.onText(/\/watchlist/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  await ensureUser(msg);
  sendTyping(chatId);

  const wl = await db.safeFind(Watchlist, { userId });
  const holdings = wl?.symbols || [];

  if (!holdings.length) {
    return bot.sendMessage(chatId,
      '⭐ *Your Watchlist is Empty*\n\nUse /add SYMBOL to add stocks\nExample: `/add RELIANCE.NS`\nExample: `/add AAPL`',
      { parse_mode: 'Markdown', reply_markup: keyboards.watchlistKeyboard() }
    );
  }

  const symbols = holdings.map(h => h.symbol);
  const prices = await marketData.getQuotes(symbols);
  const text = formatters.formatWatchlistMessage(holdings, prices);

  bot.sendMessage(chatId, text, {
    parse_mode: 'Markdown',
    reply_markup: keyboards.watchlistKeyboard(),
    disable_web_page_preview: true,
  });
});

// ─── /add Command ──────────────────────────────────────────────────────────────
bot.onText(/\/add (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const symbol = match[1].trim().toUpperCase();
  await ensureUser(msg);

  try {
    const quote = await marketData.getQuote(symbol);
    if (!quote || !quote.regularMarketPrice) {
      return bot.sendMessage(chatId, `❌ Symbol *${symbol}* not found. Try adding exchange suffix:\n• ${symbol}.NS (NSE)\n• ${symbol}.BO (BSE)`, {
        parse_mode: 'Markdown',
      });
    }

    await db.safeFindOneAndUpdate(
      Watchlist,
      { userId },
      {
        $addToSet: {
          symbols: { symbol, addedAt: new Date() },
        },
        $setOnInsert: { name: 'My Watchlist', createdAt: new Date() },
        $set: { updatedAt: new Date() },
      },
      { upsert: true }
    );

    const price = formatters.formatPrice(quote.regularMarketPrice, quote.currency);
    bot.sendMessage(chatId,
      `✅ *${symbol}* added to watchlist!\n💰 Current Price: ${price}`,
      { parse_mode: 'Markdown', reply_markup: keyboards.stockActionsKeyboard(symbol) }
    );
  } catch (err) {
    bot.sendMessage(chatId, `❌ Error: ${err.message}`, { parse_mode: 'Markdown' });
  }
});

// ─── /remove Command ───────────────────────────────────────────────────────────
bot.onText(/\/remove (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const symbol = match[1].trim().toUpperCase();
  await ensureUser(msg);

  try {
    await db.safeFindOneAndUpdate(
      Watchlist,
      { userId },
      { $pull: { symbols: { symbol } }, $set: { updatedAt: new Date() } }
    );
    bot.sendMessage(chatId, `🗑 *${symbol}* removed from watchlist.`, {
      parse_mode: 'Markdown',
      reply_markup: keyboards.watchlistKeyboard(),
    });
  } catch (err) {
    bot.sendMessage(chatId, `❌ Error: ${err.message}`, { parse_mode: 'Markdown' });
  }
});

// ─── /portfolio Command ────────────────────────────────────────────────────────
bot.onText(/\/portfolio/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  await ensureUser(msg);
  sendTyping(chatId);

  const portfolio = await db.safeFind(Portfolio, { userId });
  const holdings = portfolio?.holdings || [];

  if (!holdings.length) {
    return bot.sendMessage(chatId,
      '💼 *Portfolio is Empty*\n\nAdd holdings with:\n`/buy SYMBOL QUANTITY PRICE`\n\nExample: `/buy RELIANCE.NS 10 2500`',
      { parse_mode: 'Markdown', reply_markup: keyboards.portfolioKeyboard() }
    );
  }

  const symbols = holdings.map(h => h.symbol);
  const quotes = await marketData.getQuotes(symbols);
  const text = formatters.formatPortfolioMessage(holdings, quotes);

  bot.sendMessage(chatId, text, {
    parse_mode: 'Markdown',
    reply_markup: keyboards.portfolioKeyboard(),
  });
});

// ─── /buy Command ──────────────────────────────────────────────────────────────
bot.onText(/\/buy (.+) (\d+\.?\d*) (\d+\.?\d*)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const symbol = match[1].trim().toUpperCase();
  const quantity = parseFloat(match[2]);
  const price = parseFloat(match[3]);
  await ensureUser(msg);

  try {
    const quote = await marketData.getQuote(symbol);

    await db.safeFindOneAndUpdate(
      Portfolio,
      { userId },
      {
        $push: {
          holdings: {
            symbol,
            companyName: quote?.longName || quote?.shortName || symbol,
            exchange: quote?.exchange || 'N/A',
            quantity,
            avgBuyPrice: price,
            sector: quote?.sector || 'N/A',
            addedAt: new Date(),
          },
        },
        $set: { updatedAt: new Date() },
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true }
    );

    const currentPrice = formatters.formatPrice(quote?.regularMarketPrice || price, quote?.currency || 'INR');
    const invested = formatters.formatPrice(quantity * price, quote?.currency || 'INR');
    bot.sendMessage(chatId,
      `✅ *${symbol}* added to portfolio!\n\n📦 Qty: ${quantity} shares\n💰 Buy Price: ${formatters.formatPrice(price, quote?.currency || 'INR')}\n📊 Invested: ${invested}\n📈 Current: ${currentPrice}`,
      { parse_mode: 'Markdown', reply_markup: keyboards.portfolioKeyboard() }
    );
  } catch (err) {
    bot.sendMessage(chatId, `❌ Error: ${err.message}`, { parse_mode: 'Markdown' });
  }
});

// ─── /alert Command ────────────────────────────────────────────────────────────
bot.onText(/\/alert (.+) ([><!]) (.+)/, async (msg, match) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const symbol = match[1].trim().toUpperCase();
  const operator = match[2].trim();
  const value = parseFloat(match[3]);
  await ensureUser(msg);

  if (isNaN(value)) {
    return bot.sendMessage(chatId, '❌ Invalid value. Use: `/alert SYMBOL > 3000`', { parse_mode: 'Markdown' });
  }

  const type = operator === '>' ? 'price_above' : 'price_below';

  try {
    await db.safeCreate(Alert, {
      userId,
      symbol,
      type,
      targetValue: value,
      isActive: true,
    });

    const currentQuote = await marketData.getQuote(symbol);
    const currentPrice = currentQuote?.regularMarketPrice
      ? `\nCurrent price: ${formatters.formatPrice(currentQuote.regularMarketPrice, currentQuote.currency)}`
      : '';

    bot.sendMessage(chatId,
      `🔔 *Alert Created!*\n\n📊 *${symbol}* ${operator === '>' ? 'above' : 'below'} *${value}*${currentPrice}\n\nYou'll be notified when triggered.`,
      { parse_mode: 'Markdown', reply_markup: keyboards.backToStockKeyboard(symbol) }
    );
  } catch (err) {
    bot.sendMessage(chatId, `❌ Error creating alert: ${err.message}`, { parse_mode: 'Markdown' });
  }
});

// ─── /alerts Command ───────────────────────────────────────────────────────────
bot.onText(/\/alerts/, async (msg) => {
  const chatId = msg.chat.id;
  const userId = msg.from.id;
  await ensureUser(msg);

  const alerts = await db.safeFindMany(Alert, { userId, isActive: true });
  const text = formatters.formatAlertsMessage(alerts);

  bot.sendMessage(chatId, text, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [{ text: '🗑 Delete All Alerts', callback_data: 'alerts:clear_all' }],
        [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
      ],
    },
  });
});

// ─── /news Command ─────────────────────────────────────────────────────────────
bot.onText(/\/news/, async (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(chatId, '📰 *Market News*\n\nSelect a category:', {
    parse_mode: 'Markdown',
    reply_markup: keyboards.newsKeyboard(),
  });
});

// ─── Free Text Handler (symbol lookup) ────────────────────────────────────────
bot.on('message', async (msg) => {
  if (!msg.text || msg.text.startsWith('/')) return;

  const chatId = msg.chat.id;
  const userId = msg.from.id;
  const text = msg.text.trim();

  // Check conversation state
  const session = getSession(userId);

  if (session.state === 'awaiting_search') {
    clearSession(userId);
    const results = await marketData.searchSymbol(text);
    const formatted = formatters.formatSearchResults(results, text);
    bot.sendMessage(chatId, formatted, {
      parse_mode: 'Markdown',
      reply_markup: keyboards.searchResultsKeyboard(results),
    });
    return;
  }

  if (session.state === 'awaiting_alert_value') {
    const { symbol, alertType } = session.data;
    const value = parseFloat(text);
    if (isNaN(value)) {
      bot.sendMessage(chatId, '❌ Please enter a valid number.');
      return;
    }
    clearSession(userId);
    try {
      await db.safeCreate(Alert, { userId, symbol, type: alertType, targetValue: value, isActive: true });
      bot.sendMessage(chatId, `✅ Alert set for *${symbol}*!\nType: ${alertType}\nValue: ${value}`, {
        parse_mode: 'Markdown',
      });
    } catch (err) {
      bot.sendMessage(chatId, `❌ Error: ${err.message}`);
    }
    return;
  }

  // Otherwise try to look up as stock symbol
  const potentialSymbol = text.toUpperCase().replace(/\s+/g, '');

  // Only look up if it looks like a symbol (letters, dots, numbers, up to 15 chars)
  if (/^[A-Z0-9.\-^]{1,15}$/.test(potentialSymbol)) {
    await showStockInfo(chatId, potentialSymbol);
  } else {
    // Treat as search query
    sendTyping(chatId);
    const results = await marketData.searchSymbol(text);
    if (results.length > 0) {
      const formatted = formatters.formatSearchResults(results, text);
      bot.sendMessage(chatId, formatted, {
        parse_mode: 'Markdown',
        reply_markup: keyboards.searchResultsKeyboard(results),
      });
    }
  }
});

// ─── Callback Query Handler ────────────────────────────────────────────────────
bot.on('callback_query', async (query) => {
  const chatId = query.message.chat.id;
  const userId = query.from.id;
  const data = query.data;

  // Acknowledge callback
  bot.answerCallbackQuery(query.id).catch(() => {});

  const parts = data.split(':');
  const action = parts[0];

  try {
    // ── Menu Navigation ──────────────────────────────────────────────────────
    if (action === 'menu') {
      const sub = parts[1];

      if (sub === 'main') {
        bot.sendMessage(chatId, '🏠 *Main Menu*\n\nChoose an option:', {
          parse_mode: 'Markdown',
          reply_markup: keyboards.mainMenuKeyboard(),
        });
      } else if (sub === 'analyze') {
        setSession(userId, 'awaiting_search', {});
        bot.sendMessage(chatId, '📈 *Analyze Stock*\n\nType a stock symbol or name:\n\nExamples:\n• `AAPL` \n• `RELIANCE.NS`\n• `TCS.BO`\n• `BTCUSD`', {
          parse_mode: 'Markdown',
        });
      } else if (sub === 'dashboard') {
        sendTyping(chatId);
        const data2 = await marketData.getDashboardData();
        const text = formatters.formatDashboardMessage(data2);
        bot.sendMessage(chatId, text, {
          parse_mode: 'Markdown',
          reply_markup: keyboards.dashboardKeyboard(),
        });
      } else if (sub === 'gainers') {
        sendTyping(chatId);
        const stocks = await marketData.getMarketMovers('day_gainers');
        const text = formatters.formatMovers(stocks, 'gainers');
        bot.sendMessage(chatId, text, { parse_mode: 'Markdown', reply_markup: keyboards.scannerKeyboard() });
      } else if (sub === 'losers') {
        sendTyping(chatId);
        const stocks = await marketData.getMarketMovers('day_losers');
        const text = formatters.formatMovers(stocks, 'losers');
        bot.sendMessage(chatId, text, { parse_mode: 'Markdown', reply_markup: keyboards.scannerKeyboard() });
      } else if (sub === 'scanner') {
        bot.sendMessage(chatId, '🚀 *Market Scanner*\n\nChoose a scan:', {
          parse_mode: 'Markdown',
          reply_markup: keyboards.scannerKeyboard(),
        });
      } else if (sub === 'news') {
        bot.sendMessage(chatId, '📰 *Market News*\n\nSelect a category:', {
          parse_mode: 'Markdown',
          reply_markup: keyboards.newsKeyboard(),
        });
      } else if (sub === 'portfolio') {
        const portfolio = await db.safeFind(Portfolio, { userId });
        const holdings = portfolio?.holdings || [];
        if (!holdings.length) {
          bot.sendMessage(chatId, '💼 *Portfolio is Empty*\n\nAdd: `/buy SYMBOL QTY PRICE`\nExample: `/buy RELIANCE.NS 10 2500`', {
            parse_mode: 'Markdown',
            reply_markup: keyboards.portfolioKeyboard(),
          });
        } else {
          const symbols = holdings.map(h => h.symbol);
          const quotes = await marketData.getQuotes(symbols);
          bot.sendMessage(chatId, formatters.formatPortfolioMessage(holdings, quotes), {
            parse_mode: 'Markdown',
            reply_markup: keyboards.portfolioKeyboard(),
          });
        }
      } else if (sub === 'watchlist') {
        const wl = await db.safeFind(Watchlist, { userId });
        const holdings = wl?.symbols || [];
        const symbols = holdings.map(h => h.symbol);
        const prices = symbols.length ? await marketData.getQuotes(symbols) : {};
        bot.sendMessage(chatId, formatters.formatWatchlistMessage(holdings, prices), {
          parse_mode: 'Markdown',
          reply_markup: keyboards.watchlistKeyboard(),
        });
      } else if (sub === 'alerts') {
        const alerts = await db.safeFindMany(Alert, { userId, isActive: true });
        bot.sendMessage(chatId, formatters.formatAlertsMessage(alerts), {
          parse_mode: 'Markdown',
          reply_markup: {
            inline_keyboard: [
              [{ text: '🗑 Clear All', callback_data: 'alerts:clear_all' }],
              [{ text: '🏠 Main Menu', callback_data: 'menu:main' }],
            ],
          },
        });
      } else if (sub === 'settings') {
        bot.sendMessage(chatId, '⚙️ *Settings*', {
          parse_mode: 'Markdown',
          reply_markup: keyboards.settingsKeyboard(),
        });
      }
    }

    // ── Stock Info ──────────────────────────────────────────────────────────
    else if (action === 'stock') {
      const symbol = parts.slice(1).join(':');
      await showStockInfo(chatId, symbol);
    }

    // ── AI Analysis ─────────────────────────────────────────────────────────
    else if (action === 'analyze') {
      const symbol = parts.slice(1).join(':');
      await showAnalysis(chatId, symbol);
    }

    // ── Chart ────────────────────────────────────────────────────────────────
    else if (action === 'chart') {
      const chartType = parts[1];
      const period = parts[2];
      const symbol = parts.slice(3).join(':');
      await showChart(chatId, chartType, period, symbol);
    }

    // ── Watchlist Actions ────────────────────────────────────────────────────
    else if (action === 'watchlist') {
      const sub = parts[1];
      if (sub === 'add') {
        const symbol = parts.slice(2).join(':');
        const quote = await marketData.getQuote(symbol);
        await db.safeFindOneAndUpdate(
          Watchlist,
          { userId },
          {
            $addToSet: { symbols: { symbol, addedAt: new Date() } },
            $setOnInsert: { name: 'My Watchlist', createdAt: new Date() },
            $set: { updatedAt: new Date() },
          },
          { upsert: true }
        );
        bot.sendMessage(chatId, `✅ *${symbol}* added to watchlist!`, {
          parse_mode: 'Markdown',
          reply_markup: keyboards.stockActionsKeyboard(symbol),
        });
      } else if (sub === 'add_prompt') {
        setSession(userId, 'awaiting_watchlist_add', {});
        bot.sendMessage(chatId, '⭐ Enter stock symbol to add:\nExample: `RELIANCE.NS` or `AAPL`', { parse_mode: 'Markdown' });
      } else if (sub === 'remove_prompt') {
        setSession(userId, 'awaiting_watchlist_remove', {});
        bot.sendMessage(chatId, '🗑 Enter stock symbol to remove:', { parse_mode: 'Markdown' });
      } else if (sub === 'refresh') {
        const wl = await db.safeFind(Watchlist, { userId });
        const holdings = wl?.symbols || [];
        const symbols = holdings.map(h => h.symbol);
        const prices = symbols.length ? await marketData.getQuotes(symbols) : {};
        bot.sendMessage(chatId, formatters.formatWatchlistMessage(holdings, prices), {
          parse_mode: 'Markdown',
          reply_markup: keyboards.watchlistKeyboard(),
        });
      }
    }

    // ── Alert Actions ────────────────────────────────────────────────────────
    else if (action === 'alert') {
      const sub = parts[1];
      if (sub === 'new') {
        const symbol = parts.slice(2).join(':');
        bot.sendMessage(chatId, `🔔 *Set Alert for ${symbol}*\n\nChoose alert type:`, {
          parse_mode: 'Markdown',
          reply_markup: keyboards.alertTypeKeyboard(symbol),
        });
      } else if (sub === 'type') {
        const alertType = parts[2];
        const symbol = parts.slice(3).join(':');
        setSession(userId, 'awaiting_alert_value', { symbol, alertType });
        const prompts = {
          price_above: `📈 Enter target price for *${symbol}* (alert when above):`,
          price_below: `📉 Enter target price for *${symbol}* (alert when below):`,
          percent_change: `📊 Enter % change threshold for *${symbol}*:`,
          volume_above: `🔊 Enter volume threshold for *${symbol}*:`,
        };
        bot.sendMessage(chatId, prompts[alertType] || 'Enter value:', { parse_mode: 'Markdown' });
      } else if (sub === 'preset') {
        const alertType = parts[2];
        const value = parseFloat(parts[3]);
        const symbol = parts.slice(4).join(':');
        await db.safeCreate(Alert, { userId, symbol, type: alertType, targetValue: value, isActive: true });
        bot.sendMessage(chatId, `✅ *${alertType.replace('_', ' ')} ${value}* alert set for *${symbol}*!`, {
          parse_mode: 'Markdown',
          reply_markup: keyboards.backToStockKeyboard(symbol),
        });
      }
    }

    // ── Alerts Management ────────────────────────────────────────────────────
    else if (action === 'alerts') {
      if (parts[1] === 'clear_all') {
        await db.safeUpdateMany(Alert, { userId }, { $set: { isActive: false } });
        bot.sendMessage(chatId, '✅ All alerts cleared.', { reply_markup: keyboards.mainMenuKeyboard() });
      }
    }

    // ── Scanner Actions ──────────────────────────────────────────────────────
    else if (action === 'scanner') {
      const scanType = parts[1];
      sendTyping(chatId);
      const typeMap = {
        gainers: 'day_gainers',
        losers: 'day_losers',
        actives: 'most_actives',
        momentum: 'most_actives',
        breakouts: 'day_gainers',
        dividend: 'undervalued_large_caps',
      };
      const stocks = await marketData.getMarketMovers(typeMap[scanType] || 'day_gainers');
      const text = formatters.formatMovers(stocks, scanType);
      bot.sendMessage(chatId, text, { parse_mode: 'Markdown', reply_markup: keyboards.scannerKeyboard() });
    }

    // ── News ─────────────────────────────────────────────────────────────────
    else if (action === 'news') {
      const category = parts[1];
      sendTyping(chatId);

      if (category === 'symbol') {
        const symbol = parts.slice(2).join(':');
        const articles = await newsService.fetchStockNews(symbol);
        const text = formatters.formatNewsMessage(articles, 'symbol');
        bot.sendMessage(chatId, text.replace('undefined', symbol), {
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: keyboards.backToStockKeyboard(symbol),
        });
      } else {
        const articles = await newsService.fetchNews(category);
        const text = formatters.formatNewsMessage(articles, category);
        bot.sendMessage(chatId, text, {
          parse_mode: 'Markdown',
          disable_web_page_preview: true,
          reply_markup: keyboards.newsKeyboard(),
        });
      }
    }

    // ── Dashboard ─────────────────────────────────────────────────────────────
    else if (action === 'dashboard') {
      const sub = parts[1];
      if (sub === 'refresh') {
        await cache.del('dashboard');
        sendTyping(chatId);
        const data2 = await marketData.getDashboardData();
        bot.sendMessage(chatId, formatters.formatDashboardMessage(data2), {
          parse_mode: 'Markdown',
          reply_markup: keyboards.dashboardKeyboard(),
        });
      } else if (sub === 'ai_summary') {
        sendTyping(chatId);
        const data2 = await marketData.getDashboardData();
        const summary = await aiAnalysis.generateMarketSummary(data2);
        bot.sendMessage(chatId, `🤖 *AI Market Summary*\n\n${summary}`, {
          parse_mode: 'Markdown',
          reply_markup: keyboards.dashboardKeyboard(),
        });
      }
    }

    // ── Portfolio Actions ─────────────────────────────────────────────────────
    else if (action === 'portfolio') {
      const sub = parts[1];
      if (sub === 'add') {
        bot.sendMessage(chatId, '📦 *Add to Portfolio*\n\nUse command:\n`/buy SYMBOL QUANTITY PRICE`\n\nExample:\n`/buy RELIANCE.NS 10 2500`', {
          parse_mode: 'Markdown',
        });
      } else if (sub === 'view' || sub === 'pnl') {
        const portfolio = await Portfolio.findOne({ userId });
        const holdings = portfolio?.holdings || [];
        const symbols = holdings.map(h => h.symbol);
        const quotes = symbols.length ? await marketData.getQuotes(symbols) : {};
        bot.sendMessage(chatId, formatters.formatPortfolioMessage(holdings, quotes), {
          parse_mode: 'Markdown',
          reply_markup: keyboards.portfolioKeyboard(),
        });
      }
    }

    // ── Settings ──────────────────────────────────────────────────────────────
    else if (action === 'settings') {
      bot.sendMessage(chatId, '⚙️ Settings updated!', { reply_markup: keyboards.mainMenuKeyboard() });
    }
  } catch (err) {
    console.error('Callback error:', err.message);
    bot.sendMessage(chatId, `❌ Something went wrong: ${err.message}\n\nPlease try again.`).catch(() => {});
  }
});

// ─── Error Handling ────────────────────────────────────────────────────────────
bot.on('polling_error', (err) => {
  console.error('Polling error:', err.message);
});

bot.on('error', (err) => {
  console.error('Bot error:', err.message);
});

// ─── Express Health Server ─────────────────────────────────────────────────────
const app = express();
app.get('/', (req, res) => res.json({ status: 'ok', bot: 'Stock Market Bot', time: new Date() }));
app.get('/health', (req, res) => res.json({ status: 'healthy' }));
app.listen(config.port, () => console.log(`✅ Health server on port ${config.port}`));

// ─── Startup Log ──────────────────────────────────────────────────────────────
console.log(`
╔═══════════════════════════════════════╗
║     🚀 STOCK MARKET BOT STARTED       ║
╠═══════════════════════════════════════╣
║  Features:                            ║
║  ✅ Global Stock Search               ║
║  ✅ AI Analysis (Gemini)              ║
║  ✅ Interactive Charts                ║
║  ✅ Market Dashboard                  ║
║  ✅ Market Scanner                    ║
║  ✅ Watchlist                         ║
║  ✅ Portfolio Tracker                 ║
║  ✅ Price Alerts                      ║
║  ✅ Market News                       ║
╚═══════════════════════════════════════╝
`);
