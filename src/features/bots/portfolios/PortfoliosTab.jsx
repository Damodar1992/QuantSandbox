import React, { useMemo } from "react";
import { MoreHorizontal } from "lucide-react";
import { AppBadge } from "@/components/common/AppBadge";
import { AppButton } from "@/components/common/AppButton";
import { AppSelect } from "@/components/common/AppSelect";
import { EyeIcon } from "@/components/common/Icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cx, ui } from "@/constants/ui";
import { ModeBadge } from "../BotDetails";
import { DataTable, EmptyCell, FilterBar } from "../botsUi";
import { money, pnlTone } from "../botsDisplay";
import { PortfolioBotFilter } from "./PortfolioBotFilter";
import {
  PORTFOLIO_TEXT,
  canManagePortfolio,
  computePortfolioStats,
  filterPortfolios,
  isAdminViewer,
  pct2,
  portfolioBotOptions,
  resolveMembers,
  sortPortfolioRows,
  statusSummary,
  visiblePortfolios,
} from "./portfolioModel";

function DataBadge({ stats }) {
  if (stats.dataState === "Empty") return <AppBadge variant="muted">Empty</AppBadge>;
  if (stats.dataState === "Error") return <AppBadge variant="failed">No data</AppBadge>;
  if (stats.dataState === "Partial") return <AppBadge variant="warning">PARTIAL · {stats.missing.length} {stats.missing.length === 1 ? "bot" : "bots"}</AppBadge>;
  return <AppBadge variant="completed">Complete</AppBadge>;
}

/** FR-4 list, FR-20 admin view. */
export function PortfoliosTab({ model, viewer, list, onListChange, canCreate, onCreate, onOpen, onEdit, onDelete, onAddBots }) {
  const admin = isAdminViewer(viewer);
  const visible = useMemo(() => visiblePortfolios(model.portfolios, viewer), [model.portfolios, viewer]);
  const botOptions = useMemo(() => portfolioBotOptions(visible, model.bots, model.deletedBots), [visible, model.bots, model.deletedBots]);
  // A selected bot may have left every visible portfolio since; ignore it instead of filtering by something not shown.
  const botIds = useMemo(() => list.botIds.filter((id) => botOptions.some((option) => option.id === id)), [list.botIds, botOptions]);
  const owner = admin ? list.owner : "All";
  const rows = useMemo(() => {
    const filtered = filterPortfolios(visible, { mode: list.mode, owner, botIds });
    return sortPortfolioRows(filtered.map((portfolio) => ({
      portfolio,
      stats: computePortfolioStats(resolveMembers(portfolio, model.bots, model.deletedBots, model.statsUnavailable)),
    })), list.sort);
  }, [visible, model.bots, model.deletedBots, model.statsUnavailable, list.mode, list.sort, owner, botIds]);
  const filtersOn = list.mode !== "All" || owner !== "All" || botIds.length > 0;
  const owners = [...new Set(visible.map((portfolio) => portfolio.owner))].sort();
  const headers = ["Portfolio", "Mode / currency", "Bots", "Capital", "P&L", "Max drawdown", "Data", ...(admin ? ["Owner"] : []), "Actions"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-[12px] text-muted-foreground">
          {admin
            ? "Portfolios of all users. You can open, change and delete any of them; a portfolio holds only its owner’s bots."
            : "Your groups of bots with combined statistics. Each portfolio is Live or Dry-run, chosen when it is created. Only you and admins see them."}
        </p>
        <div className="flex flex-col items-end gap-1">
          <AppButton variant="default" disabled={!canCreate} onClick={onCreate}>+ Create portfolio</AppButton>
          {!canCreate ? <span className="text-[11px] text-amber-200">{PORTFOLIO_TEXT.portfolioLimit}</span> : null}
        </div>
      </div>

      <section className={cx(ui.radius, ui.panel, "overflow-hidden")} aria-label="Portfolios">
        <FilterBar
          countLabel={`${rows.length} of ${visible.length} portfolios`}
          action={<AppButton size="sm" disabled={!filtersOn} onClick={() => onListChange({ mode: "All", owner: "All", botIds: [] })}>Clear filters</AppButton>}
        >
          <AppSelect label="Mode" value={list.mode} onValueChange={(mode) => onListChange({ mode })} options={[{ value: "All", label: "All modes" }, { value: "Live", label: "Live" }, { value: "Dryrun", label: "Dry-run" }]} className="w-[120px]" triggerClassName="h-8 text-[12px]" aria-label="Filter portfolios by mode" />
          {admin ? (
            <AppSelect label="Owner" value={list.owner} onValueChange={(owner) => onListChange({ owner })} options={[{ value: "All", label: "All owners" }, ...owners.map((owner) => ({ value: owner, label: owner }))]} className="w-[130px]" triggerClassName="h-8 text-[12px]" aria-label="Filter portfolios by owner" />
          ) : null}
          <PortfolioBotFilter options={botOptions} value={botIds} onChange={(next) => onListChange({ botIds: next })} showOwner={admin} />
          <AppSelect label="Sort" value={list.sort} onValueChange={(sort) => onListChange({ sort })} options={[{ value: "updated", label: "Recently updated" }, { value: "pnl", label: "P&L high to low" }, { value: "return", label: "Return high to low" }, { value: "name", label: "Name A–Z" }]} className="w-44" triggerClassName="h-8 text-[12px]" aria-label="Sort portfolios" />
        </FilterBar>

        <DataTable className="min-w-[1100px]" headers={headers} rightAligned={["Capital", "P&L", "Max drawdown"]}>
          {!visible.length ? (
            <EmptyCell columns={headers.length}>
              <div className="flex flex-col items-center gap-3">
                <span>No portfolios yet. Create a portfolio to see combined statistics for a group of bots.</span>
                {canCreate ? <AppButton variant="default" onClick={onCreate}>+ Create portfolio</AppButton> : null}
              </div>
            </EmptyCell>
          ) : null}
          {visible.length && !rows.length ? <EmptyCell columns={headers.length}>{botIds.length > 1 ? "No portfolio contains all the selected bots." : "No portfolios match the current filters."}</EmptyCell> : null}
          {rows.map(({ portfolio, stats }) => {
            const empty = stats.dataState === "Empty";
            const manage = canManagePortfolio(portfolio, viewer);
            return (
              <tr key={portfolio.id} className="border-b border-border">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <AppButton size="icon" className="h-8 w-8 shrink-0" title="Open portfolio" aria-label={`View ${portfolio.name}`} onClick={() => onOpen(portfolio.id)}>
                      <EyeIcon />
                    </AppButton>
                    <div className="min-w-0">
                      <AppButton variant="link" className="h-auto p-0 text-left font-medium text-violet-200" onClick={() => onOpen(portfolio.id)}>{portfolio.name}</AppButton>
                      <div className="mt-0.5 max-w-72 truncate text-[11px] text-muted-foreground">{portfolio.description || "—"}</div>
                    </div>
                  </div>
                </td>
                <td className="px-2 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <ModeBadge mode={portfolio.mode} />
                    <span className="text-[11px] text-muted-foreground">
                      {portfolio.currency ? `${portfolio.currency}${portfolio.mode === "Dryrun" ? " · simulated" : ""}` : "Currency: set by first bot"}
                    </span>
                  </div>
                </td>
                <td className="px-2 py-3">
                  <div className="font-medium tabular-nums">{stats.memberCount}</div>
                  <div className="text-[11px] text-muted-foreground">{empty ? "—" : statusSummary(stats.statusCounts)}</div>
                </td>
                <td className="px-2 py-3 text-right tabular-nums">{empty || stats.dataState === "Error" ? "—" : money(stats.capital)}</td>
                <td className="px-2 py-3 text-right tabular-nums">
                  {empty || stats.dataState === "Error" ? "—" : (
                    <>
                      <div className={cx("font-medium", pnlTone(stats.pnl))}>{money(stats.pnl, true)}</div>
                      <div className={cx("text-[11px]", pnlTone(stats.returnPct))}>{pct2(stats.returnPct, true)}</div>
                    </>
                  )}
                </td>
                <td className="px-2 py-3 text-right tabular-nums">
                  {stats.drawdown ? (
                    <>
                      <div>{money(stats.drawdown.amount)}</div>
                      <div className="text-[11px] text-muted-foreground">{pct2(stats.drawdown.pct)}</div>
                    </>
                  ) : "—"}
                </td>
                <td className="px-2 py-3"><DataBadge stats={stats} /></td>
                {admin ? <td className="px-2 py-3">{portfolio.owner}</td> : null}
                <td className="sticky right-0 z-10 border-l border-[rgba(60,40,80,0.35)] bg-[#170f29] px-2 py-3">
                  <div className="flex items-center gap-1">
                    {empty && manage
                      ? <AppButton size="sm" variant="default" onClick={() => onAddBots(portfolio.id)}>Add bots</AppButton>
                      : <AppButton size="sm" onClick={() => onOpen(portfolio.id)}>Open</AppButton>}
                    {manage ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <AppButton size="icon-sm" variant="ghost" aria-label={`More actions for ${portfolio.name}`}><MoreHorizontal aria-hidden /></AppButton>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-[160px]">
                          <DropdownMenuItem onSelect={() => onEdit(portfolio.id)}>Edit</DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => onDelete(portfolio.id)} className="text-red-300">Delete portfolio</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>
      <p className={cx("text-[11px]", ui.textSubtle)}>
        Capital = sum of the bots’ Capital (budget, not exchange balance). P&L = closed trades, whole bot history. Dry-run results are simulated.
      </p>
    </div>
  );
}
