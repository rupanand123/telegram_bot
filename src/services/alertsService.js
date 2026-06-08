const cron = require('node-cron');
const Alert = require('../models/Alert');
const { getQuote } = require('./marketData');
const { calculateAll } = require('../utils/indicators');
const { getHistorical } = require('./marketData');

let botInstance = null;

function setBotInstance(bot) {
  botInstance = bot;
}

/**
 * Start the alert monitoring cron job
 */
function startAlertMonitor(bot) {
  botInstance = bot;
  // Run every 5 minutes
  cron.schedule('*/5 * * * *', async () => {
    await checkAlerts();
  });
  console.log('✅ Alert monitor started (checks every 5 minutes)');
}

async function checkAlerts() {
  if (!botInstance) return;

  // Skip if MongoDB is not connected
  const mongoose = require('mongoose');
  if (mongoose.connection.readyState !== 1) return;

  try {

    const alerts = await Alert.find({ isActive: true, triggered: false });
    if (!alerts.length) return;

    // Group by symbol to reduce API calls
    const symbolGroups = {};
    alerts.forEach(alert => {
      if (!symbolGroups[alert.symbol]) symbolGroups[alert.symbol] = [];
      symbolGroups[alert.symbol].push(alert);
    });

    for (const [symbol, symbolAlerts] of Object.entries(symbolGroups)) {
      try {
        const quote = await getQuote(symbol);
        if (!quote) continue;

        const currentPrice = quote.regularMarketPrice;
        const changePercent = quote.regularMarketChangePercent;
        const volume = quote.regularMarketVolume;

        for (const alert of symbolAlerts) {
          let triggered = false;
          let message = '';

          switch (alert.type) {
            case 'price_above':
              if (currentPrice >= alert.targetValue) {
                triggered = true;
                message = `🔔 *ALERT TRIGGERED!*\n\n📈 *${symbol}* has crossed above *${alert.targetValue}*\nCurrent Price: *${currentPrice.toFixed(2)}*`;
              }
              break;

            case 'price_below':
              if (currentPrice <= alert.targetValue) {
                triggered = true;
                message = `🔔 *ALERT TRIGGERED!*\n\n📉 *${symbol}* has fallen below *${alert.targetValue}*\nCurrent Price: *${currentPrice.toFixed(2)}*`;
              }
              break;

            case 'percent_change':
              if (Math.abs(changePercent) >= alert.targetValue) {
                triggered = true;
                const dir = changePercent > 0 ? '📈 gained' : '📉 lost';
                message = `🔔 *ALERT TRIGGERED!*\n\n*${symbol}* has ${dir} *${Math.abs(changePercent).toFixed(2)}%* today!\nCurrent Price: *${currentPrice.toFixed(2)}*`;
              }
              break;

            case 'volume_above':
              if (volume >= alert.targetValue) {
                triggered = true;
                message = `🔔 *ALERT TRIGGERED!*\n\n📊 *${symbol}* volume spike!\nVolume: *${volume.toLocaleString()}* (Target: ${alert.targetValue.toLocaleString()})`;
              }
              break;

            case 'rsi_above':
            case 'rsi_below': {
              try {
                const hist = await getHistorical(symbol, '3mo', '1d');
                if (hist && hist.length > 20) {
                  const indicators = calculateAll(hist);
                  const rsi = indicators.rsi;
                  if (rsi && alert.type === 'rsi_above' && rsi >= alert.targetValue) {
                    triggered = true;
                    message = `🔔 *ALERT TRIGGERED!*\n\n📊 *${symbol}* RSI is *${rsi}* (above ${alert.targetValue})\nCurrent Price: *${currentPrice.toFixed(2)}*`;
                  } else if (rsi && alert.type === 'rsi_below' && rsi <= alert.targetValue) {
                    triggered = true;
                    message = `🔔 *ALERT TRIGGERED!*\n\n📊 *${symbol}* RSI is *${rsi}* (below ${alert.targetValue})\nCurrent Price: *${currentPrice.toFixed(2)}*`;
                  }
                }
              } catch {}
              break;
            }
          }

          if (triggered) {
            try {
              await botInstance.sendMessage(alert.userId, message, { parse_mode: 'Markdown' });
            } catch (err) {
              console.error('Failed to send alert:', err.message);
            }

            if (alert.repeat) {
              alert.triggered = false;
              alert.triggeredAt = new Date();
            } else {
              alert.triggered = true;
              alert.isActive = false;
              alert.triggeredAt = new Date();
            }
            await alert.save();
          }
        }
      } catch (err) {
        console.error(`Alert check error for ${symbol}:`, err.message);
      }
    }
  } catch (err) {
    console.error('Alert monitor error:', err.message);
  }
}

module.exports = { startAlertMonitor, checkAlerts, setBotInstance };
