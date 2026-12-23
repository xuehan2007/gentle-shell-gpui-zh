// Dump en.json into translatable batches, grouped by key prefix so terminology
// stays consistent inside one batch. Usage: node dump-batches.mjs <outDir> [maxKeys]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const [outDir, maxArg] = process.argv.slice(2);
const maxKeys = Number(maxArg || 280);
mkdirSync(outDir, { recursive: true });

const en = JSON.parse(readFileSync("crates/core/locales/en.json", "utf8"));
const keys = Object.keys(en);

// Group by the first two dotted segments so one batch is one screen area.
const groups = new Map();
for (const key of keys) {
  const prefix = key.split(".").slice(0, 2).join(".");
  if (!groups.has(prefix)) groups.set(prefix, []);
  groups.get(prefix).push(key);
}

const batches = [];
let current = [];
for (const [prefix, ks] of groups) {
  if (current.length && current.length + ks.length > maxKeys) {
    batches.push(current);
    current = [];
  }
  current.push(...ks);
}
if (current.length) batches.push(current);

const index = [];
batches.forEach((batch, i) => {
  const name = `batch-${String(i + 1).padStart(2, "0")}`;
  const lines = batch.map((k) => `${k}\t${JSON.stringify(en[k])}`);
  writeFileSync(join(outDir, `${name}.tsv`), lines.join("\n") + "\n");
  writeFileSync(
    join(outDir, `${name}.keys.json`),
    JSON.stringify(batch, null, 1),
  );
  index.push({ name, count: batch.length, first: batch[0], last: batch[batch.length - 1] });
});
writeFileSync(join(outDir, "index.json"), JSON.stringify(index, null, 1));
console.log(index.map((b) => `${b.name}: ${b.count} (${b.first} … ${b.last})`).join("\n"));
console.log(`total batches: ${batches.length}, keys: ${keys.length}`);
