/* Slotting policies and scoring. Compares a random slot assignment (the
   "before") to velocity slotting (the "after"): rank SKUs by picks per week and
   give each the nearest free slot in its zone, so fast movers land in the
   golden-zone slots closest to the pack station. Pure functions only. */

import { AISLES, BAYS, allSlots, byDistance, distance, isBulkSlot, isGoldenSlot, slotKey, type Slot } from "./grid";
import { rng } from "./rng";
import { bulkReason, needsBulk, type BulkReason, type Sku } from "./sku";

export const DEFAULT_SEED = 42;

export type Assignment = Map<string, Slot>;

export class CapacityError extends Error {}

/** Splits SKUs and slots into the carton zone and the bulk zone. Throws when a zone overflows. */
export function zones(skus: Sku[]) {
  const slots = allSlots();
  const cartonSlots = slots.filter((s) => !isBulkSlot(s));
  const bulkSlots = slots.filter(isBulkSlot);
  const carton = skus.filter((s) => !needsBulk(s));
  const bulk = skus.filter(needsBulk);
  if (carton.length > cartonSlots.length)
    throw new CapacityError(`${carton.length} carton SKUs but only ${cartonSlots.length} carton slots (aisles 0 to 7).`);
  if (bulk.length > bulkSlots.length)
    throw new CapacityError(
      `${bulk.length} oversize or overweight SKUs but only ${bulkSlots.length} bulk slots (aisles 8 and 9).`,
    );
  return { cartonSlots, bulkSlots, carton, bulk };
}

function shuffle<T>(items: T[], next: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The "before": each SKU dropped into a random open slot in its zone (seeded). */
export function randomPolicy(skus: Sku[], seed: number = DEFAULT_SEED): Assignment {
  const { cartonSlots, bulkSlots, carton, bulk } = zones(skus);
  const next = rng(seed);
  const out: Assignment = new Map();
  shuffle(cartonSlots, next)
    .slice(0, carton.length)
    .forEach((slot, i) => out.set(carton[i].sku, slot));
  shuffle(bulkSlots, next)
    .slice(0, bulk.length)
    .forEach((slot, i) => out.set(bulk[i].sku, slot));
  return out;
}

/** Highest picks first; ties by SKU code so the ranking is deterministic. */
export function byVelocity(a: Sku, b: Sku): number {
  return b.picksPerWeek - a.picksPerWeek || a.sku.localeCompare(b.sku);
}

/** The "after": rank by picks per week and give each SKU the nearest free slot in its zone. */
export function velocityPolicy(skus: Sku[]): Assignment {
  const { cartonSlots, bulkSlots, carton, bulk } = zones(skus);
  const out: Assignment = new Map();
  const near = [...cartonSlots].sort(byDistance);
  [...carton].sort(byVelocity).forEach((s, i) => out.set(s.sku, near[i]));
  const nearBulk = [...bulkSlots].sort(byDistance);
  [...bulk].sort(byVelocity).forEach((s, i) => out.set(s.sku, nearBulk[i]));
  return out;
}

function slotOf(assignment: Assignment, sku: string): Slot {
  const slot = assignment.get(sku);
  if (!slot) throw new Error(`No slot assigned to ${sku}.`);
  return slot;
}

/** Weekly pick distance in steps: sum of picks per week x steps to the SKU's slot. */
export function score(skus: Sku[], assignment: Assignment): number {
  return skus.reduce((sum, s) => sum + s.picksPerWeek * distance(slotOf(assignment, s.sku)), 0);
}

/** Share of weekly picks served from golden-zone slots. */
export function goldenShare(skus: Sku[], assignment: Assignment): number {
  const total = skus.reduce((sum, s) => sum + s.picksPerWeek, 0);
  if (total === 0) return 0;
  const golden = skus.reduce((sum, s) => sum + (isGoldenSlot(slotOf(assignment, s.sku)) ? s.picksPerWeek : 0), 0);
  return golden / total;
}

/** Picks per week per (aisle, bay) cell, summed over levels, indexed aisle * BAYS + bay. */
export function heat(skus: Sku[], assignment: Assignment): number[] {
  const cells = new Array<number>(AISLES * BAYS).fill(0);
  for (const s of skus) {
    const slot = slotOf(assignment, s.sku);
    cells[slot.aisle * BAYS + slot.bay] += s.picksPerWeek;
  }
  return cells;
}

export type Placement = {
  sku: Sku;
  /** 1 = fastest mover. */
  rank: number;
  bulk: BulkReason | null;
  from: Slot;
  to: Slot;
  /** Weekly steps saved by the move: picks x (old steps - new steps). */
  saved: number;
};

export type SlottingResult = {
  skuCount: number;
  bulkCount: number;
  totalPicks: number;
  before: number;
  after: number;
  /** Fraction of weekly steps removed, 0 to 1. */
  reduction: number;
  moved: number;
  goldenShareBefore: number;
  goldenShareAfter: number;
  /** Sorted by rank, fastest first. */
  placements: Placement[];
  heatRandom: number[];
  heatVelocity: number[];
};

export function runSlotting(skus: Sku[], seed: number = DEFAULT_SEED): SlottingResult {
  const random = randomPolicy(skus, seed);
  const velocity = velocityPolicy(skus);
  const before = score(skus, random);
  const after = score(skus, velocity);
  const placements = [...skus].sort(byVelocity).map((s, i): Placement => {
    const from = slotOf(random, s.sku);
    const to = slotOf(velocity, s.sku);
    return { sku: s, rank: i + 1, bulk: bulkReason(s), from, to, saved: s.picksPerWeek * (distance(from) - distance(to)) };
  });
  return {
    skuCount: skus.length,
    bulkCount: skus.filter(needsBulk).length,
    totalPicks: skus.reduce((sum, s) => sum + s.picksPerWeek, 0),
    before,
    after,
    reduction: before > 0 ? (before - after) / before : 0,
    moved: placements.filter((p) => slotKey(p.from) !== slotKey(p.to)).length,
    goldenShareBefore: goldenShare(skus, random),
    goldenShareAfter: goldenShare(skus, velocity),
    placements,
    heatRandom: heat(skus, random),
    heatVelocity: heat(skus, velocity),
  };
}
