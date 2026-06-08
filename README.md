# 📈 Telegram Stock Market Assistant Bot

A professional, AI-powered Telegram bot for real-time stock market analysis, portfolio tracking, and intelligent alerts.

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- MongoDB (optional - runs without it)
- Redis (optional - falls back to in-memory cache)

### Installation

```bash
# 1. Install dependencies
npm install

# 2. Start the bot
npm start
```

That's it! The bot uses your API keys from `.env`.

---

## 📋 Commands

| Command | Description |
|---------|-------------|
| `/start` | Launch bot & main menu |
| `/search RELIANCE` | Search any stock globally |
| `/analyze AAPL` | Full AI analysis + chart |
| `/quote TCS.NS` | Quick price quote |
| `/chart MSFT` | Generate price chart |
| `/dashboard` | Live market dashboard |
| `/gainers` | Top gainers today |
| `/losers` | Top losers today |
| `/watchlist` | View your watchlist |
| `/add SYMBOL` | Add to watchlist |
| `/remove SYMBOL` | Remove from watchlist |
| `/portfolio` | View portfolio |
| `/buy SYMBOL QTY PRICE` | Add holding |
| `/alert SYMBOL > 3000` | Set price alert |
| `/alerts` | View active alerts |
| `/news` | Market news |
| `/help` | Show all commands |

---

## 📊 Supported Markets

| Market | Symbol Format | Examples |
|--------|--------------|---------|
| NSE India | `SYMBOL.NS` | `RELIANCE.NS`, `TCS.NS` |
| BSE India | `SYMBOL.BO` | `RELIANCE.BO`, `INFY.BO` |
| NYSE/NASDAQ | `SYMBOL` | `AAPL`, `TSLA`, `MSFT` |
| Crypto | `SYMBOL-USD` | `BTC-USD`, `ETH-USD` |
| Forex | `XXXYYY=X` | `USDINR=X`, `EURUSD=X` |
| Indices | `^SYMBOL` | `^NSEI`, `^GSPC` |
| ETFs | `SYMBOL` | `SPY`, `QQQ`, `NIFTYBEES.NS` |
| Commodities | `SYMBOL=F` | `GC=F` (Gold), `CL=F` (Oil) |

---

## 🤖 AI Features (Google Gemini)

- **Smart Analysis**: Buy/Hold/Sell recommendations
- **Support & Resistance**: Auto-calculated price levels
- **Technical Signals**: RSI, MACD, Moving Averages
- **Beginner-Friendly**: Simple explanations for every indicator
- **Market Summary**: AI-generated market overview

---

## 📈 Charts

- **Line Chart**: Price history
- **Candlestick**: OHLC candles
- **RSI Chart**: Relative Strength Index
- **MACD Chart**: Momentum indicator
- **Volume Chart**: Trading volume

Timeframes: 1D, 5D, 1M, 3M, 6M, 1Y, 5Y, MAX

---

## 🔔 Alert Types

- `Price Above`: Alert when price crosses above target
- `Price Below`: Alert when price falls below target
- `% Change`: Alert on daily percentage move
- `Volume Spike`: Alert on high volume
- `RSI Oversold`: Alert when RSI < 30
- `RSI Overbought`: Alert when RSI > 70

---

## 🏗️ Architecture

```
src/
├── bot.js              # Main bot + all handlers
├── config/config.js    # Configuration
├── services/
│   ├── marketData.js   # Yahoo Finance data
│   ├── aiAnalysis.js   # Gemini AI
│   ├── chartService.js # Chart generation (Canvas)
│   ├── newsService.js  # News aggregation
│   ├── alertsService.js# Cron-based alert monitor
│   └── cacheService.js # Redis/in-memory cache
├── models/             # MongoDB schemas
├── keyboards/          # Telegram inline keyboards
└── utils/
    ├── indicators.js   # RSI, MACD, BB calculations
    └── formatters.js   # Message formatters
```

---

## ⚙️ Configuration (.env)

```env
TELEGRAM_BOT_TOKEN=your_token
GEMINI_API_KEY=your_gemini_key
MONGODB_URI=mongodb://localhost:27017/stockbot
NEWS_API_KEY=your_newsapi_key  # optional
```

---

## 📦 Dependencies

- `node-telegram-bot-api` — Telegram Bot API
- `yahoo-finance2` — Real-time market data (ALL global stocks)
- `@google/genai` — Google Gemini AI
- `canvas` — Chart image generation
- `mongoose` — MongoDB ODM
- `ioredis` — Redis caching
- `node-cron` — Alert scheduler

---

## 🔒 Notes

- Yahoo Finance API is free (no key needed)
- MongoDB & Redis are optional (bot works without them)
- Add a NewsAPI key at newsapi.org for news features
- Indian stocks use `.NS` (NSE) or `.BO` (BSE) suffix
