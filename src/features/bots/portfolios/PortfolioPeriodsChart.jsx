import React, { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { money, pnlTone } from "../botsDisplay";

const GREEN = "#34d399";
const RED = "#f87171";

function PeriodTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-background p-2.5 text-[11px] shadow-xl">
      <div className="text-muted-foreground">{row.label} · UTC</div>
      <div className={`mt-1 font-medium ${pnlTone(row.pnl)}`}>{money(row.pnl, true)} {currency}</div>
      <div className="text-foreground">{row.trades} closed {row.trades === 1 ? "trade" : "trades"}</div>
    </div>
  );
}

/** FR-9: P&L of closed trades per day, week or month. `rows` come newest first; the chart runs oldest to newest. */
export function PortfolioPeriodsChart({ rows, unit, currency }) {
  const data = useMemo(() => [...rows].reverse(), [rows]);
  if (!data.length) {
    return (
      <div className="flex h-56 items-center justify-center rounded-md border border-dashed border-border text-[12px] text-muted-foreground">
        No closed trades in the current filter.
      </div>
    );
  }
  const tick = (at) => new Date(at).toLocaleDateString("en-GB", {
    timeZone: "UTC", month: "short", ...(unit === "months" ? { year: "numeric" } : { day: "2-digit" }),
  });
  return (
    <div className="h-56" role="img" aria-label={`Profit and loss by period, ${data.length} periods. Exact values are in Period details.`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart key={unit} data={data} margin={{ top: 12, left: 4, right: 16, bottom: 0 }}>
          <CartesianGrid stroke="rgba(184,174,204,.12)" vertical={false} />
          <XAxis dataKey="at" minTickGap={25} tick={{ fill: "#b8aecc", fontSize: 10 }} tickFormatter={tick} axisLine={false} tickLine={false} />
          <YAxis width={72} tick={{ fill: "#b8aecc", fontSize: 10 }} tickFormatter={(value) => money(value)} axisLine={false} tickLine={false} />
          <ReferenceLine y={0} stroke="rgba(184,174,204,.35)" />
          <Tooltip content={<PeriodTooltip currency={currency} />} cursor={{ fill: "rgba(167,139,250,.06)" }} />
          <Bar dataKey="pnl" maxBarSize={42} radius={[3, 3, 0, 0]} isAnimationActive={false}>
            {data.map((row) => <Cell key={row.at} fill={row.pnl < 0 ? RED : GREEN} fillOpacity={0.7} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
