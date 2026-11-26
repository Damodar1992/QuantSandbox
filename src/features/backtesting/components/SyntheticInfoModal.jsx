import React, { memo, useEffect, useMemo, useState } from "react";
import { cx } from "@/constants/ui";
import { AppDialog } from "@/components/common/AppDialog";
import { AppButton } from "@/components/common/AppButton";
import { fmtInt } from "../utils/format";
import { SYNTHETIC_LEVELS } from "../utils/syntheticLevelFilter";
import { BT_INFO_DIALOG_CLASS } from "./btInfoDialogClass";
import { SyntheticLevelDifference } from "./SyntheticLevelDifference";
import { SyntheticPerformanceTab } from "./SyntheticPerformanceTab";
import { SyntheticTemporalTab } from "./SyntheticTemporalTab";
import { SyntheticFeesTab } from "./SyntheticFeesTab";

const INFO_TABS = [
  { value: "performance", label: "Performance" },
  { value: "temporal", label: "Temporal metrics" },
  { value: "fees", label: "Fees" },
];

function PillTab({ active, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-[12px] font-medium transition-colors",
        active
          ? "border-violet-500/40 bg-violet-500/15 text-violet-200"
          : "border-[rgba(60,40,80,0.35)] text-[#8c8c8c] hover:text-[#d9d9d9]",
      )}
    >
      {children}
    </button>
  );
}

/** Synthetic backtest info — Performance / Temporal metrics / Fees. */
export const SyntheticInfoModal = memo(function SyntheticInfoModal({
  open,
  run,
  parentRun,
  onClose,
}) {
  const [tab, setTab] = useState("performance");
  const [selectedLevels, setSelectedLevels] = useState(() => SYNTHETIC_LEVELS.map((level) => level.id));
  const selected = useMemo(() => new Set(selectedLevels), [selectedLevels]);

  useEffect(() => {
    if (open) {
      setTab("performance");
      setSelectedLevels(SYNTHETIC_LEVELS.map((level) => level.id));
    }
  }, [open]);

  const toggleLevel = (id) => {
    setSelectedLevels((current) =>
      current.includes(id) ? current.filter((levelId) => levelId !== id) : [...current, id],
    );
  };

  const runCount = Number(run?.config?.nRuns) || Number(run?.result?.nValid) || 0;

  return (
    <AppDialog
      open={!!open && Boolean(run)}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      title="Synthetic backtest info"
      description={run ? `Synthetic run ${run.id} · ${fmtInt(runCount)} runs` : undefined}
      className={BT_INFO_DIALOG_CLASS}
    >
      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <SyntheticLevelDifference
          pair={run?.inherited?.pair || parentRun?.params?.pair || "BTC/USDT"}
          selected={selected}
          onToggleLevel={toggleLevel}
        />

        <div className="sticky top-0 z-10 mb-4 flex flex-wrap justify-start gap-2 border-b border-[rgba(60,40,80,0.35)] bg-[#141414] pb-3">
          {INFO_TABS.map((item) => (
            <PillTab key={item.value} active={tab === item.value} onClick={() => setTab(item.value)}>
              {item.label}
            </PillTab>
          ))}
        </div>

        {selectedLevels.length === 0 ? (
          <p className="px-2 py-8 text-center text-[12px] text-[#8c8c8c]">Select at least one level.</p>
        ) : null}
        {run && selectedLevels.length > 0 && tab === "performance" ? (
          <SyntheticPerformanceTab run={run} parentRun={parentRun} levelIds={selectedLevels} />
        ) : null}
        {run && selectedLevels.length > 0 && tab === "temporal" ? (
          <SyntheticTemporalTab run={run} parentRun={parentRun} levelIds={selectedLevels} />
        ) : null}
        {run && selectedLevels.length > 0 && tab === "fees" ? (
          <SyntheticFeesTab run={run} parentRun={parentRun} levelIds={selectedLevels} />
        ) : null}
      </div>

      <div className="flex shrink-0 justify-end pt-2">
        <AppButton type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </AppButton>
      </div>
    </AppDialog>
  );
});
