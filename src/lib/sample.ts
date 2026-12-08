/* SYNTHETIC SAMPLE DATA. Generated from a fixed seed; it does not describe any
   real warehouse, client, or product catalog. Picks per week follow a Pareto
   (80/20-style) curve, the way pick volume usually concentrates in a few SKUs.

   Picks and carton dimensions use the same generator and seed as the portfolio
   slotting sample. Size is length x width x height / 1,728, rounded to 0.01
   cu ft. Weight comes from a second seeded stream: size x a density draw. */

import { rng } from "./rng";
import type { Sku } from "./sku";

export const SAMPLE_SEED = 42;
export const SAMPLE_COUNT = 200;
export const SAMPLE_LABEL = "Synthetic sample data: 200 SKUs (seed 42)";

const round = (n: number, places: number) => Math.round(n * 10 ** places) / 10 ** places;

export function sampleSkus(count = SAMPLE_COUNT, seed: number = SAMPLE_SEED): Sku[] {
  const next = rng(seed);
  const nextWeight = rng(seed ^ 0x9e3779b9);
  const alpha = 1.16; // classic 80/20 Pareto shape; 200 draws land near 70/20
  const minPicks = 4;
  const between = (lo: number, hi: number) => Math.round(lo + next() * (hi - lo));
  const uniform = (lo: number, hi: number) => lo + nextWeight() * (hi - lo);
  return Array.from({ length: count }, (_, i) => {
    const u = 1 - next(); // (0, 1]
    const picksPerWeek = Math.min(2500, Math.round(minPicks / Math.pow(u, 1 / alpha)));
    const bulky = next() < 0.06;
    const lengthIn = bulky ? between(30, 48) : between(6, 24);
    const widthIn = bulky ? between(26, 40) : between(4, 18);
    const heightIn = bulky ? between(24, 36) : between(3, 16);
    const size = round((lengthIn * widthIn * heightIn) / 1728, 2);
    // lb per cu ft: most cartons are light goods; about 1 in 20 is dense (liquids, hardware)
    const dense = nextWeight() < 0.05;
    const density = dense ? uniform(20, 60) : uniform(2, 14);
    const weight = Math.max(0.5, round(size * density, 1));
    return { sku: `SKU-${String(i + 1).padStart(3, "0")}`, picksPerWeek, size, weight };
  });
}
