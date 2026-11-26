/** Volatility levels used as a preview filter for synthetic info values. */
export const SYNTHETIC_LEVELS = [
  { id: "L1", name: "calm", runs: 40, factor: 1.0 },
  { id: "L2", name: "low", runs: 25, factor: 1.5 },
  { id: "L3", name: "medium", runs: 20, factor: 2.6 },
  { id: "L4", name: "high", runs: 10, factor: 3.6 },
  { id: "L5", name: "extreme", runs: 5, factor: 4.7 },
];

const ALL_RUNS = SYNTHETIC_LEVELS.reduce((sum, level) => sum + level.runs, 0);

function weightedFactor(levels) {
  const runs = levels.reduce((sum, level) => sum + level.runs, 0);
  if (!runs) return 0;
  return levels.reduce((sum, level) => sum + level.factor * level.runs, 0) / runs;
}

const ALL_FACTOR = weightedFactor(SYNTHETIC_LEVELS);

/** Share of runs and how far the distribution sits from the original. */
export function levelFilterScale(selectedIds) {
  const selected = new Set(selectedIds);
  const picked = SYNTHETIC_LEVELS.filter((level) => selected.has(level.id));
  const runs = picked.reduce((sum, level) => sum + level.runs, 0);
  const factor = weightedFactor(picked);
  return {
    runs,
    share: ALL_RUNS ? runs / ALL_RUNS : 0,
    scale: ALL_FACTOR ? factor / ALL_FACTOR : 1,
  };
}

export function filteredRunCount(total, selectedIds) {
  const count = Number(total);
  if (!Number.isFinite(count)) return 0;
  return Math.round(count * levelFilterScale(selectedIds).share);
}

function roundTo(value, tone) {
  const digits = tone === "int" || tone === "int-neg" || tone === "int-pos" ? 0 : 2;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function numbersIn(text) {
  return [...String(text).matchAll(/[+-]?\d[\d,]*(?:\.\d+)?/g)].map((match) => ({
    token: match[0],
    index: match.index,
    num: Number(match[0].replace(/,/g, "")),
  }));
}

function formatToken(token, value) {
  const decimals = token.includes(".") ? token.split(".")[1].length : 0;
  const negative = value < 0;
  const abs = Math.abs(value);
  let body = decimals ? abs.toFixed(decimals) : String(Math.round(abs));
  if (token.includes(",")) {
    const [whole, fraction] = body.split(".");
    body = `${Number(whole).toLocaleString("en-US")}${fraction ? `.${fraction}` : ""}`;
  }
  const sign = negative ? "-" : token.startsWith("+") ? "+" : "";
  return `${sign}${body}`;
}

function scaleString(value, original, scale) {
  const anchors = typeof original === "number" ? [{ num: original }] : numbersIn(original);
  const parts = numbersIn(value);
  if (!parts.length || !anchors.length) return value;
  const source = String(value);
  let out = "";
  let cursor = 0;
  parts.forEach((part, index) => {
    const anchor = anchors[index]?.num ?? anchors[0].num;
    if (!Number.isFinite(part.num) || !Number.isFinite(anchor)) return;
    const next = anchor + (part.num - anchor) * scale;
    out += source.slice(cursor, part.index) + formatToken(part.token, next);
    cursor = part.index + part.token.length;
  });
  return out + source.slice(cursor);
}

function scaleAwayFromOriginal(original, value, scale, tone) {
  if (typeof value === "number" && Number.isFinite(value) && typeof original === "number") {
    return roundTo(original + (value - original) * scale, tone);
  }
  if (typeof value === "string") return scaleString(value, original, scale);
  return value;
}

/** Keep the original backtest value; move only the synthetic distribution. */
export function scaleDistributionRow(row, scale) {
  if (!row || scale === 1 || row.textOnly) return row;
  const originalNum = typeof row.original === "number" ? row.original : numbersIn(row.original)[0]?.num;
  if (!Number.isFinite(originalNum)) return row;
  const next = { ...row };
  for (const key of ["min", "median", "mean", "max"]) {
    next[key] = scaleAwayFromOriginal(row.original, row[key], scale, row.tone);
  }
  return next;
}

export function scaleSections(sections, scale) {
  if (!sections || scale === 1) return sections;
  return sections.map((section) => ({
    ...section,
    rows: (section.rows || []).map((row) => scaleDistributionRow(row, scale)),
  }));
}

export function scaleRows(rows, scale) {
  if (!rows || scale === 1) return rows;
  return rows.map((row) => scaleDistributionRow(row, scale));
}
