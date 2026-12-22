import React from "react";
import { Area, AreaChart, CartesianGrid, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { date, money } from "../botsDisplay";

function CurveTooltip({ active, payload, currency }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-background p-2.5 text-[11px] shadow-xl">
      <div className="text-muted-foreground">{date(point.at)}</div>
      <div className="mt-1 font-medium text-foreground">Cumulative {money(point.value, true)} {currency}</div>
      <div className={point.pnl < 0 ? "text-red-400" : "text-green-400"}>{point.botName} · {money(point.pnl, true)}</div>
    </div>
  );
}

/** FR-8: cumulative P&L of closed trades (all bots in the filter) with the max-drawdown section marked. */
export function PortfolioCurveChart({ curve, drawdownRange, drawdown, currency }) {
  if (curve.length < 2) {
    return (
      <div className="flex h-64 items-center justify-center rounded-md border border-dashed border-border text-[12px] text-muted-foreground">
        {curve.length ? "One closed trade so far · the curve appears after the second trade." : "No closed trades in the current filter."}
      </div>
    );
  }
  const span = curve.at(-1).at - curve[0].at;
  const tick = (value) => new Date(value).toLocaleString("en-GB", {
    timeZone: "UTC", day: "2-digit", month: "short",
    ...(span < 48 * 3600000 ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  });
  return (
    <div className="h-64" role="img" aria-label={`Cumulative profit curve, ${curve.length} closed trades, final ${money(curve.at(-1).value, true)} ${currency}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={curve} margin={{ top: 12, left: 4, right: 16, bottom: 0 }}>
          <CartesianGrid stroke="rgba(184,174,204,.12)" vertical={false} />
          <XAxis dataKey="at" type="number" domain={["dataMin", "dataMax"]} tickCount={6} minTickGap={40} tick={{ fill: "#b8aecc", fontSize: 10 }} tickFormatter={tick} axisLine={false} tickLine={false} />
          <YAxis domain={["auto", "auto"]} width={72} tick={{ fill: "#b8aecc", fontSize: 10 }} tickFormatter={(value) => money(value)} axisLine={false} tickLine={false} />
          <ReferenceLine y={0} stroke="rgba(184,174,204,.35)" strokeDasharray="3 3" />
          {drawdownRange ? (
            <ReferenceArea
              x1={drawdownRange.from}
              x2={drawdownRange.to}
              fill="rgba(248,113,113,.12)"
              stroke="rgba(248,113,113,.45)"
              strokeDasharray="3 3"
              label={{ value: `Max drawdown ${money(drawdown.amount)}`, position: "insideTop", fill: "#fca5a5", fontSize: 10 }}
            />
          ) : null}
          <Tooltip content={<CurveTooltip currency={currency} />} />
          <Area type="linear" dataKey="value" stroke="#a78bfa" fill="rgba(167,139,250,.14)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
