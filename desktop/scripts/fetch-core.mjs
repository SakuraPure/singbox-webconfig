// Downloads the official sing-box Windows CLI from SagerNet's GitHub
// Releases into desktop/core/sing-box.exe, with the archive's LICENSE
// (GPL-3.0 notice) as desktop/core/LICENSE; the installer ships both.
// Skips when both exist; pass --force to replace them, --alpha for the
// newest prerelease, or a version (e.g. 1.14.4) to pin one.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const coreDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "core");
const target = join(coreDir, "sing-box.exe");
const licenseTarget = join(coreDir, "LICENSE");
const args = process.argv.slice(2);
const force = args.includes("--force");
const arch = { x64: "amd64", arm64: "arm64", ia32: "386" }[process.arch] || "amd64";
const keepCore = existsSync(target) && !force;

if (keepCore && existsSync(licenseTarget)) {
  console.log(`core exists: ${target}`);
  process.exit(0);
}

// Only the license is missing: take it from the release of the core in place.
const installed = keepCore ? /sing-box version (\S+)/.exec(execFileSync(target, ["version"], { encoding: "utf8" }))?.[1] : null;
if (keepCore && !installed) throw new Error(`cannot read the version of ${target}`);
const pinned = installed || args.find((arg) => /^\d+\.\d+\.\d+/.test(arg));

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
    .map((name) => join(work, name))
    .find((dir) => existsSync(join(dir, "sing-box.exe")));
  if (!extracted) throw new Error("sing-box.exe not found in archive");
  if (!existsSync(join(extracted, "LICENSE"))) throw new Error("LICENSE not found in archive");
  mkdirSync(coreDir, { recursive: true });
  if (!keepCore) {
    rmSync(target, { force: true });
    renameSync(join(extracted, "sing-box.exe"), target);
    console.log(`installed sing-box ${version} (${(statSync(target).size / 1048576).toFixed(1)} MB) -> ${target}`);
  }
  rmSync(licenseTarget, { force: true });
  renameSync(join(extracted, "LICENSE"), licenseTarget);
  console.log(`installed sing-box ${version} LICENSE -> ${licenseTarget}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
