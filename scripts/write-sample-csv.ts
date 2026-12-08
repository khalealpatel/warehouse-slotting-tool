/* Writes the synthetic sample to public/ so it can be downloaded as a CSV template.
   Run: npm run sample:csv */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { skusToCsv } from "../src/lib/csv";
import { sampleSkus } from "../src/lib/sample";

const out = join(process.cwd(), "public", "sample-skus-synthetic.csv");
writeFileSync(out, skusToCsv(sampleSkus()) + "\n");
console.log(`Wrote ${out}`);
