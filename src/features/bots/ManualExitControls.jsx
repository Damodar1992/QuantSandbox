import React, { useState } from "react";
import { AppButton } from "@/components/common/AppButton";
import { AppInput } from "@/components/common/AppInput";
import { AppSelect } from "@/components/common/AppSelect";
import { exchangeExitLimitQuote, formatExchangeLabel, money } from "./botsDisplay";

const ACTION_OPTIONS = [
  { value: "market", label: "Force exit market" },
  { value: "limit", label: "Exit limit" },
  { value: "partial", label: "Exit partial" },
];

/** Preview-only command form. The mock store records intent and never sends an exchange order. */
export function ManualExitControls({
  position,
  onSubmit,
  onCancel,
  hideTitle = false,
  lockedAction = null,
  initialAction = "market",
  exchange = null,
}) {
  const [action, setAction] = useState(lockedAction || initialAction);
  const [partialPct, setPartialPct] = useState("");
  const [error, setError] = useState("");
  const effectiveAction = lockedAction || action;
  const limitQuote = exchangeExitLimitQuote(position);
  const exchangeLabel = formatExchangeLabel(exchange);

  const submit = () => {
    const result = onSubmit?.({
      positionId: position.id,
      action: effectiveAction,
      limitPrice: effectiveAction === "limit" ? limitQuote : undefined,
      partialPct,
    });
    if (result) setError(result);
    else onCancel?.();
  };

  return (
    <div className="space-y-4 text-[12px]">
      {hideTitle ? null : (
        <p className="font-medium text-[#faf7fd]">Manual exit · {position.id}</p>
      )}

      {!lockedAction ? (
        <AppSelect
          label="Action"
          aria-label="Action"
          value={action}
          onValueChange={(value) => {
            setAction(value);
            setError("");
          }}
          options={ACTION_OPTIONS}
        />
      ) : null}

      {effectiveAction === "market" ? (
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-amber-200">
          Record a Force exit market preview for {position.id} ({position.pair})? No exchange order
          will be sent.
        </p>
      ) : null}

      {effectiveAction === "limit" ? (
        <div className="rounded-md border border-border bg-secondary/40 p-3">
          <div className="text-[11px] text-muted-foreground">Limit price (USDT)</div>
          <div className="mt-1 text-[13px] font-medium tabular-nums text-[#faf7fd]" aria-label="Limit price (USDT)">
            {limitQuote != null ? money(limitQuote) : "No quote"}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {limitQuote != null
              ? exchangeLabel
                ? `Taken from ${exchangeLabel}, the exchange this trade closes on.`
                : "Taken from the exchange this trade closes on."
              : exchangeLabel
                ? `No quote from ${exchangeLabel} for this trade.`
                : "No quote from the exchange for this trade."}
          </p>
        </div>
      ) : null}

      {effectiveAction === "partial" ? (
        <AppInput
          type="number"
          min="0.01"
          max="99.99"
          step="0.01"
          label="Portion to exit (%)"
          aria-label="Portion to exit (%)"
          placeholder="Exit %"
          value={partialPct}
          onChange={(event) => setPartialPct(event.target.value)}
        />
      ) : null}

      {error ? (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      ) : null}

      <div className="flex justify-end gap-2">
        <AppButton onClick={onCancel}>Cancel</AppButton>
        <AppButton
          variant={effectiveAction === "market" ? "destructive" : "default"}
          disabled={effectiveAction === "limit" && limitQuote == null}
          onClick={submit}
        >
          Record preview
        </AppButton>
      </div>
    </div>
  );
}
