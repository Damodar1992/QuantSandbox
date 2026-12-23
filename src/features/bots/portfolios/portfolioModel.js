import { hasNumber } from "../botsDisplay";

/**
 * Bot Portfolios — rules and calculations from «Feature Specification: Bot Portfolios».
 * Pure functions only: the mock state hook and the UI call these.
 */

export const PORTFOLIO_LIMITS = {
  botsPerPortfolio: 50,
  portfoliosPerUser: 20,
  nameMax: 64,
  descriptionMax: 500,
};

export const PORTFOLIO_TEXT = {
  nameRequired: "Enter a portfolio name.",
  nameTooLong: "Name must be 64 characters or fewer.",
  nameTaken: "A portfolio with this name already exists.",
  modeRequired: "Choose Live or Dry-run.",
  descriptionTooLong: "Description must be 500 characters or fewer.",
  alreadyIn: "Already in this portfolio.",
  otherOwner: (owner) => `Only ${owner}’s bots can be added to this portfolio.`,
  currencyDiffers: (currency) => `Currency differs: portfolio is ${currency}.`,
  portfolioFull: "Portfolio is full (50 bots).",
  tooManyBots: "This portfolio can hold up to 50 bots. Select fewer bots.",
  portfolioLimit: "You can have up to 20 portfolios. Delete one to create a new one.",
  noAccess: "You don’t have access to this portfolio.",
  notFound: "This portfolio no longer exists.",
  loadError: "Couldn’t load statistics for this portfolio. Please try again.",
  noTrades: "No trades match the current filters.",
  simulated: "Dry-run results are simulated.",
  filtersHint: "Filters change the statistics, not the portfolio’s bots.",
};

export const MODE_LABEL = { Live: "Live", Dryrun: "Dry-run" };

/** Stake currency of a bot = quote asset of its pair ("ETH/USDT:USDT" → "USDT"). */
export function botCurrency(bot) {
  const pair = bot?.source?.params?.pair;
  if (typeof pair !== "string" || !pair.includes("/")) return null;
  return pair.split("/")[1].split(":")[0] || null;
}

export const isAdminViewer = (viewer) => viewer?.role === "Admin";
export const isPortfolioOwner = (portfolio, viewer) => Boolean(portfolio) && portfolio.owner === viewer?.login;

/** Owner and admin see a portfolio; other quants do not (BR-17, section 9). */
export const canViewPortfolio = (portfolio, viewer) =>
  Boolean(portfolio) && (isPortfolioOwner(portfolio, viewer) || isAdminViewer(viewer));

/** Name, description, membership and deletion: owner and admin (BR-17). */
export const canManagePortfolio = canViewPortfolio;

export function visiblePortfolios(portfolios, viewer) {
  return portfolios.filter((portfolio) => canViewPortfolio(portfolio, viewer));
}

export function ownedPortfolios(portfolios, login) {
  return portfolios.filter((portfolio) => portfolio.owner === login);
}

export function canCreatePortfolio(portfolios, login) {
  return ownedPortfolios(portfolios, login).length < PORTFOLIO_LIMITS.portfoliosPerUser;
}

/** BR-15 and section 10.1. Returns `{ name?, description?, mode? }`; empty object = valid. */
export function validatePortfolioFields({ name, description, mode }, { portfolios, owner, editingId = null, requireMode = true }) {
  const errors = {};
  const trimmed = String(name ?? "").trim();
  if (!trimmed) errors.name = PORTFOLIO_TEXT.nameRequired;
  else if (trimmed.length > PORTFOLIO_LIMITS.nameMax) errors.name = PORTFOLIO_TEXT.nameTooLong;
  else if (portfolios.some((item) => item.owner === owner && item.id !== editingId
    && item.name.trim().toLowerCase() === trimmed.toLowerCase())) {
    errors.name = PORTFOLIO_TEXT.nameTaken;
  }
  if (String(description ?? "").trim().length > PORTFOLIO_LIMITS.descriptionMax) errors.description = PORTFOLIO_TEXT.descriptionTooLong;
  if (requireMode && mode !== "Live" && mode !== "Dryrun") errors.mode = PORTFOLIO_TEXT.modeRequired;
  return errors;
}

/**
 * Bots offered in the Add bots window: visible in the bot list, not deleted, same mode (BR-2, BR-5).
 * All bots of a portfolio belong to its owner, whoever adds them.
 */
export function candidateBotsFor(portfolio, bots) {
  if (!portfolio) return [];
  return bots.filter((bot) => !bot.deletedAt && bot.mode === portfolio.mode && bot.owner === portfolio.owner);
}

/** Reason a candidate bot cannot be added, or null. `currency` = portfolio currency or the one fixed by the selection. */
export function botAddBlocker(bot, portfolio, currency) {
  if (portfolio.botIds.includes(bot.id)) return PORTFOLIO_TEXT.alreadyIn;
  if (currency && botCurrency(bot) !== currency) return PORTFOLIO_TEXT.currencyDiffers(currency);
  return null;
}

/** Server-side check for adding bots (also what an API request would get). */
export function validateAddBots({ portfolio, botIds, bots, viewer }) {
  if (!portfolio) return PORTFOLIO_TEXT.notFound;
  if (!canManagePortfolio(portfolio, viewer)) return PORTFOLIO_TEXT.noAccess;
  if (!botIds?.length) return "Select at least one bot.";
  const candidates = new Map(candidateBotsFor(portfolio, bots).map((bot) => [bot.id, bot]));
  let currency = portfolio.currency || null;
  const unique = [...new Set(botIds)];
  for (const id of unique) {
    const requested = bots.find((item) => item.id === id);
    if (requested && requested.owner !== portfolio.owner) return PORTFOLIO_TEXT.otherOwner(portfolio.owner);
    const bot = candidates.get(id);
    if (!bot) return "This bot can’t be added to this portfolio.";
    const blocker = botAddBlocker(bot, portfolio, currency);
    if (blocker) return blocker;
    currency = currency || botCurrency(bot);
  }
  if (portfolio.botIds.length + unique.length > PORTFOLIO_LIMITS.botsPerPortfolio) return PORTFOLIO_TEXT.tooManyBots;
  return null;
}

/** Portfolios offered by Add to portfolio on a bot page: the viewer's own portfolios of the bot's mode (FR-15). Someone else's bot fits none. */
export function portfolioChoicesForBot(bot, portfolios, viewer) {
  if (bot.owner !== viewer?.login) return [];
  return ownedPortfolios(portfolios, viewer?.login)
    .filter((portfolio) => portfolio.mode === bot.mode)
    .map((portfolio) => {
      let reason = null;
      if (portfolio.botIds.includes(bot.id)) reason = PORTFOLIO_TEXT.alreadyIn;
      else if (portfolio.currency && botCurrency(bot) !== portfolio.currency) reason = PORTFOLIO_TEXT.currencyDiffers(portfolio.currency);
      else if (portfolio.botIds.length >= PORTFOLIO_LIMITS.botsPerPortfolio) reason = PORTFOLIO_TEXT.portfolioFull;
      return { portfolio, alreadyIn: portfolio.botIds.includes(bot.id), reason };
    });
}

/* ---------------------------------------------------------------- statistics */

export const DEFAULT_PORTFOLIO_FILTERS = {
  botIds: null, // null = every bot of the portfolio
  status: "All",
  exchange: "All",
  market: "All",
  pair: "All",
  direction: "All",
  exitReason: "All",
};

/** Per-portfolio page view kept while the user visits a bot page (FR-19). */
export const DEFAULT_PORTFOLIO_VIEW = { filters: DEFAULT_PORTFOLIO_FILTERS, period: "weeks", botSort: "pnl" };

export const DEFAULT_PORTFOLIO_LIST = { mode: "All", owner: "All", botIds: [], sort: "updated" };

/** Bots that are in at least one of the given portfolios, deleted ones included; for the list filter (FR-4). */
export function portfolioBotOptions(portfolios, bots, deletedBots = []) {
  const used = new Set(portfolios.flatMap((portfolio) => portfolio.botIds));
  return [...bots, ...deletedBots]
    .filter((bot) => used.has(bot.id))
    .map((bot) => ({ id: bot.id, name: bot.name, mode: bot.mode, owner: bot.owner, pair: bot.source?.params?.pair || "", deleted: Boolean(bot.deletedAt) }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/** List filters combine with AND; with several bots a portfolio must contain every one of them. */
export function filterPortfolios(portfolios, { mode = "All", owner = "All", botIds = [] }) {
  return portfolios.filter((portfolio) => (mode === "All" || portfolio.mode === mode)
    && (owner === "All" || portfolio.owner === owner)
    && botIds.every((id) => portfolio.botIds.includes(id)));
}

export const memberStatus = (bot) => (bot.deletedAt ? "Deleted" : bot.status);

/** Portfolio members with their bot record and whether statistics were received. */
export function resolveMembers(portfolio, bots, deletedBots = [], unavailableIds = []) {
  const byId = new Map([...deletedBots, ...bots].map((bot) => [bot.id, bot]));
  const unavailable = new Set(unavailableIds);
  return (portfolio?.botIds || [])
    .map((id) => byId.get(id))
    .filter(Boolean)
    .map((bot) => ({ bot, status: memberStatus(bot), hasData: !unavailable.has(bot.id) }));
}

const params = (bot) => bot.source?.params || {};

function botMatches(member, filters) {
  const { bot } = member;
  return (!filters.botIds || filters.botIds.includes(bot.id))
    && (filters.status === "All" || member.status === filters.status)
    && (filters.exchange === "All" || params(bot).exchange === filters.exchange)
    && (filters.market === "All" || params(bot).mode === filters.market);
}

function tradeMatches(trade, filters) {
  return (filters.pair === "All" || trade.pair === filters.pair)
    && (filters.direction === "All" || trade.direction === filters.direction)
    && (filters.exitReason === "All" || trade.exitReason === filters.exitReason);
}

const closedTradesOf = (bot) => (bot.trades || [])
  .filter((trade) => Number.isFinite(Date.parse(trade.closedAt)) && hasNumber(trade.pnl));

/**
 * F-5. DD = max(H_j − E_j); DD% = DD / (Cap + H_j) at that j.
 * The peak starts at the cumulative P&L after the first trade, not at zero.
 */
export function maxDrawdown(pnls, capital) {
  if (!pnls.length) return null;
  let cumulative = 0;
  let peak = -Infinity;
  let peakIndex = 0;
  let best = { amount: 0, pct: 0, peakIndex: 0, troughIndex: 0 };
  pnls.forEach((pnl, index) => {
    cumulative += Number(pnl);
    if (cumulative > peak) { peak = cumulative; peakIndex = index; }
    const amount = peak - cumulative;
    if (amount > best.amount) {
      const base = Number(capital) + peak;
      best = { amount, pct: base > 0 ? amount / base * 100 : null, peakIndex, troughIndex: index };
    }
  });
  return best;
}

/** F-9. H_N − E_N on the same curve as F-5: how far the curve is below its peak after the last closed trade. */
export function currentDrawdown(pnls, capital) {
  if (!pnls.length) return null;
  let cumulative = 0;
  let peak = -Infinity;
  pnls.forEach((pnl) => {
    cumulative += Number(pnl);
    peak = Math.max(peak, cumulative);
  });
  const amount = peak - cumulative;
  const base = Number(capital) + peak;
  return { amount, pct: base > 0 ? amount / base * 100 : null };
}

/** F-8. Ratio of sums over all trades. `noLosses` = at least one win and nothing lost; value null = no ratio. */
export function profitFactor(pnls) {
  const profit = pnls.reduce((sum, pnl) => sum + Math.max(Number(pnl), 0), 0);
  const loss = -pnls.reduce((sum, pnl) => sum + Math.min(Number(pnl), 0), 0);
  return { value: loss > 0 ? profit / loss : null, noLosses: loss === 0 && profit > 0 };
}

/**
 * F-10. Entry fees + exit fees − funding over closed trades; funding is positive when received.
 * Already included in P&L (BR-19). Spot trades have no funding. Null when a trade has no fee data.
 */
export function tradingCosts(trades) {
  if (!trades.every((trade) => hasNumber(trade.entryFee) && hasNumber(trade.exitFee))) return null;
  const sum = (key) => trades.reduce((total, trade) => total + (Number(trade[key]) || 0), 0);
  const entry = sum("entryFee");
  const exit = sum("exitFee");
  const funding = sum("funding");
  return { entry, exit, funding, total: entry + exit - funding };
}

const countBreakeven = (trades) => trades.filter((trade) => Number(trade.pnl) === 0).length;

function periodStart(at, unit) {
  const d = new Date(at);
  d.setUTCHours(0, 0, 0, 0);
  if (unit === "weeks") d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  if (unit === "months") d.setUTCDate(1);
  return d.getTime();
}

function nextPeriod(at, unit) {
  const d = new Date(at);
  if (unit === "months") d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCDate(d.getUTCDate() + (unit === "weeks" ? 7 : 1));
  return d.getTime();
}

const dayLabel = (at) => new Date(at).toLocaleDateString("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" });

/** F-6. Sum of trades closed in each period (UTC, weeks start Monday). Newest first; empty periods show 0. */
export function periodRows(trades, unit = "weeks") {
  if (!trades.length) return [];
  const times = trades.map((trade) => Date.parse(trade.closedAt));
  const first = periodStart(Math.min(...times), unit);
  const last = periodStart(Math.max(...times), unit);
  const buckets = new Map();
  for (let at = first; at <= last; at = nextPeriod(at, unit)) buckets.set(at, { at, pnl: 0, trades: 0 });
  trades.forEach((trade) => {
    const bucket = buckets.get(periodStart(trade.closedAt, unit));
    bucket.pnl += Number(trade.pnl);
    bucket.trades += 1;
  });
  return [...buckets.values()].reverse().map((bucket) => ({
    ...bucket,
    label: unit === "months"
      ? new Date(bucket.at).toLocaleDateString("en-GB", { timeZone: "UTC", month: "short", year: "numeric" })
      : unit === "weeks"
        ? `${dayLabel(bucket.at)} – ${dayLabel(nextPeriod(bucket.at, "weeks") - 86400000)}`
        : dayLabel(bucket.at),
  }));
}

function countStatuses(members) {
  const counts = {};
  members.forEach((member) => { counts[member.status] = (counts[member.status] || 0) + 1; });
  return counts;
}

/**
 * F-1…F-12 over the members after filters (section 11).
 * Bots without data are left out of every figure, including capital (BR-12).
 */
export function computePortfolioStats(members, filters = DEFAULT_PORTFOLIO_FILTERS) {
  const selected = members.filter((member) => botMatches(member, filters));
  const withData = selected.filter((member) => member.hasData);
  const missing = members.filter((member) => !member.hasData);

  const botRows = selected.map((member) => {
    const { bot } = member;
    if (!member.hasData) return { member, noData: true };
    const trades = closedTradesOf(bot)
      .filter((trade) => tradeMatches(trade, filters))
      .sort((a, b) => Date.parse(a.closedAt) - Date.parse(b.closedAt));
    const pnl = trades.reduce((sum, trade) => sum + Number(trade.pnl), 0);
    const capital = Number(bot.capital) || 0;
    return {
      member,
      noData: false,
      trades,
      capital,
      pnl,
      pnlPct: capital > 0 ? pnl / capital * 100 : null,
      wins: trades.filter((trade) => Number(trade.pnl) > 0).length,
      losses: trades.filter((trade) => Number(trade.pnl) < 0).length,
      breakeven: countBreakeven(trades),
      drawdown: maxDrawdown(trades.map((trade) => trade.pnl), capital),
    };
  });

  const dataRows = botRows.filter((row) => !row.noData);
  const trades = dataRows
    .flatMap((row) => row.trades.map((trade) => ({ ...trade, botId: row.member.bot.id, botName: row.member.bot.name })))
    .sort((a, b) => Date.parse(a.closedAt) - Date.parse(b.closedAt));

  const capital = dataRows.reduce((sum, row) => sum + row.capital, 0); // F-1
  const pnl = trades.reduce((sum, trade) => sum + Number(trade.pnl), 0); // F-2
  const wins = trades.filter((trade) => Number(trade.pnl) > 0).length;
  const losses = trades.filter((trade) => Number(trade.pnl) < 0).length;
  const pnls = trades.map((trade) => trade.pnl);
  const drawdown = maxDrawdown(pnls, capital); // F-5

  let cumulative = 0;
  const curve = trades.map((trade) => {
    cumulative += Number(trade.pnl);
    return { at: Date.parse(trade.closedAt), value: cumulative, pnl: Number(trade.pnl), botName: trade.botName, tradeId: trade.id };
  });

  const openPositions = withData.flatMap((member) => (member.bot.positions || [])
    .filter((position) => (filters.pair === "All" || position.pair === filters.pair)
      && (filters.direction === "All" || position.direction === filters.direction)));
  const committedKnown = openPositions.every((position) => hasNumber(position.stake));
  const unrealizedKnown = openPositions.every((position) => hasNumber(position.unrealizedPnl));

  const breakdown = botRows.map((row) => (row.noData ? row : {
    ...row,
    share: pnl !== 0 ? row.pnl / pnl * 100 : null, // F-7
  }));

  return {
    dataState: members.length === 0 ? "Empty" : missing.length === members.length ? "Error" : missing.length ? "Partial" : "Complete",
    memberCount: members.length,
    missing,
    selectedCount: selected.length,
    capital,
    pnl,
    returnPct: capital > 0 ? pnl / capital * 100 : null, // F-3
    tradeCount: trades.length,
    wins,
    losses,
    breakeven: countBreakeven(trades),
    winRate: trades.length ? wins / trades.length * 100 : null, // F-4
    profitFactor: profitFactor(pnls), // F-8
    currentDrawdown: currentDrawdown(pnls, capital), // F-9
    costs: tradingCosts(trades), // F-10
    expectancy: trades.length ? pnl / trades.length : null, // F-11
    committed: committedKnown ? openPositions.reduce((sum, position) => sum + Number(position.stake), 0) : null, // F-12
    openTrades: openPositions.length,
    unrealized: unrealizedKnown ? openPositions.reduce((sum, position) => sum + Number(position.unrealizedPnl), 0) : null,
    drawdown,
    drawdownRange: drawdown && drawdown.amount > 0 ? { from: curve[drawdown.peakIndex].at, to: curve[drawdown.troughIndex].at } : null,
    statusCounts: countStatuses(members),
    curve,
    trades,
    breakdown,
  };
}

/** Filter options built from the portfolio members. */
export function portfolioFilterOptions(members) {
  const values = (pick) => [...new Set(members.flatMap(pick).filter(Boolean))].sort();
  return {
    bots: members.map((member) => ({ value: member.bot.id, label: member.bot.name })),
    statuses: values((member) => [member.status]),
    exchanges: values((member) => [params(member.bot).exchange]),
    markets: values((member) => [params(member.bot).mode]),
    pairs: values((member) => [...closedTradesOf(member.bot), ...(member.bot.positions || [])].map((trade) => trade.pair)),
    directions: values((member) => [...closedTradesOf(member.bot), ...(member.bot.positions || [])].map((trade) => trade.direction)),
    exitReasons: values((member) => closedTradesOf(member.bot).map((trade) => trade.exitReason)),
  };
}

export function filtersActive(filters) {
  return Object.entries(filters).some(([key, value]) => (key === "botIds" ? value != null : value !== "All"));
}

export function statusSummary(counts) {
  const order = ["Running", "Starting", "Paused", "Stopped", "Ready for start", "Needs attention", "Deleted"];
  return Object.entries(counts)
    .sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
    .map(([status, count]) => `${count} ${status.toLowerCase()}`)
    .join(" · ");
}

export function sortPortfolioRows(rows, sort) {
  const list = [...rows];
  const num = (value) => (value == null ? -Infinity : value);
  if (sort === "name") return list.sort((a, b) => a.portfolio.name.localeCompare(b.portfolio.name));
  if (sort === "pnl") return list.sort((a, b) => num(b.stats.memberCount ? b.stats.pnl : null) - num(a.stats.memberCount ? a.stats.pnl : null));
  if (sort === "return") return list.sort((a, b) => num(b.stats.returnPct) - num(a.stats.returnPct));
  return list.sort((a, b) => Date.parse(b.portfolio.updatedAt) - Date.parse(a.portfolio.updatedAt));
}

/** Two decimals for amounts and percentages (section 11, rounding on display only). */
export const pct2 = (value, signed = false) => (hasNumber(value)
  ? `${signed && Number(value) > 0 ? "+" : ""}${Number(value).toFixed(2)}%`
  : "—");
