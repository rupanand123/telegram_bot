/**
 * Chart Service — Pure SVG generation → PNG via Sharp
 * No native canvas compilation required on Windows
 */

let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = null;
}

const path = require('path');
const fs = require('fs');

const TEMP_DIR = path.join(__dirname, '../../temp');
if (!fs.existsSync(TEMP_DIR)) fs.mkdirSync(TEMP_DIR, { recursive: true });

const W = 800;
const H = 420;
const PAD = { left: 75, right: 25, top: 60, bottom: 50 };
const CW = W - PAD.left - PAD.right;
const CH = H - PAD.top - PAD.bottom;

// Color palette
const COLORS = {
  bg: '#0a0e1a',
  bg2: '#0d1526',
  grid: 'rgba(255,255,255,0.07)',
  text: 'rgba(180,200,255,0.7)',
  green: '#00dc82',
  red: '#ff5050',
  orange: '#f5a623',
  blue: '#00aaff',
  white: '#ffffff',
  watermark: 'rgba(255,255,255,0.12)',
};

/**
 * Convert SVG string to PNG buffer
 */
async function svgToPng(svgString) {
  if (sharp) {
    try {
      return await sharp(Buffer.from(svgString)).png().toBuffer();
    } catch {}
  }
  // Fallback: return SVG as buffer with PNG mime hint
  return Buffer.from(svgString);
}

/**
 * Build common SVG wrapper
 */
function svgWrap(inner, w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${COLORS.bg}"/>
      <stop offset="100%" stop-color="${COLORS.bg2}"/>
    </linearGradient>
    <linearGradient id="greenFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${COLORS.green}" stop-opacity="0.3"/>
      <stop offset="100%" stop-color="${COLORS.green}" stop-opacity="0.02"/>
    </linearGradient>
    <linearGradient id="redFill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${COLORS.red}" stop-opacity="0.3"/>
      <stop offset="100%" stop-color="${COLORS.red}" stop-opacity="0.02"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)" rx="8"/>
  ${inner}
  <text x="${w / 2}" y="${h - 4}" text-anchor="middle" fill="${COLORS.watermark}" font-size="11" font-family="monospace">📈 Stock Market Bot</text>
</svg>`;
}

/**
 * Generate grid lines + price labels
 */
function buildGrid(minPrice, maxPrice, gridCount = 5) {
  let lines = '';
  for (let i = 0; i <= gridCount; i++) {
    const y = PAD.top + (CH / gridCount) * i;
    const price = maxPrice - ((maxPrice - minPrice) / gridCount) * i;
    lines += `<line x1="${PAD.left}" y1="${y}" x2="${W - PAD.right}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
    lines += `<text x="${PAD.left - 8}" y="${y + 4}" text-anchor="end" fill="${COLORS.text}" font-size="11" font-family="monospace">${price.toFixed(price >= 100 ? 0 : 2)}</text>`;
  }
  return lines;
}

/**
 * Price to Y coordinate
 */
function toY(price, minPrice, maxPrice) {
  return PAD.top + ((maxPrice - price) / (maxPrice - minPrice)) * CH;
}

/**
 * Index to X coordinate
 */
function toX(i, total) {
  return PAD.left + (i / Math.max(total - 1, 1)) * CW;
}

/**
 * Generate Line/Area Price Chart
 */
async function generatePriceChart(symbol, ohlcv, period = '1y') {
  const closes = ohlcv.map(d => d.close).filter(v => v != null);
  const dates = ohlcv.filter(d => d.close != null).map(d => d.date || new Date());

  if (closes.length < 2) return svgToPng(noDataSVG(symbol));

  const minPrice = Math.min(...closes) * 0.997;
  const maxPrice = Math.max(...closes) * 1.003;
  const isPositive = closes[closes.length - 1] >= closes[0];
  const lineColor = isPositive ? COLORS.green : COLORS.red;
  const fillId = isPositive ? 'greenFill' : 'redFill';
  const changePct = ((closes[closes.length - 1] - closes[0]) / closes[0] * 100).toFixed(2);

  // Path points
  const pts = closes.map((c, i) => `${toX(i, closes.length).toFixed(1)},${toY(c, minPrice, maxPrice).toFixed(1)}`);
  const linePath = `M ${pts.join(' L ')}`;
  const lastX = toX(closes.length - 1, closes.length);
  const areaPath = `M ${PAD.left},${PAD.top + CH} L ${linePath.slice(2)} L ${lastX},${PAD.top + CH} Z`;

  // X-axis date labels
  let xLabels = '';
  const labelStep = Math.max(1, Math.floor(closes.length / 5));
  for (let i = 0; i < closes.length; i += labelStep) {
    const x = toX(i, closes.length);
    const d = new Date(dates[i]);
    const label = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    xLabels += `<text x="${x.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="${COLORS.text}" font-size="10" font-family="monospace">${label}</text>`;
  }

  // Current price dot
  const lastY = toY(closes[closes.length - 1], minPrice, maxPrice);
  const dot = `<circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="5" fill="${lineColor}"/>
  <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="8" fill="${lineColor}" fill-opacity="0.3"/>`;

  const inner = `
  ${buildGrid(minPrice, maxPrice)}
  ${xLabels}
  <path d="${areaPath}" fill="url(#${fillId})"/>
  <path d="${linePath}" fill="none" stroke="${lineColor}" stroke-width="2" stroke-linejoin="round"/>
  ${dot}
  <text x="${PAD.left}" y="38" fill="${COLORS.white}" font-size="18" font-weight="bold" font-family="sans-serif">${symbol}</text>
  <text x="${PAD.left + symbol.length * 11 + 10}" y="38" fill="${COLORS.text}" font-size="13" font-family="monospace">• ${period.toUpperCase()}</text>
  <text x="${W - PAD.right}" y="38" text-anchor="end" fill="${lineColor}" font-size="15" font-weight="bold" font-family="monospace">${isPositive ? '▲' : '▼'} ${Math.abs(changePct)}%</text>
  <text x="${W - PAD.right}" y="55" text-anchor="end" fill="${COLORS.text}" font-size="12" font-family="monospace">${closes[closes.length - 1].toFixed(2)}</text>`;

  return svgToPng(svgWrap(inner));
}

/**
 * Generate Candlestick Chart
 */
async function generateCandlestickChart(symbol, ohlcv, period = '3mo') {
  const data = ohlcv.slice(-60).filter(d => d.open && d.high && d.low && d.close);
  if (data.length < 5) return svgToPng(noDataSVG(symbol));

  const allPrices = data.flatMap(d => [d.high, d.low]);
  const minPrice = Math.min(...allPrices) * 0.998;
  const maxPrice = Math.max(...allPrices) * 1.002;

  const candleW = Math.max(3, Math.floor(CW / data.length) - 1);

  let candles = '';
  data.forEach((d, i) => {
    const x = PAD.left + (i + 0.5) * (CW / data.length);
    const isGreen = d.close >= d.open;
    const color = isGreen ? COLORS.green : COLORS.red;
    const bodyTop = toY(Math.max(d.open, d.close), minPrice, maxPrice);
    const bodyBot = toY(Math.min(d.open, d.close), minPrice, maxPrice);
    const bodyH = Math.max(1, bodyBot - bodyTop);
    const wickTop = toY(d.high, minPrice, maxPrice);
    const wickBot = toY(d.low, minPrice, maxPrice);

    candles += `<line x1="${x.toFixed(1)}" y1="${wickTop.toFixed(1)}" x2="${x.toFixed(1)}" y2="${wickBot.toFixed(1)}" stroke="${color}" stroke-width="1"/>`;
    candles += `<rect x="${(x - candleW / 2).toFixed(1)}" y="${bodyTop.toFixed(1)}" width="${candleW}" height="${bodyH.toFixed(1)}" fill="${color}" rx="1"/>`;
  });

  const inner = `
  ${buildGrid(minPrice, maxPrice)}
  ${candles}
  <text x="${PAD.left}" y="38" fill="${COLORS.white}" font-size="18" font-weight="bold" font-family="sans-serif">${symbol} Candlestick</text>
  <text x="${W - PAD.right}" y="38" text-anchor="end" fill="${COLORS.text}" font-size="13" font-family="monospace">${period.toUpperCase()}</text>
  <text x="${W - PAD.right}" y="55" text-anchor="end" fill="${data[data.length - 1].close >= data[0].open ? COLORS.green : COLORS.red}" font-size="12" font-family="monospace">Close: ${data[data.length - 1].close?.toFixed(2)}</text>`;

  return svgToPng(svgWrap(inner));
}

/**
 * Generate RSI Chart
 */
async function generateRSIChart(symbol, closes) {
  const { RSI: calcRSI } = require('../utils/indicators');
  const rsiValues = [];
  for (let i = 15; i <= closes.length; i++) {
    const v = calcRSI(closes.slice(0, i), 14);
    if (v != null) rsiValues.push(v);
  }

  if (rsiValues.length < 5) return svgToPng(noDataSVG(symbol));

  const minV = 0, maxV = 100;

  const toRY = v => PAD.top + ((maxV - v) / (maxV - minV)) * CH;
  const pts = rsiValues.map((v, i) => `${toX(i, rsiValues.length).toFixed(1)},${toRY(v).toFixed(1)}`);
  const linePath = `M ${pts.join(' L ')}`;

  // Overbought/oversold zones
  const y30 = toRY(30), y70 = toRY(70), y50 = toRY(50);
  const lastRSI = rsiValues[rsiValues.length - 1];
  const rsiColor = lastRSI > 70 ? COLORS.red : lastRSI < 30 ? COLORS.green : COLORS.orange;

  const inner = `
  <rect x="${PAD.left}" y="${toRY(70).toFixed(1)}" width="${CW}" height="${(toRY(100) - toRY(70)).toFixed(1)}" fill="${COLORS.red}" fill-opacity="0.07"/>
  <rect x="${PAD.left}" y="${toRY(30).toFixed(1)}" width="${CW}" height="${(toRY(70) - toRY(30)).toFixed(1)}" fill="${COLORS.green}" fill-opacity="0.05"/>
  <line x1="${PAD.left}" y1="${y70.toFixed(1)}" x2="${W - PAD.right}" y2="${y70.toFixed(1)}" stroke="${COLORS.red}" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="5,4"/>
  <line x1="${PAD.left}" y1="${y50.toFixed(1)}" x2="${W - PAD.right}" y2="${y50.toFixed(1)}" stroke="rgba(255,255,255,0.15)" stroke-width="1" stroke-dasharray="5,4"/>
  <line x1="${PAD.left}" y1="${y30.toFixed(1)}" x2="${W - PAD.right}" y2="${y30.toFixed(1)}" stroke="${COLORS.green}" stroke-opacity="0.5" stroke-width="1" stroke-dasharray="5,4"/>
  <text x="${PAD.left - 8}" y="${y70 + 4}" text-anchor="end" fill="${COLORS.red}" font-size="10" font-family="monospace">70</text>
  <text x="${PAD.left - 8}" y="${y50 + 4}" text-anchor="end" fill="${COLORS.text}" font-size="10" font-family="monospace">50</text>
  <text x="${PAD.left - 8}" y="${y30 + 4}" text-anchor="end" fill="${COLORS.green}" font-size="10" font-family="monospace">30</text>
  <path d="${linePath}" fill="none" stroke="${COLORS.orange}" stroke-width="2" stroke-linejoin="round"/>
  <text x="${PAD.left}" y="38" fill="${COLORS.white}" font-size="16" font-weight="bold" font-family="sans-serif">${symbol} — RSI (14)</text>
  <text x="${W - PAD.right}" y="38" text-anchor="end" fill="${rsiColor}" font-size="15" font-weight="bold" font-family="monospace">RSI: ${lastRSI.toFixed(1)}</text>
  <text x="${W - PAD.right}" y="55" text-anchor="end" fill="${COLORS.text}" font-size="11" font-family="monospace">${lastRSI > 70 ? 'Overbought ⚠️' : lastRSI < 30 ? 'Oversold 🟢' : 'Neutral'}</text>`;

  return svgToPng(svgWrap(inner));
}

/**
 * Generate MACD Chart
 */
async function generateMACDChart(symbol, closes) {
  const { MACD: calcMACD } = require('../utils/indicators');
  const macdData = calcMACD(closes);
  if (!macdData) return svgToPng(noDataSVG(symbol));

  const { macdLine, signalLine, histogramLine } = macdData;
  const allValues = [...macdLine, ...signalLine, ...(histogramLine || [])].filter(v => v != null && !isNaN(v));
  if (!allValues.length) return svgToPng(noDataSVG(symbol));

  const minV = Math.min(...allValues) * 1.1;
  const maxV = Math.max(...allValues) * 1.1;
  const range = maxV - minV;

  const toMY = v => PAD.top + ((maxV - v) / range) * CH;
  const zeroY = toMY(0);

  // Histogram bars
  let bars = '';
  const histOffset = macdLine.length - (histogramLine?.length || 0);
  (histogramLine || []).forEach((v, i) => {
    const idx = i + histOffset;
    const x = PAD.left + (idx / Math.max(macdLine.length - 1, 1)) * CW;
    const barW = Math.max(2, CW / macdLine.length - 1);
    const y = toMY(Math.max(0, v));
    const bh = Math.abs(toMY(v) - zeroY);
    const color = v > 0 ? COLORS.green : COLORS.red;
    bars += `<rect x="${(x - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, bh).toFixed(1)}" fill="${color}" fill-opacity="0.5"/>`;
  });

  // MACD line
  const macdPts = macdLine.map((v, i) => `${toX(i, macdLine.length).toFixed(1)},${toMY(v).toFixed(1)}`);
  const macdPath = `M ${macdPts.join(' L ')}`;

  // Signal line
  const sigOffset2 = macdLine.length - signalLine.length;
  const sigPts = signalLine.map((v, i) => `${toX(i + sigOffset2, macdLine.length).toFixed(1)},${toMY(v).toFixed(1)}`);
  const sigPath = `M ${sigPts.join(' L ')}`;

  const inner = `
  <line x1="${PAD.left}" y1="${zeroY.toFixed(1)}" x2="${W - PAD.right}" y2="${zeroY.toFixed(1)}" stroke="rgba(255,255,255,0.2)" stroke-width="1" stroke-dasharray="4,4"/>
  ${bars}
  <path d="${macdPath}" fill="none" stroke="${COLORS.blue}" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="${sigPath}" fill="none" stroke="${COLORS.orange}" stroke-width="1.5" stroke-linejoin="round"/>
  <text x="${PAD.left}" y="38" fill="${COLORS.white}" font-size="16" font-weight="bold" font-family="sans-serif">${symbol} — MACD (12,26,9)</text>
  <rect x="${W - 160}" y="18" width="12" height="12" fill="${COLORS.blue}" rx="2"/>
  <text x="${W - 142}" y="29" fill="${COLORS.blue}" font-size="11" font-family="monospace">MACD</text>
  <rect x="${W - 80}" y="18" width="12" height="12" fill="${COLORS.orange}" rx="2"/>
  <text x="${W - 62}" y="29" fill="${COLORS.orange}" font-size="11" font-family="monospace">Signal</text>`;

  return svgToPng(svgWrap(inner));
}

/**
 * Generate Volume Chart
 */
async function generateVolumeChart(symbol, ohlcv) {
  const data = ohlcv.slice(-60).filter(d => d.volume && d.close);
  if (data.length < 5) return svgToPng(noDataSVG(symbol));

  const maxVol = Math.max(...data.map(d => d.volume));
  const avgVol = data.reduce((a, d) => a + d.volume, 0) / data.length;
  const avgY = PAD.top + CH - (avgVol / maxVol) * CH;

  let bars = '';
  data.forEach((d, i) => {
    const x = PAD.left + (i + 0.5) * (CW / data.length);
    const barW = Math.max(2, CW / data.length - 1);
    const barH = (d.volume / maxVol) * CH;
    const isGreen = d.close >= (data[i - 1]?.close || d.close);
    const color = isGreen ? COLORS.green : COLORS.red;
    bars += `<rect x="${(x - barW / 2).toFixed(1)}" y="${(PAD.top + CH - barH).toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, barH).toFixed(1)}" fill="${color}" fill-opacity="0.7"/>`;
  });

  // Volume labels
  let volLabels = '';
  for (let i = 0; i <= 4; i++) {
    const y = PAD.top + (CH / 4) * i;
    const vol = maxVol - (maxVol / 4) * i;
    volLabels += `<line x1="${PAD.left}" y1="${y}" x2="${W - PAD.right}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
    volLabels += `<text x="${PAD.left - 8}" y="${y + 4}" text-anchor="end" fill="${COLORS.text}" font-size="10" font-family="monospace">${fmtVol(vol)}</text>`;
  }

  const inner = `
  ${volLabels}
  ${bars}
  <line x1="${PAD.left}" y1="${avgY.toFixed(1)}" x2="${W - PAD.right}" y2="${avgY.toFixed(1)}" stroke="${COLORS.orange}" stroke-width="1.5" stroke-dasharray="5,5" fill-opacity="0.7"/>
  <text x="${PAD.left + 5}" y="${avgY - 3}" fill="${COLORS.orange}" font-size="10" font-family="monospace">Avg: ${fmtVol(avgVol)}</text>
  <text x="${PAD.left}" y="38" fill="${COLORS.white}" font-size="16" font-weight="bold" font-family="sans-serif">${symbol} — Volume</text>`;

  return svgToPng(svgWrap(inner));
}

function fmtVol(v) {
  if (!v) return '0';
  if (v >= 1e9) return `${(v / 1e9).toFixed(1)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(0)}K`;
  return v.toFixed(0);
}

function noDataSVG(symbol) {
  return svgWrap(`<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="rgba(255,255,255,0.4)" font-size="18" font-family="sans-serif">No chart data for ${symbol}</text>`);
}

module.exports = {
  generatePriceChart,
  generateCandlestickChart,
  generateRSIChart,
  generateMACDChart,
  generateVolumeChart,
};
