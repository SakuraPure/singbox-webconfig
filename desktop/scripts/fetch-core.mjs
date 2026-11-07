// Downloads the official sing-box Windows CLI from SagerNet's GitHub
// Releases into desktop/core/sing-box.exe. Skips when it already exists;
// pass --force to replace it, --alpha for the newest prerelease, or a
// version (e.g. 1.14.4) to pin one.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const coreDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "core");
const target = join(coreDir, "sing-box.exe");
const args = process.argv.slice(2);
const force = args.includes("--force");
const pinned = args.find((arg) => /^\d+\.\d+\.\d+/.test(arg));
const arch = { x64: "amd64", arm64: "arm64", ia32: "386" }[process.arch] || "amd64";

if (existsSync(target) && !force) {
  console.log(`core exists: ${target}`);
  process.exit(0);
}

// --alpha picks the newest prerelease (alpha / beta / rc) instead of stable.
const alpha = args.includes("--alpha");
const api = "https://api.github.com/repos/SagerNet/sing-box/releases";
const headers = { headers: { Accept: "application/vnd.github+json" } };
const release = pinned
  ? await (await fetch(`${api}/tags/v${pinned}`, headers)).json()
  : alpha
    ? (await (await fetch(`${api}?per_page=30`, headers)).json()).find((item) => item.prerelease && !item.draft)
    : await (await fetch(`${api}/latest`, headers)).json();
if (!release?.tag_name) throw new Error("release not found");
const version = String(release.tag_name || "").replace(/^v/, "");
const assetName = `sing-box-${version}-windows-${arch}.zip`;
const asset = (release.assets || []).find((item) => item.name === assetName);
if (!asset) throw new Error(`release asset not found: ${assetName}`);

const work = mkdtempSync(join(tmpdir(), "sing-box-core-"));
try {
  const zipPath = join(work, assetName);
  console.log(`downloading ${asset.browser_download_url}`);
  const response = await fetch(asset.browser_download_url);
  if (!response.ok) throw new Error(`download failed: ${response.status}`);
  writeFileSync(zipPath, Buffer.from(await response.arrayBuffer()));
  // Windows 10+ ships bsdtar, which extracts zip archives. Use it by full
  // path so a GNU tar from Git Bash on PATH is not picked up instead.
  const tar = process.platform === "win32" ? join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe") : "tar";
  execFileSync(tar, ["-xf", zipPath, "-C", work]);
  const extracted = readdirSync(work)
    .map((name) => join(work, name, "sing-box.exe"))
    .find((path) => existsSync(path));
  if (!extracted) throw new Error("sing-box.exe not found in archive");
  mkdirSync(coreDir, { recursive: true });
  rmSync(target, { force: true });
  renameSync(extracted, target);
  console.log(`installed sing-box ${version} (${(statSync(target).size / 1048576).toFixed(1)} MB) -> ${target}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
