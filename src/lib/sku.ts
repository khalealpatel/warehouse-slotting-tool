/* SKU model and bulk routing. A SKU that will not fit a standard carton slot
   (oversize) or is too heavy to lift from one (overweight) goes to the bulk
   aisles automatically, under every slotting policy. */

export type Sku = {
  sku: string;
  picksPerWeek: number;
  /** Cubic feet. */
  size: number;
  /** Pounds. */
  weight: number;
};

/** Largest SKU, in cubic feet, a carton slot holds. */
export const MAX_SLOT_SIZE_CU_FT = 12;
/** Heaviest SKU, in pounds, picked from a carton slot by hand. */
export const MAX_SLOT_WEIGHT_LB = 50;

export type BulkReason = "oversize" | "overweight" | "oversize+overweight";

export function bulkReason(s: Pick<Sku, "size" | "weight">): BulkReason | null {
  const big = s.size > MAX_SLOT_SIZE_CU_FT;
  const heavy = s.weight > MAX_SLOT_WEIGHT_LB;
  if (big && heavy) return "oversize+overweight";
  if (big) return "oversize";
  if (heavy) return "overweight";
  return null;
}

export function needsBulk(s: Pick<Sku, "size" | "weight">): boolean {
  return bulkReason(s) !== null;
}
