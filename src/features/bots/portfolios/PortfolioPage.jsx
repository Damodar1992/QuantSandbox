import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AppBadge } from "@/components/common/AppBadge";
import { AppButton } from "@/components/common/AppButton";
import { AppSelect } from "@/components/common/AppSelect";
import { EyeIcon } from "@/components/common/Icons";
import { CheckboxMultiSelect } from "@/components/common/CheckboxMultiSelect";
import { BtInfoTooltip } from "@/features/backtesting/components/BtInfoTooltip";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cx, ui } from "@/constants/ui";
import { ModeBadge } from "../BotDetails";
import { Status } from "../botsUi";
import { money, pnlTone, formatExchangeLabel } from "../botsDisplay";
import { PortfolioCurveChart } from "./PortfolioCurveChart";
import { PortfolioPeriodsChart } from "./PortfolioPeriodsChart";
import {
  DEFAULT_PORTFOLIO_FILTERS,
  MODE_LABEL,
  PORTFOLIO_TEXT,
  canManagePortfolio,
  canViewPortfolio,
  computePortfolioStats,
  filtersActive,
  pct2,
  periodRows,
  portfolioFilterOptions,
  resolveMembers,
  statusSummary,
} from "./portfolioModel";

const PANEL = cx(ui.radius, ui.panel);
const CARD = cx(ui.radius, "border border-[rgba(60,40,80,0.35)] bg-[#120b20] p-3");

const TIPS = {
  capital: "Sum of the bots’ Capital (their budget), not the exchange balance.",
  pnl: "Closed trades over the whole history of each bot.",
  return: "P&L ÷ portfolio capital.",
  drawdown: "Largest fall of the combined curve from its peak.",
  share: "Bot P&L ÷ portfolio P&L.",
  closedTrades: "W = profit, L = loss, BE = exactly zero.",
  profitFactor: "Total profit of winning trades ÷ total loss of losing trades, all bots together.",
  currentDrawdown: "How far the combined curve is below its peak now. 0 means it is at the peak.",
  expectancy: "P&L ÷ closed trades.",
  costs: "Entry and exit fees minus funding, closed trades. Already included in P&L. Funding: + received, − paid.",
  openTrades: "Committed: own funds in open trades (margin, without leverage). Unrealized: not included in P&L, Return or drawdown.",
};

/** W / L, plus BE only when there are breakeven trades (FR-7, FR-10). */
function WinLoss({ wins, losses, breakeven, units = false }) {
  return (
    <>
      <span className="text-green-400">{wins}{units ? " W" : ""}</span> / <span className="text-red-400">{losses}{units ? " L" : ""}</span>
      {breakeven ? <> / <span className="text-muted-foreground">{breakeven} BE</span></> : null}
    </>
  );
}

function Metric({ label, tip, value, tone, children }) {
  return (
    <div className={CARD}>
      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#9b8ec4]">
        {label}{tip ? <BtInfoTooltip label={label} text={tip} /> : null}
      </div>
      <div className={cx("mt-1.5 text-[18px] font-semibold tabular-nums", tone || "text-[#faf7fd]")}>{value}</div>
      {children ? <div className="mt-1 text-[11px] text-muted-foreground">{children}</div> : null}
    </div>
  );
}

function StateMessage({ title, children, action }) {
  return (
    <div className={cx(PANEL, "flex flex-col items-center gap-3 px-6 py-14 text-center text-[12px]")}>
      <p className="text-[13px] text-foreground">{title}</p>
      {children ? <p className="max-w-md text-muted-foreground">{children}</p> : null}
      {action}
    </div>
  );
}

const amountIn = (value, currency, signed = false) => (value == null ? "—" : `${money(value, signed)} ${currency || ""}`.trim());

export function PortfolioPage({
  portfolio, model, viewer, view, onViewChange, onBack, onOpenBot,
  onEdit, onDelete, onAddBots, onRemoveBot, onRetry,
}) {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setLoading(false), 450);
    return () => clearTimeout(timer);
  }, [portfolio?.id]);

  const members = useMemo(
    () => resolveMembers(portfolio, model.bots, model.deletedBots, model.statsUnavailable),
    [portfolio, model.bots, model.deletedBots, model.statsUnavailable],
  );
  const filters = view.filters;
  const stats = useMemo(() => computePortfolioStats(members, filters), [members, filters]);
  const options = useMemo(() => portfolioFilterOptions(members), [members]);
  const periods = useMemo(() => periodRows(stats.trades, view.period), [stats.trades, view.period]);

  if (!portfolio) {
    return <StateMessage title={PORTFOLIO_TEXT.notFound} action={<AppButton onClick={onBack}>Back to Portfolios</AppButton>} />;
  }
  if (!canViewPortfolio(portfolio, viewer)) {
    return <StateMessage title={PORTFOLIO_TEXT.noAccess} action={<AppButton onClick={onBack}>Back to Portfolios</AppButton>} />;
  }

  const canManage = canManagePortfolio(portfolio, viewer);
  const currency = portfolio.currency;
  const retrying = stats.missing.some((member) => model.statsRetrying.includes(member.bot.id));
  const setFilter = (key, value) => onViewChange({ filters: { ...filters, [key]: value } });
  const selectOptions = (values, allLabel, format = (value) => value) => [
    { value: "All", label: allLabel },
    ...values.map((value) => ({ value, label: format(value) })),
  ];
  const noResults = stats.dataState !== "Error" && stats.memberCount > 0 && stats.tradeCount === 0 && filtersActive(filters);
  const missingNames = stats.missing.map((member) => member.bot.name);

  const sortedBreakdown = [...stats.breakdown].sort((a, b) => {
    if (a.noData !== b.noData) return a.noData ? 1 : -1;
    if (view.botSort === "name") return a.member.bot.name.localeCompare(b.member.bot.name);
    return (b.pnl ?? -Infinity) - (a.pnl ?? -Infinity);
  });

  return (
    <section className="space-y-4" aria-label={`Portfolio ${portfolio.name}`}>
      <AppButton variant="ghost" onClick={onBack}>← Portfolios</AppButton>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-semibold text-[#faf7fd]">{portfolio.name}</h2>
            <ModeBadge mode={portfolio.mode} />
            <AppBadge variant="muted">{currency || "Currency: set by first bot"}</AppBadge>
          </div>
          <p className="mt-1 text-[12px] text-muted-foreground">
            {[portfolio.description, `${stats.memberCount} ${stats.memberCount === 1 ? "bot" : "bots"}`, `owner ${portfolio.owner}`, "mode set at creation", "visible to the owner and admins"].filter(Boolean).join(" · ")}
          </p>
        </div>
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            <AppButton onClick={onEdit}>Edit</AppButton>
            <AppButton variant="destructive" onClick={onDelete}>Delete portfolio</AppButton>
            <AppButton variant="default" onClick={onAddBots}>+ Add bots</AppButton>
          </div>
        ) : null}
      </div>

      {portfolio.mode === "Dryrun" ? (
        <p className="rounded-md border border-violet-500/30 bg-violet-500/10 px-3 py-2 text-[12px] text-violet-200">{PORTFOLIO_TEXT.simulated}</p>
      ) : null}

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading portfolio statistics">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 12 }, (_, index) => <div key={index} className={cx(CARD, "h-[86px] animate-pulse")} />)}</div>
          <div className={cx(PANEL, "h-64 animate-pulse")} />
        </div>
      ) : stats.dataState === "Empty" ? (
        <StateMessage
          title="No bots in this portfolio yet."
          action={canManage ? <AppButton variant="default" onClick={onAddBots}>+ Add bots</AppButton> : null}
        >
          Add {MODE_LABEL[portfolio.mode]} bots from this page or with Add to portfolio on a bot’s page.
        </StateMessage>
      ) : stats.dataState === "Error" ? (
        <StateMessage title={PORTFOLIO_TEXT.loadError} action={<AppButton disabled={retrying} onClick={onRetry}>{retrying ? "Retrying…" : "Retry"}</AppButton>} />
      ) : (
        <>
          {stats.dataState === "Partial" ? (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-[12px] text-amber-100">
              <AppBadge variant="warning">PARTIAL</AppBadge>
              <span className="min-w-0 flex-1">
                Statistics cover {stats.memberCount - stats.missing.length} of {stats.memberCount} bots. No data received for{" "}
                <strong>{missingNames.join(", ")}</strong>; {missingNames.length === 1 ? "it is" : "they are"} left out of every total below.
              </span>
              <AppButton size="sm" disabled={retrying} onClick={onRetry}>{retrying ? "Retrying…" : "Retry"}</AppButton>
            </div>
          ) : null}

          <div className={cx(PANEL, "space-y-3 px-4 py-3")}>
            <div className="flex flex-wrap items-end gap-2">
              <CheckboxMultiSelect
                label="Bots"
                options={options.bots}
                value={filters.botIds ?? options.bots.map((option) => option.value)}
                onChange={(next) => setFilter("botIds", next.length === options.bots.length ? null : next)}
                showClear={false}
                formatSummary={(value) => (value.length === options.bots.length ? `All ${value.length} bots` : `${value.length} of ${options.bots.length} bots`)}
                triggerClassName="h-8 w-40 border-border bg-background text-[12px]"
              />
              <AppSelect label="Status" value={filters.status} onValueChange={(value) => setFilter("status", value)} options={selectOptions(options.statuses, "All")} className="w-[130px]" triggerClassName="h-8 text-[12px]" aria-label="Filter by bot status" />
              <AppSelect label="Exchange" value={filters.exchange} onValueChange={(value) => setFilter("exchange", value)} options={selectOptions(options.exchanges, "All", formatExchangeLabel)} className="w-[120px]" triggerClassName="h-8 text-[12px]" aria-label="Filter by exchange" />
              <AppSelect label="Market" value={filters.market} onValueChange={(value) => setFilter("market", value)} options={selectOptions(options.markets, "All", formatExchangeLabel)} className="w-[110px]" triggerClassName="h-8 text-[12px]" aria-label="Filter by market" />
              <AppSelect label="Pair" value={filters.pair} onValueChange={(value) => setFilter("pair", value)} options={selectOptions(options.pairs, "All pairs")} className="w-[150px]" triggerClassName="h-8 text-[12px]" aria-label="Filter by pair" />
              <AppSelect label="Direction" value={filters.direction} onValueChange={(value) => setFilter("direction", value)} options={selectOptions(options.directions, "All")} className="w-[110px]" triggerClassName="h-8 text-[12px]" aria-label="Filter by direction" />
              <AppSelect label="Exit reason" value={filters.exitReason} onValueChange={(value) => setFilter("exitReason", value)} options={selectOptions(options.exitReasons, "All")} className="w-[140px]" triggerClassName="h-8 text-[12px]" aria-label="Filter by exit reason" />
              <AppButton size="sm" className="mb-0.5" disabled={!filtersActive(filters)} onClick={() => onViewChange({ filters: DEFAULT_PORTFOLIO_FILTERS })}>Clear filters</AppButton>
            </div>
            <p className="text-[11px] text-muted-foreground">{PORTFOLIO_TEXT.filtersHint}</p>
          </div>

          {noResults ? (
            <p role="status" className="rounded-md border border-border bg-secondary/40 px-3 py-2 text-[12px] text-muted-foreground">{PORTFOLIO_TEXT.noTrades}</p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Portfolio capital" tip={TIPS.capital} value={amountIn(stats.capital, currency)}>
              Sum of {stats.breakdown.filter((row) => !row.noData).length} bots’ Capital
            </Metric>
            <Metric label="P&L · closed trades" tip={TIPS.pnl} value={amountIn(stats.pnl, currency, true)} tone={pnlTone(stats.pnl)}>Whole bot history</Metric>
            <Metric label="Return" tip={TIPS.return} value={pct2(stats.returnPct, true)} tone={pnlTone(stats.returnPct)}>P&L ÷ portfolio capital</Metric>
            <Metric label="Max drawdown" tip={TIPS.drawdown} value={stats.drawdown ? `${money(stats.drawdown.amount)} · ${pct2(stats.drawdown.pct)}` : "—"}>Combined curve of all bots</Metric>
            <Metric label="Closed trades" tip={TIPS.closedTrades} value={stats.tradeCount}>
              <WinLoss wins={stats.wins} losses={stats.losses} breakeven={stats.breakeven} units />
            </Metric>
            <Metric label="Winrate" value={pct2(stats.winRate)}>Profitable ÷ closed trades</Metric>
            <Metric label="Profit factor" tip={TIPS.profitFactor} value={stats.profitFactor.noLosses ? "No losses" : stats.profitFactor.value == null ? "—" : money(stats.profitFactor.value)}>Total profit ÷ total loss</Metric>
            <Metric label="Current drawdown" tip={TIPS.currentDrawdown} value={stats.currentDrawdown ? `${money(stats.currentDrawdown.amount)} · ${pct2(stats.currentDrawdown.pct)}` : "—"}>
              {!stats.currentDrawdown ? "No closed trades" : stats.currentDrawdown.amount > 0 ? "Below the peak now" : "At the peak"}
            </Metric>
            <Metric label="Expectancy per trade" tip={TIPS.expectancy} value={amountIn(stats.expectancy, currency, true)} tone={stats.expectancy == null ? undefined : pnlTone(stats.expectancy)}>P&L ÷ closed trades</Metric>
            <Metric label="Fees + funding" tip={TIPS.costs} value={amountIn(stats.costs?.total, currency)}>
              {stats.costs ? <>Entry {money(stats.costs.entry)} · Exit {money(stats.costs.exit)} · Funding {money(stats.costs.funding, true)}</> : "No fee data"}
              <div>Already in P&L</div>
            </Metric>
            <Metric label="Open trades" tip={TIPS.openTrades} value={stats.openTrades}>
              Committed <span className="text-foreground">{stats.committed == null ? "No data" : money(stats.committed)}</span>
              <div>Unrealized <span className={pnlTone(stats.unrealized)}>{stats.unrealized == null ? "No data" : money(stats.unrealized, true)}</span>, not in P&L</div>
            </Metric>
            <Metric label="Bots" value={stats.memberCount}>
              {statusSummary(stats.statusCounts)}{stats.missing.length ? ` · ${stats.missing.length} no data` : ""}
            </Metric>
          </div>

          <div className={cx(PANEL, "p-4")}>
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[13px] font-medium text-[#faf7fd]">Cumulative profit · all bots</h3>
              <span className="text-[11px] text-muted-foreground">Closed trades ordered by close time · {currency}</span>
            </div>
            <PortfolioCurveChart curve={stats.curve} drawdownRange={stats.drawdownRange} drawdown={stats.drawdown} currency={currency} />
          </div>

          <div className={cx(PANEL, "p-4")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[13px] font-medium text-[#faf7fd]">P&L by period</h3>
              <div className="flex gap-1" role="group" aria-label="Period unit">
                {[["days", "Day"], ["weeks", "Week"], ["months", "Month"]].map(([value, label]) => (
                  <AppButton key={value} size="sm" variant={view.period === value ? "default" : "outline"} aria-pressed={view.period === value} onClick={() => onViewChange({ period: value })}>{label}</AppButton>
                ))}
              </div>
            </div>
            <div className="mt-3"><PortfolioPeriodsChart rows={periods} unit={view.period} currency={currency} /></div>
            <p className="mt-2 text-[11px] text-muted-foreground">Sum of trades closed in each period, all bots in the filter · {currency}. UTC, weeks start Monday.</p>
            {periods.length ? (
              <Collapsible className="mt-3 border-t border-border pt-2">
                <CollapsibleTrigger asChild>
                  <AppButton variant="ghost" className="group w-full justify-between"><span>Period details</span><ChevronDown aria-hidden className="size-3.5 transition-transform group-data-[state=open]:rotate-180" /></AppButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <div className="mt-3 max-h-72 overflow-auto">
                    <table className="w-full text-[12px]">
                      <thead className="sticky top-0 bg-[#1f1f1f] text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">Period · UTC</th>
                          <th className="px-3 py-2 text-right font-medium">Trades</th>
                          <th className="px-3 py-2 text-right font-medium">P&L · {currency}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {periods.map((row) => (
                          <tr key={row.at} className="border-b border-border">
                            <td className="px-3 py-2">{row.label}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{row.trades}</td>
                            <td className={cx("px-3 py-2 text-right tabular-nums", pnlTone(row.pnl))}>{money(row.pnl, true)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CollapsibleContent>
              </Collapsible>
            ) : null}
          </div>

          <div className={cx(PANEL, "overflow-hidden")}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <h3 className="text-[13px] font-medium text-[#faf7fd]">Bots in this portfolio</h3>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">Share = bot P&L ÷ portfolio P&L</p>
              </div>
              <AppSelect value={view.botSort} onValueChange={(value) => onViewChange({ botSort: value })} options={[{ value: "pnl", label: "P&L high to low" }, { value: "name", label: "Name A–Z" }]} className="w-40" triggerClassName="h-8 text-[12px]" aria-label="Sort bots in this portfolio" />
            </div>
            <div className="overflow-auto">
              <table className="w-full min-w-[1000px] border-collapse text-[12px]">
                <thead className="bg-[#1f1f1f] text-left text-muted-foreground">
                  <tr>
                    {["Bot", "Status", "Capital", "Closed P&L", "Share", "Trades · W / L", "Max DD", "Actions"].map((label, index) => (
                      <th key={label} className={cx("border-b border-[#303030] py-3 font-medium", index ? "px-2" : "px-4", ["Capital", "Closed P&L", "Share", "Max DD"].includes(label) && "text-right")}>{label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedBreakdown.map((row) => {
                    const { bot, status } = row.member;
                    const params = bot.source?.params || {};
                    const deleted = status === "Deleted";
                    return (
                      <tr key={bot.id} className={cx("border-b border-border", row.noData && "bg-amber-500/5")}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <AppButton size="icon" className="h-8 w-8 shrink-0" disabled={deleted} title={deleted ? "Deleted bot has no page" : "Open bot"} aria-label={deleted ? `${bot.name} is deleted` : `View ${bot.name}`} onClick={() => onOpenBot(bot.id)}>
                              <EyeIcon />
                            </AppButton>
                            <div className="min-w-0">
                              {deleted ? <span className="font-medium text-foreground">{bot.name}</span> : (
                                <AppButton variant="link" className="h-auto p-0 font-medium text-violet-200" onClick={() => onOpenBot(bot.id)}>{bot.name}</AppButton>
                              )}
                              <div className="text-[11px] text-muted-foreground">
                                {params.pair} · {params.timeframe} · {deleted ? "history still counted" : `${formatExchangeLabel(params.exchange)} ${params.mode}`}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5"><Status value={status} /></td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{money(bot.capital)}</td>
                        {row.noData ? (
                          <>
                            <td colSpan={4} className="px-2 py-2.5 text-amber-200">No data · not in totals</td>
                          </>
                        ) : (
                          <>
                            <td className="px-2 py-2.5 text-right tabular-nums">
                              <div className={pnlTone(row.pnl)}>{money(row.pnl, true)}</div>
                              <div className={cx("text-[11px]", pnlTone(row.pnlPct))}>{pct2(row.pnlPct, true)}</div>
                            </td>
                            <td className="px-2 py-2.5 text-right tabular-nums">{pct2(row.share)}</td>
                            <td className="px-2 py-2.5 tabular-nums">{row.trades.length} · <WinLoss wins={row.wins} losses={row.losses} breakeven={row.breakeven} /></td>
                            <td className="px-2 py-2.5 text-right tabular-nums">{row.drawdown ? money(row.drawdown.amount) : "—"}</td>
                          </>
                        )}
                        <td className="px-2 py-2.5">
                          <div className="flex gap-1">
                            {row.noData ? <AppButton size="sm" disabled={retrying} onClick={onRetry}>{retrying ? "Retrying…" : "Retry"}</AppButton> : null}
                            {canManage ? <AppButton size="sm" variant="ghost" onClick={() => onRemoveBot(bot.id)} aria-label={`Remove ${bot.name} from portfolio`}>Remove</AppButton> : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!sortedBreakdown.length ? <tr><td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">No bots match the current filters.</td></tr> : null}
                </tbody>
                {sortedBreakdown.some((row) => !row.noData) ? (
                  <tfoot>
                    <tr className="bg-secondary/40 font-medium">
                      <td className="px-4 py-2.5" colSpan={2}>Total · {stats.breakdown.filter((row) => !row.noData).length} of {stats.memberCount} bots</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{money(stats.capital)}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">
                        <div className={pnlTone(stats.pnl)}>{money(stats.pnl, true)}</div>
                        <div className={cx("text-[11px]", pnlTone(stats.returnPct))}>{pct2(stats.returnPct, true)}</div>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{stats.pnl !== 0 ? "100.00%" : "—"}</td>
                      <td className="px-2 py-2.5 tabular-nums">{stats.tradeCount} · <WinLoss wins={stats.wins} losses={stats.losses} breakeven={stats.breakeven} /></td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{stats.drawdown ? money(stats.drawdown.amount) : "—"}</td>
                      <td />
                    </tr>
                  </tfoot>
                ) : null}
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
