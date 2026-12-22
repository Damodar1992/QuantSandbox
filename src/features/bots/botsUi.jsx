import React from "react";
import { AppBadge } from "@/components/common/AppBadge";
import { cx, ui } from "@/constants/ui";

/** Shared building blocks of the Bots section (bot list, bot page, portfolios). */

const SUBTLE = ui.textSubtle;
const DEFAULT_RIGHT_ALIGNED = ["Bot equity", "Total P&L", "Equity / Balance", "P&L", "Profit reserve"];

export function PillTabs({ items, value, onChange, className, ariaLabel }) {
  return (
    <div
      className={cx(
        "flex flex-wrap items-center gap-2 border-b border-[rgba(60,40,80,0.35)] pb-3",
        className,
      )}
      role="tablist"
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cx(
              "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-[12px] font-medium transition-colors",
              active
                ? "border-violet-500/40 bg-violet-500/15 text-violet-200"
                : "border-[rgba(60,40,80,0.35)] text-[#8c8c8c] hover:text-[#d9d9d9]",
            )}
          >
            {item.label}
            {item.count != null ? (
              <span className="tabular-nums text-[10px] opacity-70">{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function Status({ value }) {
  const variant =
    value === "Ready" || value === "Running"
      ? "completed"
      : value === "Starting" || value === "Stopping"
        ? "warning"
        : value === "Needs attention" || value === "Launch failed"
          ? "failed"
          : "muted";
  return (
    <AppBadge status={value} variant={variant}>
      {value}
    </AppBadge>
  );
}

export function EmptyCell({ columns, children }) {
  return (
    <tr>
      <td colSpan={columns} className="px-4 py-12 text-center text-[12px] text-[#8c8c8c]">
        {children}
      </td>
    </tr>
  );
}

export function DataTable({ headers, children, className, rightAligned = DEFAULT_RIGHT_ALIGNED, footer }) {
  return (
    <div className="overflow-auto">
      <table className={cx("w-full border-collapse text-[12px]", className)}>
        <thead className="bg-[#1f1f1f] text-left text-[12px] text-[#8c8c8c]">
          <tr>
            {headers.map((label, index) => (
              <th
                key={label}
                className={cx(
                  "py-3 font-medium border-b border-[#303030]",
                  index === 0 ? "px-4" : "px-2",
                  rightAligned.includes(label) && "text-right",
                  label === "Actions" && "sticky right-0 z-10 bg-[#1f1f1f]",
                )}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
        {footer ? <tfoot>{footer}</tfoot> : null}
      </table>
    </div>
  );
}

export function FilterBar({ countLabel, children, action }) {
  return (
    <div
      className={cx(
        "space-y-3 px-4 py-3",
        ui.panelMuted,
        "border-0 border-b",
        ui.divider,
      )}
    >
      <div className="flex items-center justify-between gap-3"><div className={cx("text-[12px]", SUBTLE)}>{countLabel}</div>{action}</div>
      <div className="flex flex-wrap items-end gap-2">{children}</div>
    </div>
  );
}
