import { describe, expect, it } from "vitest";
import { distance, isBulkSlot, isGoldenSlot, slotKey } from "./grid";
import { CapacityError, randomPolicy, runSlotting, score, velocityPolicy } from "./slotting";
import type { Sku } from "./sku";

const sku = (id: string, picks: number, size = 1, weight = 5): Sku => ({ sku: id, picksPerWeek: picks, size, weight });

/** 60 carton SKUs with picks 1..60 plus 6 bulk SKUs. */
function fixture(): Sku[] {
  const carton = Array.from({ length: 60 }, (_, i) => sku(`C${String(i).padStart(2, "0")}`, i + 1));
  const bulk = Array.from({ length: 6 }, (_, i) => sku(`B${i}`, (i + 1) * 10, i % 2 ? 30 : 2, i % 2 ? 20 : 90));
  return [...carton, ...bulk];
}

describe("velocity slotting", () => {
  it("gives the top mover the slot at the pack station", () => {
    const a = velocityPolicy([sku("slow", 5), sku("fast", 900), sku("mid", 50)]);
    expect(a.get("fast")).toEqual({ aisle: 0, bay: 0, level: 0 });
    expect(distance(a.get("mid")!)).toBe(1);
    expect(distance(a.get("slow")!)).toBe(1);
  });

  it("never puts a faster carton SKU farther from the pack station than a slower one", () => {
    const skus = fixture().filter((s) => s.sku.startsWith("C"));
    const a = velocityPolicy(skus);
    const ranked = [...skus].sort((x, y) => y.picksPerWeek - x.picksPerWeek);
    for (let i = 1; i < ranked.length; i++) {
      expect(distance(a.get(ranked[i - 1].sku)!)).toBeLessThanOrEqual(distance(a.get(ranked[i].sku)!));
    }
  });

  it("fills golden-zone slots first on ties", () => {
    const a = velocityPolicy(Array.from({ length: 7 }, (_, i) => sku(`S${i}`, 100 - i)));
    // ranks 4 to 6 sit 2 steps out on the golden level; rank 7 is the level-1 slot above the pack station
    expect([3, 4, 5].every((i) => isGoldenSlot(a.get(`S${i}`)!))).toBe(true);
    expect(a.get("S6")).toEqual({ aisle: 0, bay: 0, level: 1 });
  });

  it("is never worse than random slotting", () => {
    const skus = fixture();
    for (const seed of [1, 2, 3, 42, 99]) {
      expect(score(skus, velocityPolicy(skus))).toBeLessThanOrEqual(score(skus, randomPolicy(skus, seed)));
    }
  });

  it("assigns every SKU a unique slot under both policies", () => {
    const skus = fixture();
    for (const a of [velocityPolicy(skus), randomPolicy(skus)]) {
      expect(a.size).toBe(skus.length);
      expect(new Set([...a.values()].map(slotKey)).size).toBe(skus.length);
    }
  });
});

describe("bulk routing in both policies", () => {
  it("sends oversize and overweight SKUs to aisles 8 and 9 and keeps cartons out", () => {
    const skus = fixture();
    for (const a of [velocityPolicy(skus), randomPolicy(skus, 7)]) {
      for (const s of skus) expect(isBulkSlot(a.get(s.sku)!)).toBe(s.sku.startsWith("B"));
    }
  });

  it("puts the fastest bulk SKU in the nearest bulk slot", () => {
    const a = velocityPolicy([sku("pallet", 1000, 40, 300), sku("drum", 5, 3, 200)]);
    expect(a.get("pallet")).toEqual({ aisle: 8, bay: 0, level: 0 });
  });

  it("rejects more bulk SKUs than bulk slots", () => {
    const tooMany = Array.from({ length: 121 }, (_, i) => sku(`H${i}`, 1, 1, 80));
    expect(() => velocityPolicy(tooMany)).toThrow(CapacityError);
  });

  it("rejects more carton SKUs than carton slots", () => {
    const tooMany = Array.from({ length: 481 }, (_, i) => sku(`C${i}`, 1));
    expect(() => velocityPolicy(tooMany)).toThrow(/481 carton SKUs but only 480/);
  });
});

describe("scoring", () => {
  it("multiplies picks by steps", () => {
    const skus = [sku("a", 10), sku("b", 3)];
    const a = new Map([
      ["a", { aisle: 1, bay: 2, level: 0 }], // 3 steps
      ["b", { aisle: 0, bay: 4, level: 2 }], // 8 steps
    ]);
    expect(score(skus, a)).toBe(10 * 3 + 3 * 8);
  });

  it("reports reduction, moves, heat, and golden share consistently", () => {
    const skus = fixture();
    const r = runSlotting(skus);
    expect(r.before).toBe(score(skus, randomPolicy(skus)));
    expect(r.after).toBe(score(skus, velocityPolicy(skus)));
    expect(r.reduction).toBeCloseTo((r.before - r.after) / r.before, 10);
    expect(r.heatRandom.reduce((x, y) => x + y, 0)).toBe(r.totalPicks);
    expect(r.heatVelocity.reduce((x, y) => x + y, 0)).toBe(r.totalPicks);
    expect(r.placements.map((p) => p.rank)).toEqual(skus.map((_, i) => i + 1));
    expect(r.placements.reduce((x, p) => x + p.saved, 0)).toBe(r.before - r.after);
    expect(r.goldenShareAfter).toBeGreaterThan(r.goldenShareBefore);
    expect(r.bulkCount).toBe(6);
  });

  it("is deterministic for a seed", () => {
    expect(runSlotting(fixture(), 5).before).toBe(runSlotting(fixture(), 5).before);
  });
});
