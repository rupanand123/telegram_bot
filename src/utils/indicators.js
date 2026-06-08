/**
 * Technical Indicators Calculator
 * Uses raw OHLCV arrays for RSI, MACD, Bollinger Bands, Moving Averages
 */

/**
 * Simple Moving Average
 */
function SMA(closes, period) {
  const result = [];
  for (let i = period - 1; i < closes.length; i++) {
    const slice = closes.slice(i - period + 1, i + 1);
    const avg = slice.reduce((a, b) => a + b, 0) / period;
    result.push(avg);
  }
  return result;
}

/**
 * Exponential Moving Average
 */
function EMA(closes, period) {
  if (closes.length < period) return [];
  const k = 2 / (period + 1);
  let ema = closes.slice(0, period).reduce((a, b) => a + b, 0) / period;
  const result = [ema];
  for (let i = period; i < closes.length; i++) {
    ema = closes[i] * k + ema * (1 - k);
    result.push(ema);
  }
  return result;
}

/**
 * RSI (Relative Strength Index)
 */
function RSI(closes, period = 14) {
  if (closes.length < period + 1) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return parseFloat((100 - 100 / (1 + rs)).toFixed(2));
}

/**
 * MACD (Moving Average Convergence Divergence)
 * Returns: { macd (last value), signal (last value), histogram (last value), macdLine[], signalLine[], histogramLine[] }
 */
function MACD(closes, fast = 12, slow = 26, signalPeriod = 9) {
  if (closes.length < slow + signalPeriod) return null;
  const emaFast = EMA(closes, fast);
  const emaSlow = EMA(closes, slow);

  // Align arrays — emaSlow has (n - slow + 1) elements, emaFast has (n - fast + 1) elements
  const offset = slow - fast;
  const macdLine = emaFast.slice(offset).map((v, i) => v - emaSlow[i]);
  const signalLine = EMA(macdLine, signalPeriod);
  const sigOffset = macdLine.length - signalLine.length;
  const histogramLine = signalLine.map((v, i) => macdLine[i + sigOffset] - v);

  return {
    macd: macdLine[macdLine.length - 1],
    signal: signalLine[signalLine.length - 1],
    histogram: histogramLine[histogramLine.length - 1],
    macdLine,
    signalLine,
    histogramLine,
  };
}

/**
 * Bollinger Bands
 */
function BollingerBands(closes, period = 20, stdDev = 2) {
  if (closes.length < period) return null;
  const sma = SMA(closes, period);
  const lastSMA = sma[sma.length - 1];
  const slice = closes.slice(closes.length - period);
  const mean = slice.reduce((a, b) => a + b, 0) / period;
  const variance = slice.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / period;
  const sd = Math.sqrt(variance);

  return {
    upper: parseFloat((lastSMA + stdDev * sd).toFixed(2)),
    middle: parseFloat(lastSMA.toFixed(2)),
    lower: parseFloat((lastSMA - stdDev * sd).toFixed(2)),
    bandwidth: parseFloat(((stdDev * 2 * sd) / lastSMA * 100).toFixed(2)),
  };
}

/**
 * Support and Resistance levels (pivot-based)
 */
function SupportResistance(highs, lows, closes) {
  if (closes.length < 10) return { support: [], resistance: [], pivot: 0 };

  const high = Math.max(...highs.slice(-20));
  const low = Math.min(...lows.slice(-20));
  const close = closes[closes.length - 1];
  const pivot = (high + low + close) / 3;

  const r1 = 2 * pivot - low;
  const r2 = pivot + (high - low);
  const r3 = high + 2 * (pivot - low);
  const s1 = 2 * pivot - high;
  const s2 = pivot - (high - low);
  const s3 = low - 2 * (high - pivot);

  return {
    resistance: [r1, r2, r3].map(v => parseFloat(v.toFixed(2))),
    support: [s1, s2, s3].map(v => parseFloat(v.toFixed(2))),
    pivot: parseFloat(pivot.toFixed(2)),
  };
}

/**
 * Calculate momentum score (0-100)
 */
function MomentumScore(closes) {
  if (closes.length < 20) return 50;
  const rsi = RSI(closes, 14) || 50;
  const macdData = MACD(closes);
  const macdScore = macdData ? (macdData.histogram > 0 ? 60 : 40) : 50;
  const priceChange5d =
    closes.length >= 5
      ? ((closes[closes.length - 1] - closes[closes.length - 5]) / closes[closes.length - 5]) * 100
      : 0;
  const priceScore = Math.min(100, Math.max(0, 50 + priceChange5d * 5));

  return Math.round(rsi * 0.4 + macdScore * 0.3 + priceScore * 0.3);
}

/**
 * Full indicator set from OHLCV data array
 */
function calculateAll(ohlcv) {
  const closes = ohlcv.map(c => c.close).filter(v => v != null && !isNaN(v));
  const highs = ohlcv.map(c => c.high).filter(v => v != null && !isNaN(v));
  const lows = ohlcv.map(c => c.low).filter(v => v != null && !isNaN(v));

  if (closes.length < 30) {
    return {
      insufficient: true,
      rsi: null, macd: null, bb: null,
      sr: { support: [], resistance: [], pivot: 0 },
      momentum: 50,
      sma: { sma20: null, sma50: null, sma200: null },
      ema9: null,
    };
  }

  const sma20 = SMA(closes, 20);
  const sma50 = SMA(closes, Math.min(50, closes.length));
  const sma200 = SMA(closes, Math.min(200, closes.length));
  const ema9 = EMA(closes, 9);

  return {
    rsi: RSI(closes, 14),
    macd: MACD(closes),
    bb: BollingerBands(closes, 20, 2),
    sr: SupportResistance(highs, lows, closes),
    momentum: MomentumScore(closes),
    sma: {
      sma20: sma20.length ? parseFloat(sma20[sma20.length - 1].toFixed(2)) : null,
      sma50: sma50.length ? parseFloat(sma50[sma50.length - 1].toFixed(2)) : null,
      sma200: sma200.length ? parseFloat(sma200[sma200.length - 1].toFixed(2)) : null,
    },
    ema9: ema9.length ? parseFloat(ema9[ema9.length - 1].toFixed(2)) : null,
    currentPrice: closes[closes.length - 1],
    closes,
    highs,
    lows,
  };
}

module.exports = { SMA, EMA, RSI, MACD, BollingerBands, SupportResistance, MomentumScore, calculateAll };
