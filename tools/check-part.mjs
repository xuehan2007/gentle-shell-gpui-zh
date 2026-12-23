// Validate one translated part against the upstream English catalog:
// key parity, no empty strings, identical placeholder sets, and no value that
// is still plain English (a copy of the source).
import { readFileSync } from "node:fs";

const [enPath, partPath, batchKeysPath] = process.argv.slice(2);
const en = JSON.parse(readFileSync(enPath, "utf8"));
const part = JSON.parse(readFileSync(partPath, "utf8"));
const keys = batchKeysPath ? JSON.parse(readFileSync(batchKeysPath, "utf8")) : Object.keys(en);

const problems = [];
const PH = /\{[^{}\s]*\}|%\d*\$?[sdif]|\\n/g;

// Keys whose surrounding whitespace is deliberately different in Chinese: the
// string is glued to a number or to another fragment, and Chinese neither puts
// a space before 前 nor needs the comma-space English uses before a year. Kept
// explicit so any *other* whitespace change still fails.
const WHITESPACE_MAY_DIFFER = new Set([
  "date.relative.ago",
  "date.full.before_year",
  "profiles.cell.na_suffix",
  "workspace.last_tab.title.suffix",
  "browser.profiles.clear_suffix",
  "genui.timeline.depends_mid",
]);

const phOf = (s) => (s.match(PH) || []).filter((x) => x !== "\\n").sort().join(",");
const nlOf = (s) => (s.match(/\n/g) || []).length;

const partKeys = new Set(Object.keys(part));
for (const key of keys) {
  if (!partKeys.has(key)) problems.push(`missing ${key}`);
  const es = en[key];
  const zh = part[key];
  if (zh === undefined) continue;
  if (typeof zh !== "string") problems.push(`${key}: not a string`);
  else if (zh === "") problems.push(`${key}: empty`);
  else {
    if (phOf(zh) !== phOf(es)) problems.push(`${key}: placeholder mismatch ${JSON.stringify(es)} -> ${JSON.stringify(zh)}`);
    if (nlOf(zh) !== nlOf(es)) problems.push(`${key}: newline count ${nlOf(es)} -> ${nlOf(zh)}`);
    if (!WHITESPACE_MAY_DIFFER.has(key)) {
      const lead = es.match(/^\s*/)[0].length, trail = es.match(/\s*$/)[0].length;
      const zlead = zh.match(/^\s*/)[0].length, ztrail = zh.match(/\s*$/)[0].length;
      if (lead !== zlead) problems.push(`${key}: leading whitespace ${lead} -> ${zlead} (${JSON.stringify(es)} -> ${JSON.stringify(zh)})`);
      if (trail !== ztrail) problems.push(`${key}: trailing whitespace ${trail} -> ${ztrail} (${JSON.stringify(es)} -> ${JSON.stringify(zh)})`);
    }
  }
}
for (const key of partKeys) if (!keys.includes(key)) problems.push(`extra key ${key}`);

// Untranslated copies: identical to English and holding a Latin letter, unless
// the English is a brand, command, key name or punctuation only.
const ALLOW = /^[\s\p{P}\p{S}0-9A-Za-z._\-/\\+#@<>[\]()]*$/u;
const latinWord = /[A-Za-z]{3,}/;
const copied = [];
for (const key of keys) {
  const es = en[key], zh = part[key];
  if (typeof zh !== "string" || zh === "") continue;
  if (zh === es && latinWord.test(es)) copied.push([key, es]);
}

console.log(JSON.stringify({ keys: keys.length, translated: Object.keys(part).length, problems: problems.length, copiedEnglish: copied.length }));
for (const p of problems.slice(0, 60)) console.log("PROBLEM", p);
for (const [key, v] of copied.slice(0, 80)) console.log("COPIED", key, JSON.stringify(v));
if (problems.length) process.exit(1);
