import { createDemoStageConfig } from "../botsModel";

/**
 * Illustrative bots and portfolios for the Bot Portfolios preview.
 * Trades are generated deterministically; no strategy code or exchange data is used.
 */

export const PORTFOLIO_DEMO_ACCOUNTS = [
  { id: "acc-binance-fut", name: "Binance Futures", exchange: "binance", market: "futures", status: "Ready", owner: "bogdan" },
  { id: "acc-anna-fut", name: "Anna Binance Futures", exchange: "binance", market: "futures", status: "Ready", owner: "anna" },
  { id: "acc-anna-spot", name: "Anna Binance Spot", exchange: "binance", market: "spot", status: "Ready", owner: "anna" },
];

const BASE_PRICE = { BTC: 64000, ETH: 3100, SOL: 150, ADA: 0.45, DOGE: 0.16, XRP: 0.62, LINK: 14.5 };

function random(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function demoSource({ name, pair, timeframe, exchange, market, capital, stake, index }) {
  return {
    sourceStrategyId: 1,
    blueprintName: name,
    sourceBacktestId: `BT-PF-${index}`,
    backtestStatus: "done",
    backtestCreatedAt: "2026-09-01T09:00:00.000Z",
    epochId: `demo-pf-${index}`,
    epochLabel: `Epoch #${40 + index}`,
    versionLineage: `1.1.1.1.${index}`,
    stageConfig: createDemoStageConfig(),
    params: {
      exchange, mode: market, pair, timeframe,
      leverage: market === "futures" ? 2 : 1, startingCapital: capital, stakeMode: "fixed", stakeValue: stake,
      profitReserving: null, periodFrom: "2026-01-01", periodTo: "2026-06-30",
    },
    result: { roi: 8.4, maxdd: 6.2, trades: 64 },
  };
}

function demoTrades({ id, pair, market, count, from, to, stake, edge, seed, breakevenAt }) {
  const rand = random(seed);
  const start = Date.parse(from);
  const span = Date.parse(to) - start;
  const asset = pair.split("/")[0];
  const base = BASE_PRICE[asset] || 100;
  return Array.from({ length: count }, (_, index) => {
    const closedAt = start + span * (index + 0.3 + rand() * 0.6) / count;
    const hours = 1 + Math.floor(rand() * 20);
    const openedAt = closedAt - hours * 3600000;
    const win = rand() < 0.5 + edge;
    const drawn = Math.round((win ? 1 : -1) * stake * (0.02 + rand() * 0.07) * 100) / 100;
    const pnl = index === breakevenAt ? 0 : drawn;
    const direction = market === "futures" && rand() < 0.4 ? "Short" : "Long";
    const entryPrice = Math.round(base * (0.9 + rand() * 0.2) * 10000) / 10000;
    const move = pnl / stake;
    const exitPrice = Math.round(entryPrice * (1 + (direction === "Long" ? move : -move)) * 10000) / 10000;
    const exitReason = win ? (rand() < 0.5 ? "Exit signal" : rand() < 0.5 ? "Trailing stop" : "ROI") : (rand() < 0.7 ? "Stop loss" : "Exit signal");
    // Illustrative costs, already inside `pnl`: taker fee per side; on futures longs pay and shorts receive funding every 8 h.
    const notional = stake * (market === "futures" ? 2 : 1);
    const feeRate = market === "futures" ? 0.0005 : 0.001;
    const cents = (value) => Math.round(value * 10000) / 10000;
    const funding = market === "futures" ? cents((direction === "Long" ? -1 : 1) * notional * 0.0001 * Math.floor(hours / 8)) : null;
    return {
      id: `${id}-t${index + 1}`, pair, direction, stake,
      openedAt: new Date(openedAt).toISOString(), closedAt: new Date(closedAt).toISOString(),
      entryPrice, exitPrice, quantity: stake / entryPrice,
      pnl, returnPct: Math.round(move * 10000) / 100, exitReason,
      entryFee: cents(notional * feeRate), exitFee: cents(notional * feeRate * exitPrice / entryPrice), funding,
      reservedAmount: 0,
    };
  });
}

const BOT_SPECS = [
  // Live · USDT · Binance futures — the "Live · BTC/ETH majors" portfolio
  { id: "bot-pf-tf5m", name: "TF-5M BTC", owner: "bogdan", mode: "Live", status: "Running", accountId: "acc-binance-fut", pair: "BTC/USDT:USDT", timeframe: "5m", exchange: "binance", market: "futures", capital: 2000, stake: 300, count: 46, edge: 0.14, from: "2026-09-20", to: "2026-12-19",
    positions: [{ id: "pos-pf-1", pair: "BTC/USDT:USDT", direction: "Long", stake: 300, leverage: 2, unrealizedPnl: 12.4, openedAt: "2026-12-20T08:15:00.000Z", entryPrice: 96500, currentPrice: 96899, priceUpdatedAt: "2026-12-20T10:00:00.000Z", returnPct: 4.13, stopLoss: 94200, takeProfit: null, exitRule: "Exit signal", quantity: 300 / 96500 }] },
  { id: "bot-pf-eth1h", name: "Momentum ETH 1h", owner: "bogdan", mode: "Live", status: "Running", accountId: "acc-binance-fut", pair: "ETH/USDT:USDT", timeframe: "1h", exchange: "binance", market: "futures", capital: 1500, stake: 250, count: 31, edge: 0.12, from: "2026-09-25", to: "2026-12-18" },
  { id: "bot-pf-sol15m", name: "Breakout SOL 15m", owner: "bogdan", mode: "Live", status: "Paused", accountId: "acc-binance-fut", pair: "SOL/USDT:USDT", timeframe: "15m", exchange: "binance", market: "futures", capital: 1000, stake: 200, count: 22, edge: -0.12, from: "2026-10-01", to: "2026-12-12" },
  { id: "bot-pf-ada30m", name: "Grid ADA 30m", owner: "bogdan", mode: "Live", status: "Running", accountId: "acc-binance-fut", pair: "ADA/USDT:USDT", timeframe: "30m", exchange: "binance", market: "futures", capital: 500, stake: 100, count: 14, edge: 0.05, from: "2026-10-15", to: "2026-12-18" },
  // Live · not in a portfolio yet — for Add bots
  { id: "bot-pf-scalp", name: "Scalper ETH 1m", owner: "bogdan", mode: "Live", status: "Running", accountId: "acc-binance", pair: "ETH/USDT", timeframe: "1m", exchange: "binance", market: "spot", capital: 800, stake: 150, count: 18, edge: 0.06, from: "2026-11-01", to: "2026-12-19" },
  { id: "bot-pf-trend", name: "Trend ETH 4h", owner: "anna", mode: "Live", status: "Stopped", accountId: "acc-anna-fut", pair: "ETH/USDT:USDT", timeframe: "4h", exchange: "binance", market: "futures", capital: 1200, stake: 200, count: 12, edge: 0.08, from: "2026-08-10", to: "2026-10-30" },
  { id: "bot-pf-solusdc", name: "Spot SOL USDC", owner: "bogdan", mode: "Live", status: "Running", accountId: "acc-binance", pair: "SOL/USDC", timeframe: "1h", exchange: "binance", market: "spot", capital: 500, stake: 100, count: 10, edge: 0.04, from: "2026-11-05", to: "2026-12-18" },
  // Live · USDC · anna — the "Spot · altcoins" portfolio and one bot outside it
  { id: "bot-pf-doge", name: "Alt Spot DOGE", owner: "anna", mode: "Live", status: "Running", accountId: "acc-anna-spot", pair: "DOGE/USDC", timeframe: "1h", exchange: "binance", market: "spot", capital: 600, stake: 100, count: 15, edge: -0.08, from: "2026-10-20", to: "2026-12-17" },
  { id: "bot-pf-xrp", name: "Alt Spot XRP", owner: "anna", mode: "Live", status: "Running", accountId: "acc-anna-spot", pair: "XRP/USDC", timeframe: "1h", exchange: "binance", market: "spot", capital: 700, stake: 120, count: 12, edge: -0.04, from: "2026-10-22", to: "2026-12-18" },
  { id: "bot-pf-link", name: "Alt Spot LINK", owner: "anna", mode: "Live", status: "Paused", accountId: "acc-anna-spot", pair: "LINK/USDC", timeframe: "4h", exchange: "binance", market: "spot", capital: 500, stake: 100, count: 8, edge: 0.06, from: "2026-11-01", to: "2026-12-15" },
  // Dry-run · USDT
  { id: "bot-pf-tfdry", name: "TF Dry BTC 5m", owner: "bogdan", mode: "Dryrun", status: "Running", accountId: null, pair: "BTC/USDT:USDT", timeframe: "5m", exchange: "binance", market: "futures", capital: 2000, stake: 300, count: 30, edge: 0.1, breakevenAt: 5, from: "2026-10-01", to: "2026-12-19" },
];

const DELETED_SPECS = [
  { id: "bot-pf-meanrev", name: "Mean Rev BTC 4h", owner: "bogdan", mode: "Live", status: "Stopped", accountId: "acc-binance-fut", pair: "BTC/USDT:USDT", timeframe: "4h", exchange: "binance", market: "futures", capital: 1000, stake: 200, count: 9, edge: 0.06, from: "2026-09-22", to: "2026-11-10", deletedAt: "2026-11-12T09:00:00.000Z" },
];

function buildBot(spec, index) {
  const trades = demoTrades({ ...spec, seed: 7919 * (index + 3) });
  const realizedPnl = Math.round(trades.reduce((sum, trade) => sum + trade.pnl, 0) * 100) / 100;
  const wins = trades.filter((trade) => trade.pnl > 0).length;
  const startedAt = `${spec.from}T08:00:00.000Z`;
  const snapshotAt = spec.deletedAt || (spec.status === "Running" || spec.status === "Paused" ? "2026-12-20T10:00:00.000Z" : `${spec.to}T20:00:00.000Z`);
  let equity = spec.capital;
  const equityHistory = [{ at: startedAt, value: spec.capital }, ...trades.map((trade) => {
    equity = Math.round((equity + trade.pnl) * 100) / 100;
    return { at: trade.closedAt, value: equity };
  })];
  const positions = spec.positions || [];
  return {
    id: spec.id, name: spec.name, description: "",
    source: demoSource({ ...spec, index: index + 1 }),
    owner: spec.owner, mode: spec.mode, accountId: spec.accountId, feeSource: spec.accountId ? "account" : "exchange",
    status: spec.status, capital: spec.capital, maxOpenTrades: 1, stakeMode: "fixed", stakeValue: spec.stake,
    realizedPnl, profitReserve: 0, forceEntry: false, engineVersion: "hotfix.3.2.9",
    createdAt: startedAt, startedAt, updatedAt: snapshotAt, marketSnapshotAt: snapshotAt, lastHeartbeatAt: snapshotAt,
    stoppedAt: spec.status === "Stopped" ? snapshotAt : null, stopIntent: null,
    orders: [], positions, trades, closedTradeCount: trades.length,
    winRate: trades.length ? Math.round(wins / trades.length * 1000) / 10 : null,
    equityHistory: positions.length
      ? [...equityHistory, { at: snapshotAt, value: Math.round((equity + positions.reduce((sum, position) => sum + position.unrealizedPnl, 0)) * 100) / 100 }]
      : equityHistory,
    events: [{ id: `ev-${spec.id}`, at: startedAt, text: `Bot started in ${spec.mode} mode.` }],
    ...(spec.deletedAt ? { deletedAt: spec.deletedAt } : {}),
  };
}

export const PORTFOLIO_DEMO_BOTS = BOT_SPECS.map(buildBot);
export const PORTFOLIO_DEMO_DELETED_BOTS = DELETED_SPECS.map((spec, index) => buildBot(spec, BOT_SPECS.length + index));

/** Bots whose statistics are "not received" until Retry (illustrates the Partial state). */
export const PORTFOLIO_DEMO_UNAVAILABLE = ["bot-pf-ada30m"];

export const INITIAL_PORTFOLIOS = [
  {
    id: "pf-majors", name: "Live · BTC/ETH majors", description: "Core live bots on Binance futures",
    mode: "Live", currency: "USDT", owner: "bogdan",
    botIds: ["bot-pf-tf5m", "bot-pf-eth1h", "bot-pf-sol15m", "bot-pf-meanrev", "bot-pf-ada30m"],
    createdAt: "2026-11-20T09:00:00.000Z", updatedAt: "2026-12-19T16:00:00.000Z",
  },
  {
    id: "pf-core", name: "Live · trend core", description: "BTC and ETH only, shares bots with the majors portfolio",
    mode: "Live", currency: "USDT", owner: "bogdan",
    botIds: ["bot-pf-tf5m", "bot-pf-eth1h"],
    createdAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-16T09:00:00.000Z",
  },
  {
    id: "pf-flood", name: "Trade Flood candidates", description: "Dry-run comparison before going live",
    mode: "Dryrun", currency: "USDT", owner: "bogdan",
    botIds: ["bot-demo-1", "bot-pf-tfdry", "bot-demo-4"],
    createdAt: "2026-11-25T09:00:00.000Z", updatedAt: "2026-12-18T12:00:00.000Z",
  },
  {
    id: "pf-alts", name: "Spot · altcoins", description: "",
    mode: "Live", currency: "USDC", owner: "anna",
    botIds: ["bot-pf-doge", "bot-pf-xrp"],
    createdAt: "2026-11-28T09:00:00.000Z", updatedAt: "2026-12-17T10:00:00.000Z",
  },
  {
    id: "pf-q1", name: "Q1 research", description: "Created today",
    mode: "Dryrun", currency: null, owner: "bogdan", botIds: [],
    createdAt: "2026-12-22T09:00:00.000Z", updatedAt: "2026-12-22T09:00:00.000Z",
  },
];
