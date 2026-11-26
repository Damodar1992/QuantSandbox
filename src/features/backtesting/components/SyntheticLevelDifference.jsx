import React, { memo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cx } from "@/constants/ui";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * Illustrative per-dataset calibration. Mock only — the ranges are the
 * min–max across generated datasets for each level, not a live calculation.
 */
const LEVEL_CALIBRATION = {
  "BTC/USDT": {
    basePct: 0.47,
    levels: [
      { id: "L1", name: "calm", runs: 40, factor: 1.0, max: [10.0, 14.7], avg: [0.47, 0.48], avgOfMax: [1.05, 1.07], striving: [0.55, 0.56] },
      { id: "L2", name: "low", runs: 25, factor: 1.5, max: [14.0, 19.4], avg: [0.72, 0.74], avgOfMax: [1.45, 1.48], striving: [0.50, 0.51] },
      { id: "L3", name: "medium", runs: 20, factor: 2.6, max: [19.3, 25.5], avg: [1.19, 1.23], avgOfMax: [2.06, 2.11], striving: [0.41, 0.43] },
      { id: "L4", name: "high", runs: 10, factor: 3.6, max: [22.5, 29.6], avg: [1.70, 1.76], avgOfMax: [2.64, 2.71], striving: [0.35, 0.36] },
      { id: "L5", name: "extreme", runs: 5, factor: 4.7, max: [25.6, 32.9], avg: [2.15, 2.26], avgOfMax: [3.14, 3.26], striving: [0.31, 0.32] },
    ],
  },
};

const METRICS = [
  { key: "max", label: "Max difference", digits: 1 },
  { key: "avg", label: "Avg difference", digits: 2 },
  { key: "avgOfMax", label: "Avg of max", digits: 2 },
  { key: "striving", label: "Striving to avg", digits: 2 },
];

function formatRange(pair, digits) {
  const [min, max] = pair;
  return `${min.toFixed(digits)}–${max.toFixed(digits)}%`;
}

function formatFactor(factor) {
  return `×${Number(factor).toFixed(1)}`;
}

function LevelCheck({ checked, onChange, label }) {
  return (
    <Checkbox
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      className="size-3.5"
    />
  );
}

/** Difference-from-original strip shown above the Synthetic info tabs. */
export const SyntheticLevelDifference = memo(function SyntheticLevelDifference({
  pair = "BTC/USDT",
  selected,
  onToggleLevel,
}) {
  const dataset = pair || "BTC/USDT";
  const calibration = LEVEL_CALIBRATION[dataset];
  const [expanded, setExpanded] = useState(true);

  return (
    <section className="mb-3 shrink-0 rounded-lg border border-[#2a2440] bg-[#100c1c] px-3 py-2.5">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
        className="flex w-full items-start justify-between gap-2 text-left"
      >
        <div>
        <h3 className="text-[13px] font-medium text-amber-300">Difference from the original, by level</h3>
        <p className="mt-0.5 text-[11px] text-[#8c8c8c]">
          Levels are calibrated for each dataset separately.
          {calibration ? (
            <>
              {" "}
              Base difference for {dataset} ≈{" "}
              <span className="text-amber-300">{calibration.basePct.toFixed(2)}%</span>
            </>
          ) : (
            <> No calibration for {dataset}.</>
          )}
        </p>
        </div>
        <ChevronDown
          aria-hidden
          className={cx(
            "mt-0.5 size-4 shrink-0 text-[#8c8c8c] transition-transform",
            expanded ? "rotate-0" : "-rotate-90",
          )}
        />
      </button>

      {calibration ? (
        <div className="mt-2 grid grid-cols-5 gap-1.5">
          {calibration.levels.map((level) => {
            const on = !selected || selected.has(level.id);
            return (
            <article
              key={level.id}
              className={cx(
                "min-w-0 rounded-md border border-[#2c2640] bg-[#161222] px-1.5 py-1.5",
                !on && "opacity-45",
              )}
            >
              <div className="flex items-center justify-between gap-1 whitespace-nowrap">
                <div className="flex min-w-0 items-center gap-1">
                  {onToggleLevel ? (
                    <LevelCheck
                      checked={on}
                      onChange={() => onToggleLevel(level.id)}
                      label={`Filter ${level.id} ${level.name}`}
                    />
                  ) : null}
                  <span className="rounded bg-violet-500/20 px-1 py-0.5 text-[10px] font-medium text-violet-200">
                    {level.id}
                  </span>
                  <span className="truncate text-[10px] text-violet-300/80">{level.name}</span>
                </div>
                <span className="shrink-0 text-[10px] text-[#8c8c8c]">{level.runs} runs</span>
              </div>
              {expanded ? (
                <>
                  <p className="mt-1.5 whitespace-nowrap text-[10px] text-[#b7b0c6]">≥ {formatFactor(level.factor)} of the base</p>
                  <div className="mt-1 h-0.5 w-8 rounded-full bg-violet-400" />
                  <dl className="mt-1.5 space-y-0.5">
                    {METRICS.map((metric) => (
                      <div key={metric.key} className="flex items-baseline justify-between gap-1.5 text-[10px] leading-tight">
                        <dt className="min-w-0 text-[#8c8c8c]">{metric.label}</dt>
                        <dd className="shrink-0 whitespace-nowrap tabular-nums text-[#f3eefb]">
                          {formatRange(level[metric.key], metric.digits)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </>
              ) : null}
            </article>
            );
          })}
        </div>
      ) : null}
      {expanded && !calibration ? (
        <p className="mt-3 text-[11px] text-[#8c8c8c]">Level ranges for this dataset are not in the preview.</p>
      ) : null}

      {expanded ? (
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] text-[#8c8c8c]">Ranges are Min–Max across the datasets generated for each level.</p>
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" className="text-[11px] text-violet-300 hover:text-violet-200">
              How levels are calculated
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-3 text-[11px] leading-snug text-[#c8c0d4]">
            The base difference is the typical move of the original series for that dataset. Each level
            sets a floor as a multiple of that base. The four ranges are the minimum and maximum seen
            across the synthetic datasets generated for the level. This preview does not call an API.
          </PopoverContent>
        </Popover>
      </div>
      ) : null}
    </section>
  );
});
