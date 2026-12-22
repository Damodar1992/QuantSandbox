import React, { useState } from "react";
import { AppButton } from "@/components/common/AppButton";
import { AppDialog } from "@/components/common/AppDialog";
import { Checkbox } from "@/components/ui/checkbox";
import { cx } from "@/constants/ui";
import { PortfolioForm } from "./PortfolioFormDialog";
import { MODE_LABEL, PORTFOLIO_TEXT, botCurrency, portfolioChoicesForBot } from "./portfolioModel";

/** Add to portfolio on a bot page: adds this one bot to the viewer's portfolios of the same mode (FR-15, AF-1). */
export function AddToPortfolioDialog({ bot, portfolios, viewer, canCreate, onCreate, onAdd, onClose }) {
  const [step, setStep] = useState("choose");
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const choices = portfolioChoicesForBot(bot, portfolios, viewer);
  const modeLabel = MODE_LABEL[bot.mode];

  const add = () => {
    const result = onAdd(selected);
    if (result) setError(result);
  };

  if (step === "create") {
    return (
      <AppDialog open onOpenChange={(open) => !open && onClose()} title={`Create ${modeLabel} portfolio`} description={`${bot.name} can be added to it right after.`} className="max-w-[520px]">
        <PortfolioForm
          presetMode={bot.mode}
          onCancel={() => setStep("choose")}
          onSubmit={(fields) => {
            const result = onCreate({ ...fields, mode: bot.mode });
            if (result.portfolio) {
              setSelected((prev) => [...prev, result.portfolio.id]);
              setStep("choose");
            }
            return result;
          }}
        />
      </AppDialog>
    );
  }

  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add to portfolio"
      description={`${bot.name} · ${modeLabel} · ${botCurrency(bot) || "currency unknown"}`}
      className="max-w-[560px]"
    >
      <div className="space-y-3 text-[12px]">
        {choices.length ? (
          <>
            <p className="text-muted-foreground">Your {modeLabel} portfolios. Only this bot is added; its whole history is counted.</p>
            <ul className="max-h-[45vh] divide-y divide-border overflow-auto rounded-md border border-border">
              {choices.map(({ portfolio, alreadyIn, reason }) => {
                const checked = alreadyIn || selected.includes(portfolio.id);
                return (
                  <li key={portfolio.id}>
                    <label className={cx("flex items-start gap-3 px-3 py-2.5", reason ? "opacity-60" : "cursor-pointer hover:bg-secondary/40")}>
                      <Checkbox
                        className="mt-0.5"
                        checked={checked}
                        disabled={Boolean(reason)}
                        onCheckedChange={() => {
                          setError("");
                          setSelected((prev) => (prev.includes(portfolio.id) ? prev.filter((id) => id !== portfolio.id) : [...prev, portfolio.id]));
                        }}
                        aria-label={`Add to ${portfolio.name}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-foreground">{portfolio.name}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {portfolio.botIds.length} bots · {portfolio.currency || "currency set by first bot"}
                        </span>
                      </span>
                      {reason ? <span className={cx("shrink-0 text-[11px]", alreadyIn ? "text-muted-foreground" : "text-amber-200")}>{reason}</span> : null}
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <div className="rounded-md border border-dashed border-border px-4 py-6 text-center">
            <p className="text-foreground">You have no {modeLabel} portfolios yet.</p>
          </div>
        )}
        {canCreate ? (
          <AppButton variant={choices.length ? "outline" : "default"} onClick={() => setStep("create")}>
            + Create {modeLabel} portfolio
          </AppButton>
        ) : (
          <p className="text-amber-200">{PORTFOLIO_TEXT.portfolioLimit}</p>
        )}
        {error ? <p role="alert" className="text-red-400">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <AppButton onClick={onClose}>Cancel</AppButton>
          <AppButton variant="default" disabled={!selected.length} onClick={add}>Add</AppButton>
        </div>
      </div>
    </AppDialog>
  );
}
