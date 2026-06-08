const { GoogleGenAI } = require('@google/genai');
const config = require('../config/config');

const genai = new GoogleGenAI({ apiKey: config.gemini.apiKey });

/**
 * Generate AI stock analysis using Gemini
 */
async function analyzeStock(stockData, indicators, quote) {
  const { rsi, macd, bb, sr, momentum, sma } = indicators;

  const prompt = `You are a professional stock market analyst and financial advisor. Analyze the following stock data and provide a comprehensive analysis.

**Stock: ${quote.symbol} - ${quote.longName || quote.shortName || quote.symbol}**

## Current Market Data:
- Current Price: ${quote.currency === 'INR' ? '₹' : '$'}${(quote.regularMarketPrice || 0).toFixed(2)}
- Day Change: ${(quote.regularMarketChange || 0).toFixed(2)} (${(quote.regularMarketChangePercent || 0).toFixed(2)}%)
- Day High: ${(quote.regularMarketDayHigh || 0).toFixed(2)}
- Day Low: ${(quote.regularMarketDayLow || 0).toFixed(2)}
- Volume: ${(quote.regularMarketVolume || 0).toLocaleString()}
- Avg Volume: ${(quote.averageDailyVolume3Month || 0).toLocaleString()}
- Market Cap: ${formatMarketCap(quote.marketCap)}
- 52W High: ${(quote.fiftyTwoWeekHigh || 0).toFixed(2)}
- 52W Low: ${(quote.fiftyTwoWeekLow || 0).toFixed(2)}
- P/E Ratio: ${quote.trailingPE ? quote.trailingPE.toFixed(2) : 'N/A'}

## Technical Indicators:
- RSI (14): ${rsi || 'N/A'}
- MACD: ${macd ? `${macd.macd?.toFixed(3)} | Signal: ${macd.signal?.toFixed(3)} | Hist: ${Array.isArray(macd.histogram) ? macd.histogram[macd.histogram.length - 1]?.toFixed(3) : macd.histogram?.toFixed(3) || 'N/A'}` : 'N/A'}
- Bollinger Bands: Upper: ${bb?.upper || 'N/A'} | Middle: ${bb?.middle || 'N/A'} | Lower: ${bb?.lower || 'N/A'}
- SMA 20: ${sma?.sma20 || 'N/A'}
- SMA 50: ${sma?.sma50 || 'N/A'}
- SMA 200: ${sma?.sma200 || 'N/A'}
- Momentum Score: ${momentum}/100

## Support & Resistance:
- Resistance Levels: ${sr?.resistance?.join(' | ') || 'N/A'}
- Support Levels: ${sr?.support?.join(' | ') || 'N/A'}
- Pivot: ${sr?.pivot || 'N/A'}

Provide analysis in this EXACT format (use emojis as shown):

**📊 TECHNICAL VERDICT**
[One of: 🟢 STRONG BUY | 🟡 BUY | 🟠 HOLD | 🟡 SELL | 🔴 STRONG SELL]

**🎯 PRICE TARGETS**
🟢 Target 1: [price]
🟢 Target 2: [price]
🛡 Stop Loss: [price]

**📈 TREND ANALYSIS**
[2-3 sentences about the current trend - beginner friendly]

**🔍 KEY SIGNALS**
• RSI Analysis: [what the RSI means for beginners]
• MACD Analysis: [what the MACD signal means]
• Moving Averages: [golden cross/death cross/trend info]
• Volume Analysis: [is volume confirming the move?]
• Bollinger Bands: [squeeze or expansion?]

**⚡ MOMENTUM**
Score: ${momentum}/100 - [Weak/Moderate/Strong/Very Strong]
[2 sentences about momentum]

**⚠️ RISK FACTORS**
• [Risk 1]
• [Risk 2]
• [Risk 3]

**💡 BEGINNER TIP**
[One actionable, simple tip for beginners about this stock]

Keep analysis professional yet easy to understand for beginners. Be specific with price levels.`;

  try {
    const response = await genai.models.generateContent({
      model: config.gemini.model,
      contents: prompt,
    });
    return response.text;
  } catch (err) {
    console.error('Gemini AI error:', err.message);
    return generateFallbackAnalysis(quote, indicators);
  }
}

/**
 * Generate market summary using AI
 */
async function generateMarketSummary(dashboardData) {
  const summaryLines = Object.entries(dashboardData)
    .filter(([, v]) => v)
    .map(([name, v]) => `${name}: ${v.price?.toFixed(2)} (${v.changePercent?.toFixed(2)}%)`)
    .join('\n');

  const prompt = `You are a professional market analyst. Based on today's market data, provide a brief market summary:

${summaryLines}

Write a 3-4 sentence market summary covering:
1. Overall market sentiment (bullish/bearish/mixed)
2. Key movers and why
3. What investors should watch

Keep it concise and professional. Start with the date.`;

  try {
    const response = await genai.models.generateContent({
      model: config.gemini.model,
      contents: prompt,
    });
    return response.text;
  } catch (err) {
    return '📊 Market summary temporarily unavailable. Please check individual symbols.';
  }
}

/**
 * Fallback analysis when AI is unavailable
 */
function generateFallbackAnalysis(quote, indicators) {
  const { rsi, macd, momentum } = indicators;
  let signal = '🟠 HOLD';
  if (rsi < 30) signal = '🟢 STRONG BUY (Oversold)';
  else if (rsi < 40) signal = '🟡 BUY';
  else if (rsi > 70) signal = '🔴 STRONG SELL (Overbought)';
  else if (rsi > 60) signal = '🟡 SELL';

  return `**📊 TECHNICAL VERDICT**
${signal}

**RSI**: ${rsi || 'N/A'} — ${rsi < 30 ? 'Oversold (potential buy zone)' : rsi > 70 ? 'Overbought (potential sell zone)' : 'Neutral range'}
**MACD**: ${macd ? (macd.histogram > 0 ? '📈 Bullish momentum' : '📉 Bearish momentum') : 'N/A'}
**Momentum Score**: ${momentum}/100

_AI analysis temporarily unavailable. Using technical indicators._`;
}


function formatMarketCap(cap) {
  if (!cap) return 'N/A';
  if (cap >= 1e12) return `${(cap / 1e12).toFixed(2)}T`;
  if (cap >= 1e9) return `${(cap / 1e9).toFixed(2)}B`;
  if (cap >= 1e6) return `${(cap / 1e6).toFixed(2)}M`;
  return cap.toString();
}

module.exports = { analyzeStock, generateMarketSummary };
