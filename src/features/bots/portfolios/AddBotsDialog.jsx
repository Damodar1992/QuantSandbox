import React, { useMemo, useState } from "react";
import { AppButton } from "@/components/common/AppButton";
import { AppDialog } from "@/components/common/AppDialog";
import { AppInput } from "@/components/common/AppInput";
import { AppSelect } from "@/components/common/AppSelect";
import { Checkbox } from "@/components/ui/checkbox";
import { cx } from "@/constants/ui";
import { Status } from "../botsUi";
import { formatExchangeLabel } from "../botsDisplay";
import {
  MODE_LABEL,
  PORTFOLIO_LIMITS,
  PORTFOLIO_TEXT,
  botAddBlocker,
  botCurrency,
  candidateBotsFor,
  isPortfolioOwner,
} from "./portfolioModel";

const unique = (items) => [...new Set(items.filter(Boolean))].sort();

/** Add bots window on the portfolio page: one or several bots of the portfolio mode (FR-5, FR-18). */
export function AddBotsDialog({ portfolio, bots, viewer, onClose, onAdd }) {
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [error, setError] = useState("");

  const candidates = useMemo(() => candidateBotsFor(portfolio, bots), [portfolio, bots]);
  const firstSelected = candidates.find((bot) => bot.id === selected[0]);
  const currency = portfolio.currency || (firstSelected ? botCurrency(firstSelected) : null);
  const othersPortfolio = !isPortfolioOwner(portfolio, viewer);

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return candidates
      .filter((bot) => (!query || [bot.name, bot.id, bot.source?.params?.pair].join(" ").toLowerCase().includes(query))
        && (status === "All" || bot.status === status))
      .map((bot) => ({ bot, blocker: selected.includes(bot.id) ? null : botAddBlocker(bot, portfolio, currency) }));
  }, [candidates, search, status, selected, portfolio, currency]);

  const fitting = rows.filter((row) => !row.blocker);
  const blockedCount = candidates.filter((bot) => !selected.includes(bot.id) && botAddBlocker(bot, portfolio, currency)).length;
  const room = PORTFOLIO_LIMITS.botsPerPortfolio - portfolio.botIds.length;

  const toggle = (id) => {
    setError("");
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const selectAllThatFit = () => {
    setError("");
    // With no currency yet, the first fitting bot fixes it; only bots in that currency are selected.
    const base = currency || (fitting[0] ? botCurrency(fitting[0].bot) : null);
    const ids = fitting.filter((row) => !base || botCurrency(row.bot) === base).map((row) => row.bot.id);
    setSelected((prev) => [...new Set([...prev, ...ids])]);
  };

  const add = () => {
    if (selected.length > room) {
      setError(PORTFOLIO_TEXT.tooManyBots);
      return;
    }
    const result = onAdd(selected);
    if (result) setError(result);
  };

  return (
    <AppDialog open onOpenChange={(open) => !open && onClose()} title={`Add bots to “${portfolio.name}”`} className="max-w-[860px]">
      <div className="space-y-3 text-[12px]">
        <p className="text-muted-foreground">
          Showing <strong className="text-foreground">{MODE_LABEL[portfolio.mode]}</strong> bots only — the portfolio mode was set at creation.{" "}
          {portfolio.currency
            ? <>Bots must trade in <strong className="text-foreground">{portfolio.currency}</strong>. </>
            : <>The first bot added sets the portfolio currency{currency ? <>: <strong className="text-foreground">{currency}</strong></> : null}. </>}
          A bot can be in several portfolios.
        </p>
        {othersPortfolio ? (
          <p className="rounded-md border border-violet-500/30 bg-violet-500/10 p-2.5 text-violet-200">
            You are adding bots to {portfolio.owner}’s portfolio. Only {portfolio.owner}’s bots can be added.
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <AppInput label="Search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Bot name, ID or pair" aria-label="Search bots to add" wrapperClassName="w-52" className="h-8 text-[12px]" />
          <AppSelect label="Status" value={status} onValueChange={setStatus} options={[{ value: "All", label: "All statuses" }, ...unique(candidates.map((bot) => bot.status)).map((value) => ({ value, label: value }))]} className="w-40" triggerClassName="h-8 text-[12px]" aria-label="Filter bots to add by status" />
          <AppButton className="ml-auto" disabled={!fitting.length} onClick={selectAllThatFit}>Select all that fit ({fitting.filter((row) => !selected.includes(row.bot.id)).length})</AppButton>
        </div>
        <div className="max-h-[45vh] overflow-auto rounded-md border border-border">
          <table className="w-full min-w-[680px] text-left">
            <thead className="sticky top-0 bg-[#1f1f1f] text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2"><span className="sr-only">Select</span></th>
                <th className="px-2 py-2 font-medium">Bot</th>
                <th className="px-2 py-2 font-medium">Currency</th>
                <th className="px-2 py-2 font-medium">Status</th>
                <th className="px-2 py-2 font-medium">Can be added</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ bot, blocker }) => {
                const checked = selected.includes(bot.id);
                const params = bot.source?.params || {};
                return (
                  <tr key={bot.id} className={cx("border-t border-border", blocker && "opacity-60", checked && "bg-violet-500/10")}>
                    <td className="px-3 py-2">
                      <Checkbox checked={checked} disabled={Boolean(blocker)} onCheckedChange={() => toggle(bot.id)} aria-label={`Select ${bot.name}`} />
                    </td>
                    <td className="px-2 py-2">
                      <div className="font-medium text-foreground">{bot.name}</div>
                      <div className="text-[11px] text-muted-foreground">{params.pair} · {formatExchangeLabel(params.exchange)} {params.mode}</div>
                    </td>
                    <td className="px-2 py-2">{botCurrency(bot) || "—"}</td>
                    <td className="px-2 py-2"><Status value={bot.status} /></td>
                    <td className={cx("px-2 py-2", blocker ? "text-amber-200" : "text-green-400")}>{blocker || "✓ Fits"}</td>
                  </tr>
                );
              })}
              {!rows.length ? (
                <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                  {candidates.length ? "No bots match the search or filters." : `No ${MODE_LABEL[portfolio.mode]} bots available to add.`}
                </td></tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-muted-foreground">
            {selected.length} selected · {blockedCount} of {candidates.length} {MODE_LABEL[portfolio.mode]} bots can’t be added · room for {Math.max(room, 0)} more
          </span>
          <div className="flex gap-2">
            <AppButton onClick={onClose}>Cancel</AppButton>
            <AppButton variant="default" disabled={!selected.length} onClick={add}>
              Add {selected.length || ""} {selected.length === 1 ? "bot" : "bots"}
            </AppButton>
          </div>
        </div>
        {error ? <p role="alert" className="text-right text-red-400">{error}</p> : null}
      </div>
    </AppDialog>
  );
}
