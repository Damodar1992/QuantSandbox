import { describe, expect, it } from "vitest";
import {
  filteredRunCount,
  levelFilterScale,
  scaleDistributionRow,
} from "./syntheticLevelFilter";

describe("synthetic level filter", () => {
  it("keeps every run when all levels are selected", () => {
    const all = ["L1", "L2", "L3", "L4", "L5"];
    expect(levelFilterScale(all).share).toBe(1);
    expect(levelFilterScale(all).scale).toBeCloseTo(1);
    expect(filteredRunCount(1000, all)).toBe(1000);
  });

  it("keeps the calm share and pulls the distribution toward the original", () => {
    const calm = levelFilterScale(["L1"]);
    expect(calm.share).toBeCloseTo(0.4);
    expect(calm.scale).toBeLessThan(1);
    expect(filteredRunCount(1000, ["L1"])).toBe(400);
    const row = scaleDistributionRow(
      { original: 10, min: 6, median: 9, mean: 11, max: 16, tone: "num" },
      calm.scale,
    );
    expect(row.original).toBe(10);
    expect(row.max).toBeLessThan(16);
    expect(row.min).toBeGreaterThan(6);
  });

  it("drops the run count when nothing is selected", () => {
    expect(filteredRunCount(1000, [])).toBe(0);
  });

  it("scales formatted ranges and leaves the original label in place", () => {
    const row = scaleDistributionRow(
      { original: "+9.02%", min: "+5.19", max: "+10.37" },
      0.5,
    );
    expect(row.original).toBe("+9.02%");
    expect(row.max).toBe("+9.70");
    expect(row.min).toBe("+7.11");
  });
});
