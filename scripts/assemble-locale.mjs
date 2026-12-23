// Assemble reviewed Chinese parts. Future English changes are omitted so the
// upstream catalog falls back to current English rather than stale Chinese.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const reference = JSON.parse(readFileSync(join(ROOT, "locales/en.reference.json"), "utf8"));
const english = JSON.parse(readFileSync(flag("--order") ?? join(ROOT, "locales/en.reference.json"), "utf8"));
const out = flag("--out") ?? join(ROOT, "locales/zh-CN.json");
const source = new Map();
for (const name of readdirSync(join(ROOT, "locales/parts")).sort()) {
  if (!name.endsWith(".json")) continue;
  const part = JSON.parse(readFileSync(join(ROOT, "locales/parts", name), "utf8"));
  for (const [key, value] of Object.entries(part)) {
    if (source.has(key)) throw new Error(`Duplicate key ${key}`);
    if (typeof value !== "string" || !value.trim()) throw new Error(`Empty or invalid translation ${key}`);
    source.set(key, value);
  }
}
const placeholders = value => (value.match(/\{[^{}\s]*\}|%\d*\$?[sdif]/g) ?? []).sort().join("\n");
const translated = {}, fallback = [], dropped = [];
for (const [key, value] of Object.entries(english)) {
  if (!source.has(key) || reference[key] !== value) { fallback.push(key); continue; }
  const chinese = source.get(key);
  if (placeholders(value) !== placeholders(chinese)) throw new Error(`Placeholder mismatch ${key}`);
  translated[key] = chinese;
}
for (const key of source.keys()) if (!(key in english)) dropped.push(key);
const isBaseline = Object.keys(english).length === Object.keys(reference).length && Object.entries(english).every(([k,v]) => reference[k] === v);
if (isBaseline && (fallback.length || dropped.length)) throw new Error(`Baseline is incomplete: ${fallback.length} missing, ${dropped.length} extra`);
const text = JSON.stringify(translated, null, 2) + "\n";
if (args.includes("--check")) {
  if (!existsSync(out) || readFileSync(out, "utf8") !== text) throw new Error("Committed catalog differs from reviewed parts");
} else {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  if (flag("--order")) writeFileSync(join(dirname(out), "zh-CN.gaps.json"), JSON.stringify({ translated: Object.keys(translated).length, total: Object.keys(english).length, fallback, dropped }, null, 2) + "\n");
}
console.log(`Chinese: ${Object.keys(translated).length}/${Object.keys(english).length}; English fallback: ${fallback.length}; removed upstream: ${dropped.length}`);
