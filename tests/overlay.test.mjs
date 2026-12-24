import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chineseVersion, EDITS } from "../overlay/edits.mjs";
const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const read = f => JSON.parse(readFileSync(join(root, f), "utf8"));
const node = (...args) => execFileSync(process.execPath, args, { cwd: root, encoding: "utf8" });
test("Chinese version increases with upstream stable versions and local revisions", () => {
  assert.equal(chineseVersion("v0.1.37", 0), "0.1.37000");
  assert.equal(chineseVersion("v0.1.37", 1), "0.1.37001");
  assert.equal(chineseVersion("v0.1.38", 0), "0.1.38000");
  assert.throws(() => chineseVersion("v0.1.37-beta", 0));
  assert.throws(() => chineseVersion("v0.1.37", 1000));
});
test("Baseline catalog is complete and assembled from reviewed parts", () => {
  node("scripts/assemble-locale.mjs", "--check");
  node("scripts/report-gaps.mjs", "locales/en.reference.json");
  const en = read("locales/en.reference.json"), zh = read("locales/zh-CN.json");
  assert.deepEqual(Object.keys(zh), Object.keys(en));
  const ph = v => (v.match(/\{[^{}\s]*\}|%\d*\$?[sdif]/g) ?? []).sort();
  for (const k of Object.keys(en)) {
    assert.equal(typeof zh[k], "string", k);
    assert.ok(zh[k].length > 0, k);
    assert.deepEqual(ph(zh[k]), ph(en[k]), k);
  }
});
test("New, changed and removed upstream strings safely use current English fallback", () => {
  const dir = mkdtempSync(join(root, ".test-"));
  try {
    const en = read("locales/en.reference.json");
    const keys = Object.keys(en);
    en[keys[0]] += " changed upstream";
    delete en[keys[1]];
    en["future.new.label"] = "New label {name}";
    writeFileSync(join(dir, "en.json"), JSON.stringify(en));
    node("scripts/assemble-locale.mjs", "--order", join(dir, "en.json"), "--out", join(dir, "zh.json"));
    const zh = JSON.parse(readFileSync(join(dir, "zh.json")));
    const gaps = JSON.parse(readFileSync(join(dir, "zh-CN.gaps.json")));
    assert.ok(!(keys[0] in zh));
    assert.ok(!(keys[1] in zh));
    assert.ok(!("future.new.label" in zh));
    assert.deepEqual(gaps.fallback, [keys[0], "future.new.label"]);
    assert.ok(gaps.dropped.includes(keys[1]));
    assert.equal(gaps.total, Object.keys(en).length);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("Updater overlay only changes channel addresses, not checksum verification", () => {
  const updater = EDITS.filter(e => e.file.includes("app_update/") && e.what.includes("Chinese repository"));
  assert.equal(updater.length, 2);
  for (const e of updater) for (const change of e.edits) {
    assert.match(change.find, /Gentleman-Programming\/gentle-shell-gpui/);
    assert.match(change.replace, /xuehan2007\/gentle-shell-gpui-zh/);
    assert.doesNotMatch(change.replace, /verify_digest|parse_sums|unsafe/);
  }
});
