// Assembles desktop/dist, which Tauri embeds as the frontend:
//   dist/            the client UI (desktop/ui)
//   dist/workshop/   the static config workshop from the repository root
// Neither has a build step; files are copied as-is.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dist = resolve(root, "desktop", "dist");
// mcp/workshop-tools.js: the MCP tools, used by the workshop's MCP page and
// by the client's MCP handler.
const workshopFiles = ["index.html", "style.css", "app.js", "dns-wiki.js", "ruleset-hub-data.js", "mcp/workshop-tools.js"];

rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, "workshop", "mcp"), { recursive: true });
cpSync(resolve(root, "desktop", "ui"), dist, { recursive: true });
for (const file of workshopFiles) cpSync(join(root, file), join(dist, "workshop", file));
console.log(`assembled client UI + workshop in ${dist}`);
