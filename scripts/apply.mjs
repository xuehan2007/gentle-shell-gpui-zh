// Build the source tree this overlay compiles: a pinned upstream checkout plus
// the Chinese overlay on top of it.
//
//   node scripts/apply.mjs <work-dir> [--tag vX.Y.Z] [--revision N] [--offline-src DIR]
//
// <work-dir> is wiped and rebuilt. Sources come from `gentle-shell-gpui.git`
// (a `git archive` of the tag, so no `.git` and no submodules) unless
// `--offline-src` names an existing checkout of the same tag to copy instead.
//
// What it changes, and nothing else:
//   * `overlay/edits.mjs`'s edits, each anchored on text that must still exist;
//   * `crates/core/locales/zh-CN.json`, assembled from `locales/parts/`;
//   * `[workspace.package] version` and the workspace crates' `Cargo.lock`
//     entries, so `cargo build --locked` accepts the Chinese version.
//
// It fails instead of guessing: a moved anchor, a missing key or a locale that
// is no longer whole stops the build and says what changed.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { ADDED, EDITS, chineseVersion } from "../overlay/edits.mjs";

const ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), ".."));
const config = JSON.parse(readFileSync(join(ROOT, "overlay.config.json"), "utf8"));

function arg(name, fallback) {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] : fallback;
}

const work = process.argv[2] && !process.argv[2].startsWith("--") ? resolve(process.argv[2]) : null;
if (!work) {
  console.error("usage: node scripts/apply.mjs <work-dir> [--tag vX.Y.Z] [--revision N] [--offline-src DIR]");
  process.exit(2);
}
const tag = arg("--tag", config.upstream.pinnedTag);
const revision = Number(arg("--revision", config.chinese.revision));
const offline = arg("--offline-src", null);
const expectedCommit = arg("--commit", tag === config.upstream.pinnedTag ? config.upstream.pinnedCommit : null);
if (!/^v?\d+\.\d+\.\d+$/.test(tag) || !/^[a-f0-9]{40}$/.test(expectedCommit ?? "")) throw new Error("A stable tag and exact 40-character --commit are required");
if (work === ROOT || ROOT.startsWith(work + sep)) throw new Error("Refusing to replace the overlay repository");
// The version the build reports. By default it is derived from the pinned tag
// and the Chinese revision (`chineseVersion`); the release workflow passes
// `--version` with the tag it is publishing, and that must be a stable X.Y.Z —
// the updater's own `stable_parts` refuses anything else.
const asserted = arg("--version", null);
let version;
if (asserted === null) {
  version = chineseVersion(tag, revision);
} else {
  if (!/^\d+\.\d+\.\d+$/.test(asserted)) {
    console.error(`--version ${asserted} is not a stable X.Y.Z`);
    process.exit(1);
  }
  version = asserted;
}

const sh = (command, args, options = {}) =>
  execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...options });

// 1. The upstream tree.
if (existsSync(work)) throw new Error(`Output already exists: ${work}; choose a new empty destination`);
mkdirSync(work, { recursive: true });
const ref = `${tag}^{commit}`;
const remote = `https://github.com/${config.upstream.repository}.git`;

if (offline) {
  const source = resolve(offline);
  const head = sh("git", ["-C", source, "rev-parse", "HEAD"]).trim();
  const pinned = sh("git", ["-C", source, "rev-parse", `${tag}^{commit}`]).trim();
  if (head !== pinned || pinned !== expectedCommit) {
    throw new Error(`${offline} is at ${head}, not ${tag} (${pinned})`);
  }
  cpSync(source, work, {
    recursive: true,
    filter: (from) => !from.split(sep).some((part) => [".git", "target", "node_modules"].includes(part)),
  });
} else {
  sh("git", ["init", work]);
  sh("git", ["-C", work, "config", "core.autocrlf", "false"]);
  sh("git", ["-C", work, "remote", "add", "origin", remote]);
  sh("git", ["-C", work, "fetch", "--depth=1", "origin", `refs/tags/${tag}`]);
  const actual = sh("git", ["-C", work, "rev-parse", "FETCH_HEAD^{commit}"]).trim();
  if (actual !== expectedCommit) throw new Error(`Tag moved: ${tag} resolved to ${actual}, expected ${expectedCommit}`);
  sh("git", ["-C", work, "checkout", "--detach", actual]);
  rmSync(join(work, ".git"), { recursive: true, force: true });
}

// 2. The edits, each anchored. An anchor is written with `\n`; a checkout with
// CRLF line endings (git's autocrlf on Windows) is matched by normalising first
// and converting the result back, so the same list works on either ending.
const report = [];
for (const { file, what, edits } of EDITS) {
  const path = join(work, file);
  if (!existsSync(path)) throw new Error(`${what}: ${file} is not in ${tag}`);
  const original = readFileSync(path, "utf8");
  const crlf = original.includes("\r\n");
  let text = crlf ? original.replace(/\r\n/g, "\n") : original;
  for (const edit of edits) {
    const { find, replace } = edit;
    const at = text.indexOf(find);
    if (at < 0) {
      throw new Error(
        `${what}: the anchor is gone from ${file}. Upstream changed it; update overlay/edits.mjs.\n--- anchor ---\n${find}`,
      );
    }
    if (text.indexOf(find, at + find.length) >= 0) {
      throw new Error(`${what}: the anchor appears twice in ${file}`);
    }
    text = text.slice(0, at) + replace + text.slice(at + find.length);
  }
  writeFileSync(path, crlf ? text.replace(/\n/g, "\r\n") : text);
  report.push(`${file}: ${what}`);
}

// 2b. Files the overlay adds itself (sources kept under overlay/files/).
const extraRoot = join(ROOT, "overlay", "files");
if (existsSync(extraRoot)) {
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const from = join(dir, entry.name);
      if (entry.isDirectory()) { walk(from); continue; }
      const relative = from.slice(extraRoot.length + 1);
      const to = join(work, relative);
      mkdirSync(dirname(to), { recursive: true });
      cpSync(from, to);
      report.push(`${relative}: added`);
    }
  };
  walk(extraRoot);
}

// 3. The Chinese catalog, assembled from the reviewed parts.
const catalog = join(work, "crates/core/locales/zh-CN.json");
mkdirSync(dirname(catalog), { recursive: true });
sh("node", [join(ROOT, "scripts/assemble-locale.mjs"), "--out", catalog, "--order", join(work, "crates/core/locales/en.json")]);
renameSync(join(dirname(catalog), "zh-CN.gaps.json"), join(work, "translation-gaps.json"));
for (const extra of ADDED) {
  if (!existsSync(join(work, extra))) throw new Error(`${extra} was not produced`);
  report.push(`${extra}: added`);
}

// 4. The version this build reports.
const manifest = join(work, "Cargo.toml");
let cargo = readFileSync(manifest, "utf8");
const versionAt = cargo.indexOf("[workspace.package]");
if (versionAt < 0) throw new Error("Cargo.toml has no [workspace.package]");
const blockEnd = cargo.indexOf("\n[", versionAt + 1);
const block = cargo.slice(versionAt, blockEnd < 0 ? undefined : blockEnd);
const replaced = block.replace(/^(version = )"[^"]*"$/m, `$1"${version}"`);
if (replaced === block) throw new Error("Cargo.toml's [workspace.package] has no version line");
cargo = cargo.slice(0, versionAt) + replaced + (blockEnd < 0 ? "" : cargo.slice(blockEnd));
writeFileSync(manifest, cargo);
report.push(`Cargo.toml: [workspace.package] version = "${version}"`);

// The lock file pins the workspace members' versions; `--locked` refuses a tree
// whose lock disagrees with its manifests, so they move together.
const members = ["gentle-core", "gentle-shell-gpui", "gentle-shell-server", "pi-rpc"];
const lockPath = join(work, "Cargo.lock");
let lock = readFileSync(lockPath, "utf8");
for (const member of members) {
  const pattern = new RegExp(
    `(\\[\\[package\\]\\]\\r?\\nname = "${member.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\r?\\nversion = ")[^"]*(")`,
  );
  if (!pattern.test(lock)) throw new Error(`Cargo.lock has no [[package]] for ${member}`);
  lock = lock.replace(pattern, `$1${version}$2`);
  report.push(`Cargo.lock: ${member} ${version}`);
}
writeFileSync(lockPath, lock);

writeFileSync(
  join(work, "overlay-applied.json"),
  JSON.stringify({ tag, upstreamCommit: expectedCommit, version, revision, upstream: config.upstream.repository, chinese: config.chinese.repository, changes: report }, null, 2) + "\n",
);

console.log(`applied ${tag} + zh overlay -> ${work}`);
console.log(`version ${version} (revision ${revision})`);
for (const line of report) console.log(`  ${line}`);
