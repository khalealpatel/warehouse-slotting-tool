import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { CSV_COLUMNS, LAYOUT_COLUMNS, MAX_ERRORS, layoutToCsv, parseSkuCsv, skusToCsv } from "./csv";
import { sampleSkus } from "./sample";
import { runSlotting } from "./slotting";

const HEADER = CSV_COLUMNS.join(",");

describe("parseSkuCsv: good input", () => {
  it("accepts a clean file", () => {
    const res = parseSkuCsv(`${HEADER}\nA1,40,1.5,12\nB2,5,20,300\n`);
    expect(res.errors).toEqual([]);
    expect(res.skus).toEqual([
      { sku: "A1", picksPerWeek: 40, size: 1.5, weight: 12 },
      { sku: "B2", picksPerWeek: 5, size: 20, weight: 300 },
    ]);
  });

  it("handles header case, spaces, BOM, column order, extra columns, CRLF, and blank lines", () => {
    const csv = "﻿ Weight ,SKU,notes,Size,Picks_Per_Week\r\n\r\n12,A1,fragile,1.5,40\r\n\r\n";
    const res = parseSkuCsv(csv);
    expect(res.errors).toEqual([]);
    expect(res.skus).toEqual([{ sku: "A1", picksPerWeek: 40, size: 1.5, weight: 12 }]);
  });

  it("accepts quoted SKUs with commas and thousands separators in numbers", () => {
    const res = parseSkuCsv(`${HEADER}\n"BOX, LARGE","1,200",2,8`);
    expect(res.errors).toEqual([]);
    expect(res.skus[0]).toEqual({ sku: "BOX, LARGE", picksPerWeek: 1200, size: 2, weight: 8 });
  });

  it("does not read a decimal comma as a thousands separator", () => {
    expect(parseSkuCsv(`${HEADER}\n"A","1,5",1,1`).errors).toEqual(['Line 2: picks_per_week "1,5" is not a number.']);
  });

  it("allows zero picks", () => {
    expect(parseSkuCsv(`${HEADER}\nA,0,1,1`).errors).toEqual([]);
  });
});

describe("parseSkuCsv: bad input", () => {
  it("rejects an empty file", () => {
    expect(parseSkuCsv("").errors[0]).toMatch(/empty/);
    expect(parseSkuCsv("\n\n").errors[0]).toMatch(/empty/);
  });

  it("names missing columns", () => {
    expect(parseSkuCsv("sku,picks\nA,1").errors).toEqual([
      "Line 1: missing columns picks_per_week, size, weight. Expected header: sku,picks_per_week,size,weight.",
    ]);
  });

  it("rejects a header with no rows", () => {
    expect(parseSkuCsv(`${HEADER}\n`).errors).toEqual(["The file has a header but no SKU rows."]);
  });

  it("reports every bad row with its line number and rejects the whole file", () => {
    const csv = [HEADER, "A,10,1,5", "B,x,1,5", ",3,1,5", "A,2,1,5", "C,-1,0,abc", "D,4,2", "E,4,2,-3"].join("\n");
    const res = parseSkuCsv(csv);
    expect(res.skus).toEqual([]);
    expect(res.errors).toEqual([
      'Line 3: picks_per_week "x" is not a number.',
      "Line 4: sku is empty.",
      'Line 5: duplicate sku "A" (first on line 2).',
      'Line 6: picks_per_week must be 0 or more, got -1; size must be more than 0 cu ft, got 0; weight "abc" is not a number.',
      "Line 7: expected 4 fields, found 3; weight is empty.",
      "Line 8: weight must be more than 0 lb, got -3.",
    ]);
  });

  it("keeps file line numbers across blank lines", () => {
    expect(parseSkuCsv(`${HEADER}\n\nA,1,1,1\n\nB,bad,1,1`).errors).toEqual(['Line 5: picks_per_week "bad" is not a number.']);
  });

  it("stops listing after too many bad rows", () => {
    const rows = Array.from({ length: 80 }, (_, i) => `S${i},nope,1,1`);
    const res = parseSkuCsv([HEADER, ...rows].join("\n"));
    expect(res.errors).toHaveLength(MAX_ERRORS + 1);
    expect(res.errors.at(-1)).toMatch(/Stopped after 50/);
  });

  it("rejects more SKUs than the zones hold", () => {
    const heavy = Array.from({ length: 121 }, (_, i) => `H${i},1,1,80`);
    expect(parseSkuCsv([HEADER, ...heavy].join("\n")).errors).toEqual([
      "121 oversize or overweight SKUs but only 120 bulk slots (aisles 8 and 9).",
    ]);
  });
});

describe("CSV output", () => {
  it("round-trips the sample through the input format", () => {
    const skus = sampleSkus();
    expect(parseSkuCsv(skusToCsv(skus))).toEqual({ skus, errors: [] });
  });

  it("writes one layout row per SKU, fastest first, with steps that add up", () => {
    const result = runSlotting(sampleSkus());
    const out = Papa.parse<Record<string, string>>(layoutToCsv(result), { header: true });
    expect(out.meta.fields).toEqual([...LAYOUT_COLUMNS]);
    expect(out.data).toHaveLength(200);
    expect(out.data[0].rank).toBe("1");
    expect(out.data[0].location).toBe("A00-B00-L0");
    expect(out.data[0].zone).toBe("golden");
    const after = out.data.reduce((a, r) => a + Number(r.picks_per_week) * Number(r.steps), 0);
    const before = out.data.reduce((a, r) => a + Number(r.picks_per_week) * Number(r.random_steps), 0);
    expect(after).toBe(result.after);
    expect(before).toBe(result.before);
    expect(out.data.filter((r) => r.zone === "bulk").every((r) => r.location.startsWith("A08") || r.location.startsWith("A09"))).toBe(true);
    expect(new Set(out.data.map((r) => r.location)).size).toBe(200);
  });
});

describe("committed sample CSV", () => {
  it("matches the generator (run npm run sample:csv after changing it)", async () => {
    const { readFileSync } = await import("node:fs");
    const text = readFileSync(new URL("../../public/sample-skus-synthetic.csv", import.meta.url), "utf8");
    expect(parseSkuCsv(text)).toEqual({ skus: sampleSkus(), errors: [] });
  });
});
