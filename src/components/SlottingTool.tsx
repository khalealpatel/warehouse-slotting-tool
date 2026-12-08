"use client";

import { useId, useMemo, useRef, useState } from "react";
import { CSV_COLUMNS, layoutToCsv, parseSkuCsv } from "@/lib/csv";
import { BAYS, distance, slotLabel } from "@/lib/grid";
import { SAMPLE_LABEL, sampleSkus } from "@/lib/sample";
import { MAX_SLOT_SIZE_CU_FT, MAX_SLOT_WEIGHT_LB, type Sku } from "@/lib/sku";
import { runSlotting, type Placement } from "@/lib/slotting";
import { HeatLegend, HeatMap } from "./HeatMap";

type Source = { label: string; skus: Sku[]; synthetic: boolean; fileName: string };

const SAMPLE: Source = { label: SAMPLE_LABEL, skus: sampleSkus(), synthetic: true, fileName: "synthetic-sample" };
const PREVIEW_ROWS = 15;
const SHOWN_ERRORS = 12;

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const skuCount = (n: number) => `${n} SKU${n === 1 ? "" : "s"}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function zoneLabel(p: Placement): string {
  if (p.bulk) return `Bulk (${p.bulk.replace("+", " + ")})`;
  return p.to.level === 0 ? "Golden" : `Level ${p.to.level}`;
}

export function SlottingTool() {
  const [source, setSource] = useState<Source>(SAMPLE);
  const [errors, setErrors] = useState<{ file: string; list: string[] } | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const fileId = useId();

  const result = useMemo(() => runSlotting(source.skus), [source]);
  const max = useMemo(() => Math.max(1, ...result.heatRandom, ...result.heatVelocity), [result]);
  const cellSkus = useMemo(() => {
    const before = new Array<number>(result.heatRandom.length).fill(0);
    const after = new Array<number>(result.heatVelocity.length).fill(0);
    for (const p of result.placements) {
      before[p.from.aisle * BAYS + p.from.bay]++;
      after[p.to.aisle * BAYS + p.to.bay]++;
    }
    return { before, after };
  }, [result]);
  const rows = showAll ? result.placements : result.placements.slice(0, PREVIEW_ROWS);

  async function onFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    const parsed = parseSkuCsv(text);
    if (fileRef.current) fileRef.current.value = "";
    if (parsed.errors.length) {
      setErrors({ file: file.name, list: parsed.errors });
      return;
    }
    setErrors(null);
    setShowAll(false);
    setSource({
      label: `${file.name}: ${parsed.skus.length} SKUs`,
      skus: parsed.skus,
      synthetic: false,
      fileName: file.name.replace(/\.csv$/i, ""),
    });
  }

  function loadSample() {
    setErrors(null);
    setShowAll(false);
    setSource(SAMPLE);
  }

  const hoverText =
    hovered === null
      ? "Hover a bay to compare it across both layouts."
      : `Aisle ${Math.floor(hovered / BAYS)}, bay ${hovered % BAYS}: random ${fmt(result.heatRandom[hovered])} picks/week ` +
        `(${skuCount(cellSkus.before[hovered])}), velocity ${fmt(result.heatVelocity[hovered])} picks/week (${skuCount(cellSkus.after[hovered])}).`;

  return (
    <div className="flex flex-col gap-8">
      <section aria-label="Results" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Weekly pick distance (steps)" note="Picks/week x steps from the pack station.">
          <span className="text-stone-500">{fmt(result.before)}</span>
          <span className="mx-1.5 text-stone-400" aria-label="to">→</span>
          {fmt(result.after)}
        </Stat>
        <Stat label="Reduction" note="Random slotting to velocity slotting." strong>
          {pct(result.reduction)}
        </Stat>
        <Stat label="Picks from the golden zone" note="Share of weekly picks at level 0 in carton aisles.">
          <span className="text-stone-500">{pct(result.goldenShareBefore)}</span>
          <span className="mx-1.5 text-stone-400" aria-label="to">→</span>
          {pct(result.goldenShareAfter)}
        </Stat>
        <Stat label="Routed to bulk" note={`Over ${MAX_SLOT_SIZE_CU_FT} cu ft or over ${MAX_SLOT_WEIGHT_LB} lb.`}>
          {fmt(result.bulkCount)}
          <span className="ml-1 text-sm font-normal text-stone-500">of {fmt(result.skuCount)} SKUs</span>
        </Stat>
      </section>

      <section aria-labelledby="map-heading" className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="map-heading" className="text-lg font-semibold">
            Floor heat map
          </h2>
          <p className="text-sm text-stone-600">Same SKUs, same picks, two layouts. Darker = more picks per week.</p>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
          <figure className="flex flex-col gap-2">
            <figcaption className="text-center">
              <span className="font-medium">Before: random slotting</span>
              <span className="block text-sm text-stone-600">{fmt(result.before)} steps/week</span>
            </figcaption>
            <HeatMap title="Before: random slotting" heat={result.heatRandom} max={max} hovered={hovered} onHover={setHovered} />
          </figure>
          <figure className="flex flex-col gap-2">
            <figcaption className="text-center">
              <span className="font-medium">After: velocity slotting</span>
              <span className="block text-sm text-stone-600">{fmt(result.after)} steps/week</span>
            </figcaption>
            <HeatMap title="After: velocity slotting" heat={result.heatVelocity} max={max} hovered={hovered} onHover={setHovered} />
          </figure>
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <HeatLegend max={max} />
          <p className="min-h-10 text-center text-sm text-stone-700" aria-live="polite">
            {hoverText}
          </p>
        </div>
      </section>

      <section aria-labelledby="data-heading" className="flex flex-col gap-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-1">
          <h2 id="data-heading" className="text-lg font-semibold">
            SKU list
          </h2>
          <p className="text-sm text-stone-600">
            Now showing: <span className="font-medium text-stone-900">{source.label}</span>
            {source.synthetic ? (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">synthetic</span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <label
            htmlFor={fileId}
            className="inline-flex min-h-10 cursor-pointer items-center rounded-lg bg-stone-900 px-4 text-sm font-medium text-white hover:bg-stone-700 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blue-600"
          >
            Upload CSV
            <input
              ref={fileRef}
              id={fileId}
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
          </label>
          <Button onClick={() => download(`${source.fileName}-slotted-layout.csv`, layoutToCsv(result) + "\n")}>
            Download slotted layout CSV
          </Button>
          <Button onClick={loadSample} disabled={source.synthetic}>
            Load sample
          </Button>
          <a
            href="/sample-skus-synthetic.csv"
            download
            className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-blue-700 underline-offset-2 hover:underline"
          >
            Get the sample CSV (template)
          </a>
        </div>
        <p className="text-sm text-stone-600">
          Columns: <code className="rounded bg-stone-100 px-1 py-0.5 text-stone-900">{CSV_COLUMNS.join(", ")}</code>. Size in
          cubic feet, weight in pounds. Up to 480 carton SKUs and 120 bulk SKUs. The file is read in your browser; nothing is
          uploaded to a server.
        </p>
        {errors ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm">
            <p className="font-medium text-red-800">
              {errors.list.length} problem{errors.list.length > 1 ? "s" : ""} in {errors.file}. Nothing was changed; still
              showing the previous list.
            </p>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-stone-800">
              {errors.list.slice(0, SHOWN_ERRORS).map((e) => (
                <li key={e}>{e}</li>
              ))}
              {errors.list.length > SHOWN_ERRORS ? <li>and {errors.list.length - SHOWN_ERRORS} more</li> : null}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="table-heading" className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
        <h2 id="table-heading" className="text-lg font-semibold">
          Slotted layout
        </h2>
        <p className="mt-1 text-sm text-stone-600">Ranked by picks per week. Steps are one-way from the pack station.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">Each SKU with its random slot and its velocity slot, fastest movers first.</caption>
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500">
                <th scope="col" className="px-2 py-2 font-medium">#</th>
                <th scope="col" className="px-2 py-2 font-medium">SKU</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Picks/wk</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Size (cu ft)</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Weight (lb)</th>
                <th scope="col" className="px-2 py-2 font-medium">Zone</th>
                <th scope="col" className="px-2 py-2 font-medium">Random → velocity slot</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Steps</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">Steps saved/wk</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((p) => (
                <tr key={p.sku.sku} className="border-b border-stone-100 hover:bg-stone-50">
                  <td className="px-2 py-2 text-stone-500">{p.rank}</td>
                  <td className="whitespace-nowrap px-2 py-2 font-mono text-xs">{p.sku.sku}</td>
                  <td className="px-2 py-2 text-right">{fmt(p.sku.picksPerWeek)}</td>
                  <td className="px-2 py-2 text-right">{p.sku.size.toFixed(2)}</td>
                  <td className="px-2 py-2 text-right">{p.sku.weight.toFixed(1)}</td>
                  <td className="whitespace-nowrap px-2 py-2">{zoneLabel(p)}</td>
                  <td className="whitespace-nowrap px-2 py-2 font-mono text-xs">
                    <span className="text-stone-500">{slotLabel(p.from)}</span> → {slotLabel(p.to)}
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-right">
                    <span className="text-stone-500">{distance(p.from)}</span> → {distance(p.to)}
                  </td>
                  <td className="px-2 py-2 text-right">{fmt(p.saved)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.placements.length > PREVIEW_ROWS ? (
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            aria-expanded={showAll}
            className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-stone-300 px-4 text-sm font-medium hover:bg-stone-50"
          >
            {showAll ? `Show top ${PREVIEW_ROWS}` : `Show all ${result.placements.length}`}
          </button>
        ) : null}
      </section>
    </div>
  );
}

function Stat({ label, note, strong, children }: { label: string; note: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <div className={`rounded-2xl border p-4 ${strong ? "border-blue-200 bg-blue-50" : "border-stone-200 bg-white"}`}>
      <p className="text-sm text-stone-600">{label}</p>
      <p className={`mt-1 text-2xl font-semibold tabular-nums ${strong ? "text-blue-900" : "text-stone-900"}`}>{children}</p>
      <p className="mt-1 text-xs text-stone-500">{note}</p>
    </div>
  );
}

function Button({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-10 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-50 disabled:cursor-default disabled:opacity-50"
    >
      {children}
    </button>
  );
}
