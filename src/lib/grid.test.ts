import { describe, expect, it } from "vitest";
import { AISLES, BAYS, LEVELS, allSlots, byDistance, distance, isBulkSlot, isGoldenSlot, slotKey, slotLabel } from "./grid";
import { rng } from "./rng";

describe("distance", () => {
  it("is zero at the pack station", () => {
    expect(distance({ aisle: 0, bay: 0, level: 0 })).toBe(0);
  });

  it("counts one step per aisle and per bay", () => {
    expect(distance({ aisle: 3, bay: 7, level: 0 })).toBe(10);
    expect(distance({ aisle: 9, bay: 19, level: 0 })).toBe(28);
  });

  it("adds 2 steps per level above the golden zone", () => {
    expect(distance({ aisle: 3, bay: 7, level: 1 })).toBe(12);
    expect(distance({ aisle: 3, bay: 7, level: 2 })).toBe(14);
  });

  it("puts the farthest slot at 32 steps", () => {
    expect(Math.max(...allSlots().map(distance))).toBe(32);
  });
});

describe("grid", () => {
  it("has 600 unique slots", () => {
    const slots = allSlots();
    expect(slots).toHaveLength(AISLES * BAYS * LEVELS);
    expect(new Set(slots.map(slotKey)).size).toBe(600);
  });

  it("reserves aisles 8 and 9 for bulk", () => {
    expect(allSlots().filter(isBulkSlot)).toHaveLength(120);
    expect(isBulkSlot({ aisle: 7, bay: 0, level: 0 })).toBe(false);
    expect(isBulkSlot({ aisle: 8, bay: 0, level: 0 })).toBe(true);
  });

  it("counts golden-zone slots as level 0 outside the bulk aisles", () => {
    expect(allSlots().filter(isGoldenSlot)).toHaveLength(160);
    expect(isGoldenSlot({ aisle: 2, bay: 5, level: 1 })).toBe(false);
  });

  it("formats location codes", () => {
    expect(slotLabel({ aisle: 3, bay: 12, level: 1 })).toBe("A03-B12-L1");
  });

  it("sorts nearest first, golden level first on ties", () => {
    const sorted = allSlots().sort(byDistance);
    expect(sorted[0]).toEqual({ aisle: 0, bay: 0, level: 0 });
    // distance 2: three golden slots come before the level-1 slot at the pack station
    expect(sorted.slice(3, 7).map(slotLabel)).toEqual(["A00-B02-L0", "A01-B01-L0", "A02-B00-L0", "A00-B00-L1"]);
  });
});

describe("rng", () => {
  it("repeats for the same seed and stays in [0, 1)", () => {
    const a = rng(42);
    const b = rng(42);
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
