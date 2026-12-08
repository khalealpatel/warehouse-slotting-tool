import { describe, expect, it } from "vitest";
import { SAMPLE_COUNT, sampleSkus } from "./sample";
import { runSlotting } from "./slotting";
import { bulkReason } from "./sku";

describe("synthetic sample", () => {
  const skus = sampleSkus();

  it("has 200 unique SKUs with valid fields", () => {
    expect(skus).toHaveLength(SAMPLE_COUNT);
    expect(new Set(skus.map((s) => s.sku)).size).toBe(SAMPLE_COUNT);
    for (const s of skus) {
      expect(s.picksPerWeek).toBeGreaterThanOrEqual(4);
      expect(s.size).toBeGreaterThan(0);
      expect(s.weight).toBeGreaterThan(0);
    }
  });

  it("is reproducible from its seed", () => {
    expect(sampleSkus()).toEqual(skus);
    expect(sampleSkus(SAMPLE_COUNT, 7)).not.toEqual(skus);
  });

  it("concentrates picks Pareto-style: top 20% of SKUs carry most picks", () => {
    const total = skus.reduce((a, s) => a + s.picksPerWeek, 0);
    const top = [...skus].sort((a, b) => b.picksPerWeek - a.picksPerWeek).slice(0, 40);
    expect(total).toBe(3927);
    expect(top.reduce((a, s) => a + s.picksPerWeek, 0) / total).toBeCloseTo(0.695, 3);
  });

  it("routes 16 oversize and 3 overweight-only SKUs to bulk", () => {
    const reasons = skus.map(bulkReason);
    expect(reasons.filter((r) => r === "oversize+overweight")).toHaveLength(16);
    expect(reasons.filter((r) => r === "overweight")).toHaveLength(3);
    expect(reasons.filter((r) => r === "oversize")).toHaveLength(0);
  });

  // Regression pin: what the sample actually produces. If the model changes on
  // purpose, update these numbers and the README results table together.
  it("cuts weekly pick distance from 58,415 to 16,850 steps", () => {
    const r = runSlotting(skus);
    expect(r.before).toBe(58415);
    expect(r.after).toBe(16850);
    expect(r.reduction).toBeCloseTo(0.7115, 4);
    expect(r.moved).toBe(199);
    expect(r.bulkCount).toBe(19);
  });
});
