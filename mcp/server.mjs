#!/usr/bin/env node
// MCP server for sing-box 配置工坊 (stdio, newline-delimited JSON-RPC, no
// dependencies). It runs app.js headlessly, so every setting, item and the
// generated config follow exactly the same rules as the WebUI. The tools are
// shared with the Sarrange client (workshop-tools.js). The state file is the
// WebUI's 导出状态 JSON, importable there and back.
//
//   node mcp/server.mjs [--state <file>]   (or SINGBOX_WORKSHOP_STATE)
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { Console } from "node:console";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { createHeadlessWorkshop } from "./headless.mjs";
import workshopMcp from "./workshop-tools.js";

const STATE_KEY = "singbox-webconfig-state-v1";
const SERVER_INFO = { name: "singbox-workshop", title: "sing-box 配置工坊", version: "0.1.0" };

const log = new Console(process.stderr, process.stderr);

function statePathFromArgs(argv) {
  const index = argv.indexOf("--state");
  const value = index >= 0 ? argv[index + 1] : process.env.SINGBOX_WORKSHOP_STATE;
  return path.resolve(value || path.join(os.homedir(), ".singbox-webconfig", "workshop-state.json"));
}

function requireAbsolute(file) {
  if (typeof file !== "string" || !path.isAbsolute(file)) throw new Error("需要绝对路径");
  return file;
}

const files = {
  async writeText(file, text) {
    requireAbsolute(file);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, text);
    return file;
  },
  readText: (file) => readFile(requireAbsolute(file), "utf8"),
};

async function openWorkshop(statePath) {
  const localStore = new Map();
  let saved = null;
  try {
    saved = await readFile(statePath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (saved !== null) {
    // app.js would silently start from defaults and then overwrite the file.
    JSON.parse(saved);
    localStore.set(STATE_KEY, saved);
  }

  const workshop = await createHeadlessWorkshop({
    localStore,
    // Node's fetch rejects some browser-only options such as cache modes.
    fetch: (url, { cache, ...init } = {}) => globalThis.fetch(url, init),
    timers: true,
    rulesetHub: true,
    console: log,
  });

  let written = saved;
  workshop.flush = async () => {
    const current = localStore.get(STATE_KEY);
    if (!current || current === written) return;
    await mkdir(path.dirname(statePath), { recursive: true });
    const temporary = `${statePath}.${process.pid}.tmp`;
    await writeFile(temporary, current);
    await rename(temporary, statePath);
    written = current;
  };
  return workshop;
}

const statePath = statePathFromArgs(process.argv.slice(2));
const workshopReady = openWorkshop(statePath);
workshopReady.catch((error) => log.error(`无法加载工坊状态 ${statePath}：${error.message}`));

const tools = workshopMcp.createWorkshopTools({ files, stateFile: statePath });
const rpc = workshopMcp.createRpcHandler({
  serverInfo: SERVER_INFO,
  instructions: [...workshopMcp.BASE_INSTRUCTIONS, "每次修改立即保存到状态文件，可在 WebUI「导入状态」中打开；generate_config 的 output_path 写出完整配置文件。"].join("\n"),
  listTools: () => tools,
  async callTool(tool, args) {
    let workshop = null;
    try {
      workshop = await workshopReady;
      workshop.toasts.length = 0;
      const result = await tool.run(workshop.api, args);
      return workshopMcp.toolResult(result, [...workshop.toasts]);
    } catch (error) {
      return workshopMcp.toolError(error);
    } finally {
      await workshop?.flush().catch((error) => log.error(`状态保存失败：${error.message}`));
    }
  },
});

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

process.on("unhandledRejection", (error) => log.error(error));

let queue = Promise.resolve();
const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on("line", (line) => {
  if (!line.trim()) return;
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  // One call at a time: tools share the workshop state.
  queue = queue
    .then(() => rpc.handle(message))
    .then((response) => response && send(response))
    .catch((error) => log.error(error));
});
lines.on("close", () => {
  queue.then(() => process.exit(0));
});
