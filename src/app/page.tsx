import { SlottingTool } from "@/components/SlottingTool";

const REPO = "https://github.com/khalealpatel/warehouse-slotting-tool";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-medium text-blue-700">Warehouse layout · velocity slotting</p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Warehouse Slotting Tool</h1>
        <p className="max-w-3xl text-stone-700">
          Pickers walk too far when fast-moving items sit at the back of the building. This tool ranks SKUs by picks per
          week and puts the fast movers in golden-zone slots nearest the pack station, routes oversize and overweight
          items to bulk, and measures the weekly walking it saves against a random layout.
        </p>
        <p className="max-w-3xl text-sm text-stone-600">
          Loaded with <strong className="font-medium text-stone-800">synthetic sample data</strong> (200 generated SKUs, not a
          real warehouse) on a 10 aisle x 20 bay x 3 level grid. Upload your own CSV to re-slot it.
        </p>
      </header>

      <SlottingTool />

      <section aria-labelledby="method-heading" className="flex flex-col gap-3 text-sm text-stone-700">
        <h2 id="method-heading" className="text-lg font-semibold text-stone-900">
          How it works
        </h2>
        <ul className="flex max-w-3xl list-disc flex-col gap-1.5 pl-5">
          <li>
            <strong>Grid:</strong> 600 slots (10 aisles x 20 bays x 3 levels), one SKU per slot. The pack station is at
            aisle 0, bay 0. Aisles 8 and 9 are the bulk zone.
          </li>
          <li>
            <strong>Steps:</strong> aisle + bay from the pack station, plus 2 steps per level above level 0 (the golden
            zone, waist to shoulder height). Weekly pick distance is picks per week x steps, summed over SKUs.
          </li>
          <li>
            <strong>Bulk routing:</strong> anything over 12 cu ft or over 50 lb goes to the bulk aisles under both layouts.
          </li>
          <li>
            <strong>Before:</strong> each SKU in a random free slot in its zone (fixed seed, so it is repeatable).{" "}
            <strong>After:</strong> SKUs ranked by picks per week; each takes the nearest free slot in its zone, golden
            level first on ties.
          </li>
          <li>
            <strong>Limits:</strong> one-way distance to a single pack station, no batching or pick-path routing, no slot
            capacity beyond the size and weight cutoffs. See the README for the full list.
          </li>
        </ul>
        <p>
          Source, tests, and method:{" "}
          <a href={REPO} className="font-medium text-blue-700 underline-offset-2 hover:underline">
            github.com/khalealpatel/warehouse-slotting-tool
          </a>
          . MIT licensed.
        </p>
      </section>
    </main>
  );
}
