// Only dispatch standard GitHub-hosted build runners. No translation API calls.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { chineseVersion } from "../overlay/edits.mjs";
const config = JSON.parse(readFileSync(new URL("../overlay.config.json", import.meta.url), "utf8"));
const gh = args => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const api = endpoint => JSON.parse(gh(["api", endpoint]));
const repo = process.env.GH_REPO ?? config.chinese.repository;
const release = api(`repos/${config.upstream.repository}/releases/latest`);
if (release.draft || release.prerelease || !/^v\d+\.\d+\.\d+$/.test(release.tag_name)) throw new Error("Upstream release is not a stable tag");
const tag = release.tag_name;
const version = chineseVersion(tag, config.chinese.revision);
const published = api(`repos/${repo}/releases?per_page=100`);
if (published.some(r => r.tag_name === `v${version}` && !r.draft)) {
  console.log(`Already published v${version}; no build required.`);
  process.exit(0);
}
const runs = api(`repos/${repo}/actions/workflows/build-release.yml/runs?per_page=30`).workflow_runs;
if (runs.some(r => r.display_title === `Chinese ${tag}` && ["queued", "in_progress", "waiting", "requested", "pending"].includes(r.status))) {
  console.log(`Build for ${tag} is already queued or running.`);
  process.exit(0);
}
// Avoid repeated expensive build failures until code is fixed or retried manually.
const sameSourceFailure = runs.find(r => r.display_title === `Chinese ${tag}` && r.head_sha === process.env.GITHUB_SHA && r.conclusion === "failure");
if (sameSourceFailure) throw new Error(`Previous build failed; inspect ${sameSourceFailure.html_url}. Push a fix or retry manually.`);
let ref = api(`repos/${config.upstream.repository}/git/ref/tags/${tag}`).object;
for (let i = 0; ref.type === "tag" && i < 5; i++) ref = api(`repos/${config.upstream.repository}/git/tags/${ref.sha}`).object;
if (ref.type !== "commit" || !/^[a-f0-9]{40}$/.test(ref.sha)) throw new Error("Cannot resolve release tag to a commit");
gh(["workflow", "run", "build-release.yml", "--repo", repo, "--ref", "main", "-f", `upstream_tag=${tag}`, "-f", `upstream_commit=${ref.sha}`, "-f", "publish=true"]);
console.log(`Dispatched Chinese ${tag}, exact upstream commit ${ref.sha}, version ${version}.`);
