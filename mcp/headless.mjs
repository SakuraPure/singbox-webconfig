// Runs the workshop (app.js) in node:vm with a stubbed DOM. Shared by
// smoke-test.mjs and the MCP server; if app.js starts using a new DOM or
// browser API at startup, extend the stubs here.
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const root = new URL("../", import.meta.url);

class ClassList {
  constructor() {
    this.values = new Set();
  }

  toggle(name, force) {
    if (force) {
      this.values.add(name);
    } else {
      this.values.delete(name);
    }
  }

  add(name) {
    this.values.add(name);
  }

  remove(name) {
    this.values.delete(name);
  }

  contains(name) {
    return this.values.has(name);
  }
}

export class ElementStub {
  constructor(id = "") {
    this.id = id;
    this.innerHTML = "";
    this.textContent = "";
    this.value = "";
    this.checked = false;
    this.dataset = {};
    this.classList = new ClassList();
    this.style = {};
    this.files = [];
  }

  addEventListener() {}
  appendChild() {}
  remove() {}
  click() {}
  select() {}
  focus() {}
  showModal() {}
  close() {}
  closest() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
}

const PANELS = ["overview", "nodes", "subscriptions", "groups", "rules", "dns", "wiki", "mcp", "labs", "settings"];

// options.localStore: Map backing localStorage (the saved state lives under
// "singbox-webconfig-state-v1"). options.fetch: global fetch for app.js.
// options.timers: real setTimeout/AbortController instead of no-ops.
// options.rulesetHub: also load ruleset-hub-data.js (the full hub index).
// options.console: where app.js logs go (the MCP server needs stderr).
// options.embedHost + options.profileId: load as embedded in the Sarrange
// client (window.parent.__SINGBOX_CLIENT_HOST__, ?profile=<id>).
// options.confirm: replaces the always-true confirm() stub.
export async function createHeadlessWorkshop(options = {}) {
  const localStore = options.localStore || new Map();
  const elements = new Map();
  const panels = PANELS.map((panel) => {
    const element = new ElementStub();
    element.dataset.panel = panel;
    return element;
  });
  const contentGrid = new ElementStub("contentGrid");
  const toasts = [];
  const body = new ElementStub("body");
  body.appendChild = (child) => {
    if (child?.className === "toast") toasts.push(child.textContent);
  };

  const documentStub = {
    getElementById(id) {
      if (!elements.has(id)) {
        elements.set(id, new ElementStub(id));
      }
      return elements.get(id);
    },
    querySelector(selector) {
      if (selector === ".content-grid") return contentGrid;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === ".tab-panel") return panels;
      return [];
    },
    addEventListener() {},
    createElement(tag) {
      return new ElementStub(tag);
    },
    body,
    documentElement: new ElementStub("html"),
  };

  const context = {
    document: documentStub,
    localStorage: {
      getItem(key) {
        return localStore.get(key) || null;
      },
      setItem(key, value) {
        localStore.set(key, value);
      },
    },
    navigator: {},
    window: {
      isSecureContext: false,
      __SINGBOX_WEBCONFIG_TEST__: true,
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      ...(options.embedHost ? {
        parent: { __SINGBOX_CLIENT_HOST__: options.embedHost },
        location: { search: `?profile=${encodeURIComponent(options.profileId || "")}` },
      } : {}),
    },
    Blob: class BlobStub {
      constructor(parts, blobOptions) {
        this.parts = parts;
        this.options = blobOptions;
      }
    },
    URL: Object.assign(URL, {
      createObjectURL() {
        return "blob:stub";
      },
      revokeObjectURL() {},
    }),
    URLSearchParams,
    TextDecoder,
    Uint8Array,
    atob(value) {
      return Buffer.from(value, "base64").toString("binary");
    },
    btoa(value) {
      return Buffer.from(value, "binary").toString("base64");
    },
    confirm: options.confirm || (() => true),
    setTimeout: options.timers ? setTimeout : () => {},
    ...(options.timers ? { clearTimeout, AbortController } : {}),
    ...(options.fetch ? { fetch: options.fetch } : {}),
    console: options.console || console,
  };

  const read = (name) => readFile(new URL(name, root), "utf8");
  const run = (source, filename) => vm.runInNewContext(source, context, { filename });
  const [wikiSource, appSource, hubSource] = await Promise.all([
    read("dns-wiki.js"),
    read("app.js"),
    options.rulesetHub ? read("ruleset-hub-data.js") : "",
  ]);
  if (hubSource) run(hubSource, "ruleset-hub-data.js");
  run(wikiSource, "dns-wiki.js");

  // Re-running app.js in the same context reloads it from localStorage.
  const runApp = () => {
    run(appSource, "app.js");
    return context.window.__SINGBOX_WEBCONFIG_TEST_API__;
  };
  const api = runApp();

  return { api, runApp, context, documentStub, elements, panels, localStore, toasts };
}
