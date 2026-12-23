// Report how a newer upstream catalog differs from what this overlay translates.
//
//   node scripts/report-gaps.mjs <path to upstream en.json> [--json]
//
// Used by `.github/workflows/sync-upstream.yml` to say, in the issue it opens,
// exactly what a build for a newer upstream would be missing: keys nobody
// translated yet (which fall back to English, the catalog's own rule), keys this
// overlay translates that upstream dropped, and placeholders that no longer line
// up. Exit code 1 when anything needs a person's attention.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const PARTS = join(ROOT, "locales", "parts");
const REFERENCE = join(ROOT, "locales", "en.reference.json");

const target = process.argv[2];
if (!target) {
  console.error("usage: node scripts/report-gaps.mjs <upstream en.json> [--json]");
  process.exit(2);
}
const asJson = process.argv.includes("--json");

const upstream = JSON.parse(readFileSync(resolve(target), "utf8"));
const reference = existsSync(REFERENCE) ? JSON.parse(readFileSync(REFERENCE, "utf8")) : {};

const translated = new Map();
for (const name of readdirSync(PARTS).sort()) {
  if (!name.endsWith(".json")) continue;
  for (const [key, text] of Object.entries(JSON.parse(readFileSync(join(PARTS, name), "utf8")))) {
    translated.set(key, text);
  }
}

const PH = /\{[^{}\s]*\}|%\d*\$?[sdif]/g;
const placeholders = (text) => (text.match(PH) || []).sort().join(",");

const upstreamKeys = Object.keys(upstream);
const missing = upstreamKeys.filter((key) => !translated.has(key));
const dropped = [...translated.keys()].filter((key) => !(key in upstream));
const changedPlaceholders = upstreamKeys
  .filter((key) => translated.has(key))
  .filter((key) => placeholders(upstream[key]) !== placeholders(translated.get(key)))
  .map((key) => ({ key, english: placeholders(upstream[key]), chinese: placeholders(translated.get(key)) }));
const changedEnglish = upstreamKeys.filter(
  (key) => key in reference && reference[key] !== upstream[key] && translated.has(key),
);

const report = {
  upstreamKeys: upstreamKeys.length,
  translatedKeys: translated.size,
  fallBackToEnglish: missing.length,
  missing: missing.slice(0, 200),
  dropped: dropped.slice(0, 200),
  changedPlaceholders,
  englishChanged: changedEnglish.slice(0, 200),
  clean: missing.length === 0 && dropped.length === 0 && changedPlaceholders.length === 0,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const lines = [];
  lines.push(`upstream keys: ${report.upstreamKeys}`);
  lines.push(`translated keys: ${report.translatedKeys}`);
  lines.push(
    report.clean
      ? "catalog: every upstream key this overlay translates is still current"
      : `catalog: ${missing.length} new key(s) fall back to English, ${dropped.length} key(s) to drop, ` +
        `${changedPlaceholders.length} placeholder mismatch(es), ${changedEnglish.length} English rewording(s)`,
  );
  if (missing.length) {
    lines.push("", "New keys, shown in English until translated:");
    for (const key of missing.slice(0, 200)) lines.push(`  ${key}\t${JSON.stringify(upstream[key])}`);
    if (missing.length > 200) lines.push(`  … and ${missing.length - 200} more`);
  }
  if (dropped.length) {
    lines.push("", "Keys this overlay translates that upstream no longer has (delete them from locales/parts/):");
    for (const key of dropped.slice(0, 200)) lines.push(`  ${key}`);
  }
  if (changedPlaceholders.length) {
    lines.push("", "Placeholders that no longer line up (the Chinese text must use the same ones):");
    for (const { key, english, chinese } of changedPlaceholders) {
      lines.push(`  ${key}: upstream {${english}} vs zh-CN {${chinese}}`);
    }
  }
  if (changedEnglish.length) {
    lines.push("", "English wording changed; the Chinese may need a look (still a valid translation):");
    for (const key of changedEnglish.slice(0, 200)) lines.push(`  ${key}`);
  }
  console.log(lines.join("\n"));
}

process.exit(report.clean ? 0 : 1);
