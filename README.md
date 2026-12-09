# warehouse-slotting-tool

[![CI](https://github.com/khalealpatel/warehouse-slotting-tool/actions/workflows/ci.yml/badge.svg)](https://github.com/khalealpatel/warehouse-slotting-tool/actions/workflows/ci.yml)

Velocity slotting for a warehouse pick area: rank SKUs by picks per week, put the fast movers in the golden-zone slots nearest the pack station, and measure the walking it saves.

![Before and after floor heat maps: random slotting spreads picks across the building; velocity slotting packs them next to the pack station](docs/heatmap.png)

**Live demo:** https://warehouse-slotting-tool-puce.vercel.app

**On my portfolio:** [khalealpatel.com/projects/warehouse-slotting](https://khalealpatel.com/projects/warehouse-slotting)

The screenshot and every number below come from **synthetic sample data**: 200 generated SKUs from a fixed seed. It is not a real warehouse.

## Quickstart

```bash
git clone https://github.com/khalealpatel/warehouse-slotting-tool.git && cd warehouse-slotting-tool
npm install
npm run dev
```

Open http://localhost:3000. `npm test` runs the test suite.

## The problem

Pickers walk too far when fast-moving items sit at the back of the building. Pick volume is lopsided: in most catalogs a small share of SKUs carries most of the picks. If those SKUs sit in random slots, every picker walks past slow movers all day to reach them.

## Results on the synthetic sample

200 SKUs, 3,927 picks per week, 10 aisle x 20 bay x 3 level grid. Pinned by a regression test in [`src/lib/sample.test.ts`](src/lib/sample.test.ts).

| Measure | Random slotting (before) | Velocity slotting (after) |
|---|---:|---:|
| Weekly pick distance | 58,415 steps | 16,850 steps |
| Reduction | | **71.2%** |
| Average steps per pick | 14.9 | 4.3 |
| Picks served from the golden zone | 26.0% | 67.6% |
| SKUs routed to bulk | 19 | 19 |
| SKUs that change slot | | 199 of 200 |

Sample shape: the top 20% of SKUs carry 69.5% of picks. 16 SKUs are oversize (and also over 50 lb); 3 more are small but over 50 lb.

**About the portfolio number.** This model is ported from the slotting sample on my portfolio site, which reports a 72.1% cut (60,095 to 16,762 steps). That run is reproducible from the portfolio code, but it routed to bulk on volume only. This repo adds the weight rule the CSV format calls for, which sends 3 more SKUs to bulk and changes both layouts. The result here is 71.2% (58,415 to 16,850). The numbers are reported as the code produces them, not tuned to match.

The sample fills 200 of 600 slots, so velocity slotting can pack everything near the pack station. A fuller building, or a real current layout that is already partly sensible, will show a smaller cut.

## Using your own data

Upload a CSV with these columns (any order, extra columns ignored):

| Column | Meaning |
|---|---|
| `sku` | SKU code, unique |
| `picks_per_week` | Picks per week, 0 or more |
| `size` | Cubic feet, more than 0 |
| `weight` | Pounds, more than 0 |

[`public/sample-skus-synthetic.csv`](public/sample-skus-synthetic.csv) is a ready-made template. The file is parsed in the browser; nothing is sent to a server. A file with any bad row is rejected whole and each problem is listed by line number, for example:

```
Line 3: picks_per_week "x" is not a number.
Line 5: duplicate sku "A" (first on line 2).
Line 6: size must be more than 0 cu ft, got 0.
```

**Download slotted layout CSV** gives one row per SKU, fastest first: `rank, sku, picks_per_week, size, weight, zone, bulk_reason, location, steps, random_location, random_steps, weekly_steps_saved`. Locations read `A03-B12-L1` (aisle 3, bay 12, level 1).

## Method

| Piece | Rule |
|---|---|
| Grid | 10 aisles x 20 bays x 3 levels = 600 slots, one SKU per slot. Pack station at aisle 0, bay 0. |
| Zones | Aisles 0 to 7: carton slots (480). Aisles 8 and 9: bulk (120). |
| Golden zone | Level 0, treated as waist-to-shoulder height. Carton aisles only. |
| Steps | `aisle + bay + 2 x level`: one step per aisle or bay from the pack station, plus 2 per level above the golden zone for the reach. |
| Weekly pick distance | Sum over SKUs of `picks_per_week x steps`. |
| Bulk routing | Over 12 cu ft (oversize) or over 50 lb (overweight) goes to bulk, under both layouts. |
| Before | Random: each SKU gets a random free slot in its zone. Seeded (42), so it is repeatable. |
| After | Velocity: sort by picks per week, highest first (ties by SKU code). Each SKU takes the nearest free slot in its zone. Ties go to the golden level, then lower aisle, then lower bay. |
| Heat map | Picks per week per bay, summed over the 3 levels. One blue scale shared by both maps, square-root so a few hot bays do not wash out the rest. |

Sample generator ([`src/lib/sample.ts`](src/lib/sample.ts)): picks per week are Pareto (shape 1.16, minimum 4, cap 2,500). About 6% of SKUs get bulky dimensions. Size is length x width x height / 1,728. Weight is size x a density draw from a separate seeded stream (2 to 14 lb/cu ft, or 20 to 60 for about 1 in 20 dense items).

## Architecture

```
src/
  lib/                  pure TypeScript, no React, all unit-tested
    grid.ts             grid constants, step distance, golden zone, location codes
    sku.ts              SKU type, oversize/overweight bulk routing
    slotting.ts         random and velocity policies, scoring, heat grid, results
    sample.ts           seeded synthetic 200-SKU sample
    csv.ts              CSV parse + validation (papaparse), layout export
    rng.ts              seeded PRNG (mulberry32)
    *.test.ts           vitest
  components/
    SlottingTool.tsx    client component: stats, upload/download, table
    HeatMap.tsx         SVG floor heat map and legend
  app/                  Next.js App Router page and layout
public/sample-skus-synthetic.csv   generated by `npm run sample:csv`
.github/workflows/ci.yml           lint, typecheck, test, build on every push and PR
```

Everything runs client-side; the page is statically prerendered, so the Vercel deploy needs no server or environment variables.

## Tests

47 vitest tests across distance math, the grid, bulk routing, both policies, scoring, the sample, and CSV parsing and export. CI runs `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

## Limitations

- **Synthetic data.** The sample is generated. It shows how the method behaves, not what a given building would save.
- **Distance is a proxy.** One-way Manhattan steps to a single pack station. No real aisle geometry (cross-aisles, aisle ends, one-way rules), no return trip, no batch or multi-line orders, no pick-path routing.
- **Random is a weak baseline.** A real building is rarely random. The honest "before" is your current slot map, which this version cannot load yet.
- **Simple golden zone.** Level 0 is treated as the ideal height and each level up costs a flat 2 steps. Real racks often have a floor level below the golden zone too.
- **Slot fit is two cutoffs.** One SKU per slot; 12 cu ft and 50 lb thresholds. No cube fit, slot sizes, replenishment quantities, or heavy-low rule inside the bulk zone.
- **No moving cost.** 199 of 200 SKUs move. The labor to re-slot, and whether the saving pays it back, is not modeled.
- **Static demand.** One picks-per-week number per SKU, no seasonality or trend.

## Next steps

1. Accept the current slot map as the "before", so the saving is measured against reality, not random.
2. Limit moves: re-slot only the SKUs whose move pays back within N weeks, and output a move list.
3. Product affinity: keep items often picked together near each other.
4. Real layout geometry: cross-aisles, multiple pack stations, travel along aisles rather than straight lines.
5. Ergonomics: heavy items low, cube-based slot capacity.
6. Seasonal re-slotting from weekly pick history instead of one average.

## License

[MIT](LICENSE)
