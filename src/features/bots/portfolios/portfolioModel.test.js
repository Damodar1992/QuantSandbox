import { describe, expect, it } from "vitest";
import {
  PORTFOLIO_TEXT,
  botCurrency,
  candidateBotsFor,
  canCreatePortfolio,
  canManagePortfolio,
  computePortfolioStats,
  currentDrawdown,
  filterPortfolios,
  maxDrawdown,
  periodRows,
  portfolioBotOptions,
  portfolioChoicesForBot,
  profitFactor,
  resolveMembers,
  validateAddBots,
  validatePortfolioFields,
} from "./portfolioModel";
import { INITIAL_BOTS } from "../botsModel";
import { INITIAL_PORTFOLIOS, PORTFOLIO_DEMO_BOTS, PORTFOLIO_DEMO_DELETED_BOTS } from "./portfolioDemoData";

const source = (pair, exchange = "binance", mode = "futures") => ({ params: { pair, exchange, mode } });
const trade = (id, closedAt, pnl, extra = {}) => ({ id, pair: "BTC/USDT", direction: "Long", exitReason: "Exit signal", openedAt: closedAt, closedAt, pnl, ...extra });

// Section 11 example: bot A capital 1 000, trades +50 (1st) and −20 (3rd); bot B capital 500, trade +30 (2nd).
const botA = { id: "a", name: "A", owner: "bogdan", mode: "Live", status: "Running", capital: 1000, source: source("BTC/USDT"),
  trades: [trade("a1", "2026-12-01T10:00:00Z", 50, { entryFee: 0.3, exitFee: 0.3, funding: -0.1 }), trade("a2", "2026-12-03T10:00:00Z", -20, { entryFee: 0.3, exitFee: 0.3, funding: 0.05 })], positions: [] };
const botB = { id: "b", name: "B", owner: "bogdan", mode: "Live", status: "Running", capital: 500, source: source("ETH/USDT:USDT"),
  trades: [trade("b1", "2026-12-02T10:00:00Z", 30, { pair: "ETH/USDT:USDT", entryFee: 0.2, exitFee: 0.2, funding: null })], positions: [{ id: "p1", pair: "ETH/USDT:USDT", direction: "Long", stake: 300, leverage: 2, unrealizedPnl: 12.4 }] };
const portfolio = { id: "p", name: "Live BTC", owner: "bogdan", mode: "Live", currency: "USDT", botIds: ["a", "b"] };

const admin = { login: "root", role: "Admin" };
const owner = { login: "bogdan", role: "Quant" };
const otherQuant = { login: "anna", role: "Quant" };

describe("portfolio formulas (section 11)", () => {
  const stats = computePortfolioStats(resolveMembers(portfolio, [botA, botB]));

  it("F-1…F-4 on the check example", () => {
    expect(stats.capital).toBe(1500);
    expect(stats.pnl).toBe(60);
    expect(stats.returnPct).toBeCloseTo(4, 10);
    expect(stats.winRate).toBeCloseTo(66.6667, 3);
    expect([stats.wins, stats.losses]).toEqual([2, 1]);
  });

  it("F-5 uses the combined curve 50, 80, 60", () => {
    expect(stats.curve.map((point) => point.value)).toEqual([50, 80, 60]);
    expect(stats.drawdown.amount).toBe(20);
    expect(stats.drawdown.pct).toBeCloseTo(20 / 1580 * 100, 10); // 1.27 %
    expect(stats.curve.at(-1).value).toBe(stats.pnl);
  });

  it("F-5 counts the peak from the first trade, not from zero", () => {
    const dd = maxDrawdown([-30, 10, -15], 1000);
    expect(dd.amount).toBe(15);
    expect(dd.pct).toBeCloseTo(15 / 980 * 100, 10); // 1.53 %
    expect(maxDrawdown([50, 30], 1500).amount).toBe(0);
    expect(maxDrawdown([], 1500)).toBeNull();
  });

  it("F-7 shares add up to 100 % and unrealized P&L stays out of P&L", () => {
    const shares = stats.breakdown.map((row) => row.share);
    expect(shares[0]).toBeCloseTo(50, 10);
    expect(shares[1]).toBeCloseTo(50, 10);
    expect(stats.unrealized).toBe(12.4);
    expect(stats.pnl).toBe(60);
  });

  it("F-6 sums trades by week, newest first, empty weeks as zero", () => {
    const rows = periodRows([trade("x", "2026-12-01T00:00:00Z", 50), trade("y", "2026-12-03T00:00:00Z", -20), trade("z", "2026-12-15T00:00:00Z", 5)], "weeks");
    expect(rows.map((row) => [row.pnl, row.trades])).toEqual([[5, 1], [0, 0], [30, 2]]);
  });

  it("F-8 profit factor is a ratio of sums, with explicit no-loss and no-trade cases", () => {
    expect(stats.profitFactor).toEqual({ value: 4, noLosses: false });
    expect(profitFactor([50, 30])).toEqual({ value: null, noLosses: true });
    expect(profitFactor([-20, -10])).toEqual({ value: 0, noLosses: false });
    expect(profitFactor([])).toEqual({ value: null, noLosses: false });
    expect(profitFactor([0, 0])).toEqual({ value: null, noLosses: false });
  });

  it("F-9 current drawdown is the distance from the peak after the last trade", () => {
    expect(stats.currentDrawdown.amount).toBe(20);
    expect(stats.currentDrawdown.pct).toBeCloseTo(20 / 1580 * 100, 10); // 1.27 %
    expect(currentDrawdown([50, 30, -20, 10], 1500).amount).toBe(10);
    expect(currentDrawdown([50, 30, -20, 10], 1500).pct).toBeCloseTo(10 / 1580 * 100, 10); // 0.63 %
    expect(currentDrawdown([50, 30], 1500).amount).toBe(0);
    expect(currentDrawdown([], 1500)).toBeNull();
  });

  it("F-10 costs = fees − funding, spot funding counts as zero", () => {
    expect(stats.costs.entry).toBeCloseTo(0.8, 10);
    expect(stats.costs.exit).toBeCloseTo(0.8, 10);
    expect(stats.costs.funding).toBeCloseTo(-0.05, 10);
    expect(stats.costs.total).toBeCloseTo(1.65, 10);
  });

  it("F-11 expectancy and F-12 committed (margin, not exposure)", () => {
    expect(stats.expectancy).toBe(20);
    expect(stats.committed).toBe(300);
    const byReason = computePortfolioStats(resolveMembers(portfolio, [botA, botB]), { ...computeFilters(), exitReason: "Stop loss" });
    expect(byReason.committed).toBe(300);
    expect(byReason.expectancy).toBeNull();
    expect(byReason.costs.total).toBe(0);
  });

  it("counts breakeven trades apart from wins and losses (F-4)", () => {
    const bot = { ...botA, trades: [50, 0, -20].map((pnl, index) => trade(`t${index}`, `2026-12-0${index + 1}T10:00:00Z`, pnl)) };
    const result = computePortfolioStats(resolveMembers({ ...portfolio, botIds: ["a"] }, [bot]));
    expect([result.wins, result.losses, result.breakeven]).toEqual([1, 1, 1]);
    expect(result.winRate).toBeCloseTo(33.3333, 3);
    expect(result.profitFactor.value).toBe(2.5);
  });

  it("leaves bots without data out of every figure (BR-12)", () => {
    const partial = computePortfolioStats(resolveMembers(portfolio, [botA, botB], [], ["b"]));
    expect(partial.dataState).toBe("Partial");
    expect(partial.capital).toBe(1000);
    expect(partial.pnl).toBe(30);
    expect(partial.winRate).toBe(50);
    expect(partial.profitFactor.value).toBe(2.5);
    expect(partial.costs.total).toBeCloseTo(1.25, 10);
    expect(partial.expectancy).toBe(15);
    const none = computePortfolioStats(resolveMembers(portfolio, [botA, botB], [], ["a", "b"]));
    expect(none.dataState).toBe("Error");
  });

  it("filters change statistics, not membership (BR-13)", () => {
    const members = resolveMembers(portfolio, [botA, botB]);
    const filtered = computePortfolioStats(members, { ...computeFilters(), pair: "ETH/USDT:USDT" });
    expect(filtered.pnl).toBe(30);
    expect(filtered.memberCount).toBe(2);
    const noTrades = computePortfolioStats(members, { ...computeFilters(), exitReason: "Stop loss" });
    expect(noTrades.tradeCount).toBe(0);
    expect(noTrades.winRate).toBeNull();
    expect(noTrades.drawdown).toBeNull();
  });
});

function computeFilters() {
  return { botIds: null, status: "All", exchange: "All", market: "All", pair: "All", direction: "All", exitReason: "All" };
}

describe("portfolio rules", () => {
  it("validates name, description and mode (BR-15)", () => {
    const ctx = { portfolios: [portfolio], owner: "bogdan" };
    expect(validatePortfolioFields({ name: "x".repeat(64), mode: "Live" }, ctx)).toEqual({});
    expect(validatePortfolioFields({ name: "x".repeat(65), mode: "Live" }, ctx).name).toBe(PORTFOLIO_TEXT.nameTooLong);
    expect(validatePortfolioFields({ name: "  live btc ", mode: "Live" }, ctx).name).toBe(PORTFOLIO_TEXT.nameTaken);
    expect(validatePortfolioFields({ name: "live btc", mode: "Live" }, { ...ctx, owner: "anna" })).toEqual({});
    expect(validatePortfolioFields({ name: "New", mode: "" }, ctx).mode).toBe(PORTFOLIO_TEXT.modeRequired);
    expect(validatePortfolioFields({ name: "New", mode: "Live", description: "d".repeat(501) }, ctx).description).toBe(PORTFOLIO_TEXT.descriptionTooLong);
  });

  it("limits a user to 20 portfolios and a portfolio to 50 bots (BR-14)", () => {
    const many = Array.from({ length: 19 }, (_, index) => ({ id: `p${index}`, owner: "bogdan" }));
    expect(canCreatePortfolio(many, "bogdan")).toBe(true);
    expect(canCreatePortfolio([...many, { id: "p19", owner: "bogdan" }], "bogdan")).toBe(false);
    const bots = Array.from({ length: 51 }, (_, index) => ({ ...botA, id: `bot${index}` }));
    const full = { ...portfolio, botIds: bots.slice(0, 49).map((bot) => bot.id) };
    expect(validateAddBots({ portfolio: full, botIds: ["bot49"], bots, viewer: owner })).toBeNull();
    expect(validateAddBots({ portfolio: full, botIds: ["bot49", "bot50"], bots, viewer: owner })).toBe(PORTFOLIO_TEXT.tooManyBots);
  });

  it("checks mode, currency and duplicates (BR-2, BR-3, BR-4)", () => {
    const dry = { ...botA, id: "dry", mode: "Dryrun" };
    const usdc = { ...botA, id: "usdc", source: source("DOGE/USDC", "binance", "spot") };
    expect(botCurrency(botB)).toBe("USDT");
    expect(candidateBotsFor(portfolio, [botA, dry]).map((bot) => bot.id)).toEqual(["a"]);
    expect(validateAddBots({ portfolio, botIds: ["a"], bots: [botA], viewer: owner })).toBe(PORTFOLIO_TEXT.alreadyIn);
    expect(validateAddBots({ portfolio, botIds: ["usdc"], bots: [usdc], viewer: owner })).toBe(PORTFOLIO_TEXT.currencyDiffers("USDT"));
    const empty = { ...portfolio, botIds: [], currency: null };
    expect(validateAddBots({ portfolio: empty, botIds: ["a", "usdc"], bots: [botA, usdc], viewer: owner })).toBe(PORTFOLIO_TEXT.currencyDiffers("USDT"));
  });

  it("lets the owner and admin manage, other quants nothing (BR-17)", () => {
    expect(canManagePortfolio(portfolio, owner)).toBe(true);
    expect(canManagePortfolio(portfolio, admin)).toBe(true);
    expect(canManagePortfolio(portfolio, otherQuant)).toBe(false);
    const extra = { ...botA, id: "c", owner: "anna" };
    expect(validateAddBots({ portfolio, botIds: ["c"], bots: [extra], viewer: otherQuant })).toBe(PORTFOLIO_TEXT.noAccess);
  });

  it("keeps all bots of a portfolio with one owner, for admin and owner alike", () => {
    const ownerBot = { ...botA, id: "own" };
    const strangerBot = { ...botA, id: "stranger", owner: "anna" };
    const pf = { ...portfolio, botIds: [] };
    expect(candidateBotsFor(pf, [ownerBot, strangerBot]).map((bot) => bot.id)).toEqual(["own"]);
    expect(validateAddBots({ portfolio: pf, botIds: ["own"], bots: [ownerBot, strangerBot], viewer: admin })).toBeNull();
    expect(validateAddBots({ portfolio: pf, botIds: ["stranger"], bots: [ownerBot, strangerBot], viewer: admin })).toBe(PORTFOLIO_TEXT.otherOwner("bogdan"));
    expect(validateAddBots({ portfolio: pf, botIds: ["stranger"], bots: [ownerBot, strangerBot], viewer: owner })).toBe(PORTFOLIO_TEXT.otherOwner("bogdan"));
    expect(portfolioChoicesForBot(strangerBot, [pf], owner)).toEqual([]);
  });

  it("finds portfolios that contain every selected bot (FR-4)", () => {
    const list = [
      { id: "1", mode: "Live", owner: "bogdan", botIds: ["a", "b"] },
      { id: "2", mode: "Live", owner: "bogdan", botIds: ["a"] },
      { id: "3", mode: "Dryrun", owner: "anna", botIds: [] },
    ];
    const ids = (filters) => filterPortfolios(list, filters).map((item) => item.id);
    expect(ids({})).toEqual(["1", "2", "3"]);
    expect(ids({ botIds: ["a"] })).toEqual(["1", "2"]);
    expect(ids({ botIds: ["a", "b"] })).toEqual(["1"]);
    expect(ids({ botIds: ["a"], mode: "Dryrun" })).toEqual([]);
    const unused = { ...botA, id: "unused", name: "Unused" };
    const options = portfolioBotOptions(list, [botA, unused], [{ ...botB, deletedAt: "2026-12-05T00:00:00Z" }]);
    expect(options.map((option) => [option.id, option.deleted])).toEqual([["a", false], ["b", true]]);
  });

  it("demo portfolios contain only their owner's bots", () => {
    const bots = new Map([...INITIAL_BOTS, ...PORTFOLIO_DEMO_BOTS, ...PORTFOLIO_DEMO_DELETED_BOTS].map((bot) => [bot.id, bot]));
    INITIAL_PORTFOLIOS.forEach((item) => item.botIds.forEach((id) => expect(bots.get(id)?.owner, `${item.id}/${id}`).toBe(item.owner)));
  });

  it("offers only the viewer's portfolios of the bot's mode on the bot page (FR-15)", () => {
    const dryPortfolio = { ...portfolio, id: "d", mode: "Dryrun", botIds: [] };
    const annaPortfolio = { ...portfolio, id: "x", owner: "anna", botIds: [] };
    const choices = portfolioChoicesForBot(botA, [portfolio, dryPortfolio, annaPortfolio], owner);
    expect(choices.map((choice) => [choice.portfolio.id, choice.reason])).toEqual([["p", PORTFOLIO_TEXT.alreadyIn]]);
  });
});
