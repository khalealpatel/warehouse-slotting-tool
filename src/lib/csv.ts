/* CSV in and out. Input columns: sku, picks_per_week, size (cu ft), weight (lb).
   Every bad row is reported with its line number; a file with any error is
   rejected whole, so a layout is never built from a silently partial list. */

import Papa from "papaparse";
import { distance, slotLabel } from "./grid";
import { CapacityError, zones, type SlottingResult } from "./slotting";
import type { Sku } from "./sku";

export const CSV_COLUMNS = ["sku", "picks_per_week", "size", "weight"] as const;
export const MAX_ERRORS = 50;

export type ParseResult = { skus: Sku[]; errors: string[] };

const NUMERIC = [
  { col: "picks_per_week", min: 0, inclusive: true, unit: "" },
  { col: "size", min: 0, inclusive: false, unit: " cu ft" },
  { col: "weight", min: 0, inclusive: false, unit: " lb" },
] as const;

/** Number() plus thousands separators ("1,200"). "1,5" stays invalid rather than becoming 15. */
function toNumber(raw: string): number {
  return Number(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw) ? raw.replace(/,/g, "") : raw);
}

function normalizeHeader(h: string): string {
  return h.replace(/^﻿/, "").trim().toLowerCase();
}

/** Parses and validates a SKU CSV. Returns SKUs only when there are no errors. */
export function parseSkuCsv(text: string): ParseResult {
  const parsed = Papa.parse<string[]>(text, { header: false, skipEmptyLines: false });
  const lines = parsed.data;
  const isBlank = (row: string[]) => row.every((cell) => String(cell ?? "").trim() === "");

  const headerIndex = lines.findIndex((row) => !isBlank(row));
  if (headerIndex === -1) return { skus: [], errors: ["The file is empty. Expected a header row: " + CSV_COLUMNS.join(",") + "."] };

  const header = lines[headerIndex].map(normalizeHeader);
  const missing = CSV_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length)
    return {
      skus: [],
      errors: [
        `Line ${headerIndex + 1}: missing column${missing.length > 1 ? "s" : ""} ${missing.join(", ")}. ` +
          `Expected header: ${CSV_COLUMNS.join(",")}.`,
      ],
    };
  const dupCols = header.filter((h, i) => h && header.indexOf(h) !== i && (CSV_COLUMNS as readonly string[]).includes(h));
  if (dupCols.length) return { skus: [], errors: [`Line ${headerIndex + 1}: column ${dupCols[0]} appears more than once.`] };

  const at = Object.fromEntries(CSV_COLUMNS.map((c) => [c, header.indexOf(c)])) as Record<(typeof CSV_COLUMNS)[number], number>;
  const errors: string[] = [];
  const skus: Sku[] = [];
  const seen = new Map<string, number>();

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const row = lines[i];
    if (isBlank(row)) continue;
    const line = i + 1;
    const cell = (c: (typeof CSV_COLUMNS)[number]) => String(row[at[c]] ?? "").trim();
    const rowErrors: string[] = [];

    if (row.length < header.length) rowErrors.push(`expected ${header.length} fields, found ${row.length}`);

    const sku = cell("sku");
    if (!sku) rowErrors.push("sku is empty");
    else if (seen.has(sku)) rowErrors.push(`duplicate sku "${sku}" (first on line ${seen.get(sku)})`);

    const values: Record<string, number> = {};
    for (const { col, min, inclusive, unit } of NUMERIC) {
      const raw = cell(col);
      const v = toNumber(raw);
      if (raw === "") rowErrors.push(`${col} is empty`);
      else if (!Number.isFinite(v)) rowErrors.push(`${col} "${raw}" is not a number`);
      else if (inclusive ? v < min : v <= min)
        rowErrors.push(`${col} must be ${inclusive ? `${min} or more` : `more than ${min}`}${unit}, got ${raw}`);
      values[col] = v;
    }

    if (rowErrors.length) {
      errors.push(`Line ${line}: ${rowErrors.join("; ")}.`);
      if (errors.length >= MAX_ERRORS) {
        errors.push(`Stopped after ${MAX_ERRORS} bad rows. Fix these and upload again.`);
        break;
      }
      continue;
    }
    seen.set(sku, line);
    skus.push({ sku, picksPerWeek: values.picks_per_week, size: values.size, weight: values.weight });
  }

  if (!errors.length && skus.length === 0) errors.push("The file has a header but no SKU rows.");
  if (!errors.length) {
    try {
      zones(skus);
    } catch (err) {
      if (err instanceof CapacityError) errors.push(err.message);
      else throw err;
    }
  }
  return { skus: errors.length ? [] : skus, errors };
}

/** CSV of SKUs in the input format (used for the sample download). */
export function skusToCsv(skus: Sku[]): string {
  return Papa.unparse({
    fields: [...CSV_COLUMNS],
    data: skus.map((s) => [s.sku, s.picksPerWeek, s.size, s.weight]),
  });
}

export const LAYOUT_COLUMNS = [
  "rank",
  "sku",
  "picks_per_week",
  "size",
  "weight",
  "zone",
  "bulk_reason",
  "location",
  "steps",
  "random_location",
  "random_steps",
  "weekly_steps_saved",
] as const;

/** The slotted layout: one row per SKU, fastest first, with its velocity slot and the random baseline. */
export function layoutToCsv(result: SlottingResult): string {
  return Papa.unparse({
    fields: [...LAYOUT_COLUMNS],
    data: result.placements.map((p) => [
      p.rank,
      p.sku.sku,
      p.sku.picksPerWeek,
      p.sku.size,
      p.sku.weight,
      p.bulk ? "bulk" : p.to.level === 0 ? "golden" : "upper",
      p.bulk ?? "",
      slotLabel(p.to),
      distance(p.to),
      slotLabel(p.from),
      distance(p.from),
      p.saved,
    ]),
  });
}
