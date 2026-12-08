/* Pick-area geometry: 10 aisles x 20 bays x 3 levels = 600 slots, one SKU per
   slot. The pack station sits at aisle 0, bay 0. Distance is counted in steps:
   one step per aisle or bay crossed, plus 2 steps per level above the golden
   zone (the reach or step-stool penalty). Pure functions only. */

export const AISLES = 10;
export const BAYS = 20;
export const LEVELS = 3;
/** Level 0 is the golden zone: waist-to-shoulder height, no reaching. */
export const GOLDEN_LEVEL = 0;
/** Steps charged for each level above the golden zone. */
export const STEPS_PER_LEVEL = 2;
/** Aisles reserved for bulk (oversize or overweight) SKUs, inclusive. */
export const BULK_AISLES = [8, 9] as const;

export type Slot = { aisle: number; bay: number; level: number };

export function isBulkSlot(slot: Slot): boolean {
  return slot.aisle >= BULK_AISLES[0] && slot.aisle <= BULK_AISLES[1];
}

export function isGoldenSlot(slot: Slot): boolean {
  return slot.level === GOLDEN_LEVEL && !isBulkSlot(slot);
}

/** Steps from the pack station: Manhattan distance on aisle and bay, plus the level penalty. */
export function distance(slot: Slot): number {
  return Math.abs(slot.aisle) + Math.abs(slot.bay) + STEPS_PER_LEVEL * (slot.level - GOLDEN_LEVEL);
}

/** Location code like A03-B12-L1. */
export function slotLabel(slot: Slot): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `A${pad(slot.aisle)}-B${pad(slot.bay)}-L${slot.level}`;
}

export function slotKey(slot: Slot): number {
  return (slot.aisle * BAYS + slot.bay) * LEVELS + slot.level;
}

export function allSlots(): Slot[] {
  const out: Slot[] = [];
  for (let aisle = 0; aisle < AISLES; aisle++)
    for (let bay = 0; bay < BAYS; bay++)
      for (let level = 0; level < LEVELS; level++) out.push({ aisle, bay, level });
  return out;
}

/** Nearest first. Ties go to the golden level, then lower aisle, then lower bay,
    so the order is fully deterministic. */
export function byDistance(a: Slot, b: Slot): number {
  return distance(a) - distance(b) || a.level - b.level || a.aisle - b.aisle || a.bay - b.bay;
}
