// Sarrange client UI. Runs inside the Tauri shell (desktop/src-tauri),
// which owns the core process. The config workshop is embedded as one
// feature: a "工坊" profile is edited in it and reloaded live.
(function () {
  "use strict";

  const tauri = window.__TAURI__;
  const invoke = (command, args) => tauri.core.invoke(command, args);

  const CLIENT_VERSION = "0.3.5";
  const WORKSHOP_STATE_KEY = "singbox-webconfig-state-v1";
  const MCP_DEFAULT_PORT = 47821;
  const LATENCY_URL = "https://www.gstatic.com/generate_204";
  const LATENCY_TIMEOUT_MS = 5000;
  const LATENCY_CONCURRENCY = 10;
  const RELOAD_DELAY_MS = 800;
  const LOG_LIMIT = 3000;
  const CLOSED_LIMIT = 300;
  const PROXY_INBOUNDS = new Set(["mixed", "http", "socks"]);
  const SYSTEM_PROXY_INBOUNDS = new Set(["mixed", "http"]);
  const LOG_LEVELS = ["trace", "debug", "info", "warn", "error", "fatal"];
  const PROFILE_KINDS = { workshop: "工坊", local: "本地", remote: "远程" };
  const THEMES = { system: "跟随系统", light: "浅色", dark: "深色" };
  // Cached outside profiles.json so the first paint already has the theme.
  const THEME_CACHE_KEY = "singbox-client-theme";
  const SUB_STORE_FRONTEND = "https://sub-store.vercel.app";
  // MCP tools shared with the Node server (workshop/mcp/workshop-tools.js).
  const mcpLib = window.SingboxWorkshopMcp || null;

  const VIEWS = [
    { id: "overview", label: "概览", icon: "overview" },
    { id: "groups", label: "分组", icon: "groups" },
    { id: "connections", label: "连接", icon: "connections" },
    { id: "logs", label: "日志", icon: "logs" },
    { id: "profiles", label: "配置文件", icon: "profiles" },
    { id: "workshop", label: "配置工坊", icon: "workshop" },
    { id: "substore", label: "Sub-Store", icon: "substore" },
    { id: "settings", label: "设置", icon: "settings" },
  ];

  const ICONS = {
    overview: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    groups: '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    connections: '<path d="M7 7h10"/><path d="m14 4 3 3-3 3"/><path d="M17 17H7"/><path d="m10 14-3 3 3 3"/>',
    logs: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h8M8 9h2"/>',
    profiles: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2z"/>',
    workshop: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
    up: '<path d="M12 19V5"/><path d="m5 12 7-7 7 7"/>',
    down: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
    memory: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h6v6H9z"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    substore: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/><path d="M4 11v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  };

  const app = {
    view: "overview",
    index: { selected: null, settings: defaultSettings(), profiles: [] },
    status: null,
    logs: [],
    traffic: { up: 0, down: 0 },
    memory: 0,
    proxies: null,
    mode: "",
    modes: [],
    collapsed: new Set(),
    testing: new Set(),
    // Per-node delay test results: ms, -1 (failed) or "testing".
    delays: new Map(),
    // The active workshop profile was edited since the core last loaded it.
    workshopUnapplied: false,
    connections: [],
    closed: [],
    totals: { up: 0, down: 0 },
    connTab: "active",
    connSort: "time",
    connSearch: "",
    logLevel: "all",
    logSearch: "",
    logPaused: false,
    applying: false,
    reapply: false,
    reloadTimer: null,
    lastApplied: "",
    error: "",
    activeInfo: null,
    workshopLoaded: null,
    workshopEditing: null,
    workshopWritten: new Map(),
    workshopTimers: new Map(),
    saveTimer: null,
    workshopPending: new Map(),
    // Profile id -> the save chain still writing it (see saveWorkshopProfile).
    workshopSaving: new Map(),
    deprecations: new Map(),
    // Sub-Store page: URL loaded in the frame, and whether the form is open.
    subStoreLoaded: "",
    subStoreEditing: false,
    cores: [],
    releases: null,
    download: null,
    // What mcp_configure reported: running, port, url, token, exe, error.
    mcpInfo: null,
    mcpRpc: null,
    mcpWorkshopTools: null,
    // MCP calls run one at a time: workshop tools share the workshop frame.
    mcpQueue: Promise.resolve(),
  };

  const els = {
    nav: document.getElementById("nav"),
    navFooter: document.getElementById("navFooter"),
    view: document.getElementById("view"),
    workshopHost: document.getElementById("workshopHost"),
    workshopBar: document.getElementById("workshopBar"),
    workshopFrame: document.getElementById("workshopFrame"),
    subStoreHost: document.getElementById("subStoreHost"),
    subStoreBar: document.getElementById("subStoreBar"),
    subStoreFrame: document.getElementById("subStoreFrame"),
    dialog: document.getElementById("dialog"),
  };

  // ---- host API for the embedded workshop ----------------------------

  window.__SINGBOX_CLIENT_HOST__ = {
    workshopConfigChanged(profileId, json) {
      if (!profileById(profileId) || app.workshopWritten.get(profileId) === json) return;
      app.workshopPending.set(profileId, json);
      clearTimeout(app.workshopTimers.get(profileId));
      app.workshopTimers.set(profileId, setTimeout(() => {
        app.workshopPending.delete(profileId);
        saveWorkshopProfile(profileId, json);
      }, 400));
    },
    // The workshop generates for this core version when followTarget is on.
    coreInfo() {
      return { version: app.status?.version || "", followTarget: app.index.settings.followCoreTarget };
    },
    fetch: hostFetch,
    theme: () => resolvedTheme(),
    async saveFile(name, text) {
      const path = await invoke("save_text_file", { defaultName: name, content: text });
      return path ? { saved: true, path } : { saved: false, path: null };
    },
  };

  async function hostFetch(url, options = {}) {
    const headers = Object.entries(options.headers || {}).map(([name, value]) => [name, String(value)]);
    const result = await invoke("http_fetch", { request: { url, headers } });
    return {
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      statusText: result.statusText || "",
      text: async () => result.body,
      json: async () => JSON.parse(result.body),
    };
  }

  // Write out debounced workshop edits now and wait for saves already in
  // flight, so whatever reads the profile next sees the latest workshop state.
  // reload: mark the active profile as edited-but-unapplied, as a debounced
  // save would (an apply that follows passes false).
  async function flushWorkshopSaves(reload = false) {
    const pending = [...app.workshopPending.entries()];
    app.workshopPending.clear();
    pending.forEach(([id]) => clearTimeout(app.workshopTimers.get(id)));
    pending.forEach(([id, json]) => saveWorkshopProfile(id, json, reload));
    await Promise.all(app.workshopSaving.values());
  }

  // Tell the loaded workshop that the core changed, and persist whatever it
  // regenerates before the caller restarts the core.
  async function syncWorkshopCore() {
    els.workshopFrame.contentWindow?.__SINGBOX_WORKSHOP__?.coreChanged();
    await flushWorkshopSaves();
  }

  // Saves of one profile run one at a time: they share the profile's temp
  // file on disk, and flushWorkshopSaves waits on the chain.
  function saveWorkshopProfile(id, json, reload = true) {
    const saving = (app.workshopSaving.get(id) || Promise.resolve()).then(() => writeWorkshopProfile(id, json, reload));
    app.workshopSaving.set(id, saving);
    saving.then(() => {
      if (app.workshopSaving.get(id) === saving) app.workshopSaving.delete(id);
    });
    return saving;
  }

  async function writeWorkshopProfile(id, json, reload) {
    const profile = profileById(id);
    if (!profile) return;
    try {
      await invoke("profile_write", { id, content: json });
      app.workshopWritten.set(id, json);
      profile.updatedAt = Date.now();
      saveIndex();
      if (id === app.index.selected) {
        app.activeInfo = inspectConfig(safeParse(json));
        // Each restart re-creates inbounds (and the TUN adapter), so edits
        // made in the workshop are applied together: from the workshop bar,
        // or when leaving the workshop page.
        if (reload && app.status?.running) app.workshopUnapplied = true;
      }
      renderWorkshopBar();
    } catch (error) {
      toast(`保存工坊配置失败：${error}`);
    }
  }

  // ---- boot ------------------------------------------------------------

  applyTheme(readThemeCache());
  boot();

  async function boot() {
    document.addEventListener("click", handleClick);
    document.addEventListener("change", handleChange);
    document.addEventListener("input", handleInput);
    // Enter in a dialog field triggers its primary button instead of closing it.
    els.dialog.addEventListener("submit", (event) => {
      event.preventDefault();
      els.dialog.querySelector(".btn.primary")?.click();
    });
    const { listen } = tauri.event;
    listen("kernel://status", (event) => onStatus(event.payload));
    listen("kernel://log", (event) => appendLog(event.payload));
    listen("kernel://traffic", (event) => {
      app.traffic = event.payload || { up: 0, down: 0 };
      updateLive();
    });
    listen("kernel://memory", (event) => {
      app.memory = Number(event.payload?.inuse) || 0;
      updateLive();
    });
    listen("kernel://mode", (event) => {
      app.mode = event.payload;
      render();
    });
    // Started from the tray while the window may be hidden: bring the window
    // up when it fails so the error is seen.
    listen("tray://start", async () => {
      await applyActive(true);
      if (app.error) invoke("show_window");
    });
    listen("core://download", (event) => {
      app.download = event.payload;
      const element = document.getElementById("downloadProgress");
      if (element) element.textContent = downloadLabel(app.download);
    });
    listen("mcp://request", (event) => handleMcpRequest(event.payload));

    try {
      app.index = normalizeIndex(await invoke("profiles_load"));
      app.logs = await invoke("kernel_logs");
      app.status = await invoke("kernel_status");
    } catch (error) {
      app.error = String(error);
    }
    applyTheme(app.index.settings.theme);
    if (app.index.settings.mcp.enabled) configureMcp();
    await invoke("kernel_set_deprecated_env", { names: app.index.settings.deprecatedEnv }).catch(() => {});
    // An elevated relaunch made to start TUN connects right away.
    const connectOnLaunch = await invoke("take_launch_connect").catch(() => false);
    app.logs.forEach(collectDeprecation);
    await refreshActiveInfo();
    render();
    // Load the active workshop profile in the background so it can follow
    // the core version even before the workshop view is opened.
    if (selectedProfile()?.kind === "workshop") prepareWorkshopProfile(selectedProfile().id);

    if (app.status?.running) {
      // The UI was reloaded while the core kept running.
      app.lastApplied = await effectiveConfigJson(selectedProfile()).catch(() => "");
      refreshRuntime();
    } else if ((connectOnLaunch || app.index.settings.autoConnect) && selectedProfile()) {
      if (selectedProfile()?.kind === "workshop") await prepareWorkshopProfile(selectedProfile().id);
      applyActive(true);
    }
    setInterval(pollConnections, 1000);
    setInterval(updateDueRemotes, 60 * 1000);
    updateDueRemotes();
  }

  function defaultSettings() {
    return {
      autoConnect: false,
      autoReload: true,
      followCoreTarget: true,
      theme: "system",
      subStore: { backend: "", frontend: "" },
      deprecatedEnv: [],
      overrides: { systemProxy: null, tun: null, allowLan: null, logLevel: "" },
      // allowRuntime: let MCP connect/disconnect and switch profiles, modes
      // and nodes. Off so an assistant cannot cut the connection by default.
      mcp: { enabled: false, port: MCP_DEFAULT_PORT, allowRuntime: false },
    };
  }

  function normalizeIndex(raw) {
    const base = defaultSettings();
    const settings = { ...base, ...(raw?.settings || {}) };
    settings.overrides = { ...base.overrides, ...(raw?.settings?.overrides || {}) };
    if (!THEMES[settings.theme]) settings.theme = base.theme;
    settings.subStore = {
      backend: String(raw?.settings?.subStore?.backend || ""),
      frontend: String(raw?.settings?.subStore?.frontend || ""),
    };
    settings.deprecatedEnv = Array.isArray(settings.deprecatedEnv) ? settings.deprecatedEnv.filter((name) => /^[A-Z0-9_]+$/.test(name)) : [];
    const mcp = raw?.settings?.mcp || {};
    settings.mcp = {
      enabled: mcp.enabled === true,
      port: validPort(mcp.port) ? Number(mcp.port) : MCP_DEFAULT_PORT,
      allowRuntime: mcp.allowRuntime === true,
    };
    const profiles = Array.isArray(raw?.profiles) ? raw.profiles.filter((profile) => profile && profile.id && PROFILE_KINDS[profile.kind]) : [];
    const selected = profiles.some((profile) => profile.id === raw?.selected) ? raw.selected : profiles[0]?.id || null;
    return { selected, settings, profiles };
  }

  function saveIndex() {
    clearTimeout(app.saveTimer);
    app.saveTimer = setTimeout(() => {
      invoke("profiles_save", { index: app.index }).catch((error) => toast(`保存失败：${error}`));
    }, 250);
  }

  // ---- profiles and effective config ----------------------------------

  function profileById(id) {
    return app.index.profiles.find((profile) => profile.id === id) || null;
  }

  function selectedProfile() {
    return profileById(app.index.selected);
  }

  function newProfileId() {
    return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  function safeParse(text) {
    try {
      return JSON.parse(text);
    } catch (error) {
      return null;
    }
  }

  // What the quick switches can act on in a given profile.
  function inspectConfig(config) {
    if (!config || typeof config !== "object") return null;
    const inbounds = Array.isArray(config.inbounds) ? config.inbounds : [];
    const proxyInbounds = inbounds.filter((inbound) => PROXY_INBOUNDS.has(inbound.type));
    const systemProxyInbounds = inbounds.filter((inbound) => SYSTEM_PROXY_INBOUNDS.has(inbound.type));
    return {
      hasTun: inbounds.some((inbound) => inbound.type === "tun"),
      hasProxyInbound: proxyInbounds.length > 0,
      hasSystemProxyInbound: systemProxyInbounds.length > 0,
      systemProxy: systemProxyInbounds.some((inbound) => inbound.set_system_proxy === true),
      allowLan: proxyInbounds.some((inbound) => !isLoopback(inbound.listen)),
      logLevel: config.log?.level || "info",
      ports: proxyInbounds.map((inbound) => `${inbound.type} :${inbound.listen_port ?? "?"}`),
    };
  }

  function isLoopback(listen) {
    const value = String(listen || "127.0.0.1");
    return value === "127.0.0.1" || value === "::1" || value === "localhost";
  }

  async function refreshActiveInfo() {
    const profile = selectedProfile();
    app.activeInfo = profile ? inspectConfig(safeParse(await invoke("profile_read", { id: profile.id }).catch(() => ""))) : null;
  }

  // Client-level quick switches layered over any profile, so they work the
  // same for workshop, local and remote profiles. null = follow the profile.
  function applyOverrides(config) {
    const overrides = app.index.settings.overrides;
    if (overrides.tun === false && Array.isArray(config.inbounds)) {
      config.inbounds = config.inbounds.filter((inbound) => inbound.type !== "tun");
    }
    for (const inbound of config.inbounds || []) {
      if (SYSTEM_PROXY_INBOUNDS.has(inbound.type) && overrides.systemProxy !== null) {
        if (overrides.systemProxy) inbound.set_system_proxy = true;
        else delete inbound.set_system_proxy;
      }
      if (PROXY_INBOUNDS.has(inbound.type) && overrides.allowLan !== null) {
        inbound.listen = overrides.allowLan ? "0.0.0.0" : "127.0.0.1";
      }
    }
    if (overrides.logLevel) config.log = { ...(config.log || {}), level: overrides.logLevel };
    return config;
  }

  async function effectiveConfigJson(profile) {
    if (!profile) throw new Error("请先在「配置文件」中创建或选择一个配置");
    const content = await invoke("profile_read", { id: profile.id });
    const config = safeParse(content);
    if (!config || typeof config !== "object") throw new Error(`配置「${profile.name}」不是合法的 JSON`);
    app.activeInfo = inspectConfig(config);
    return JSON.stringify(applyOverrides(config), null, 2);
  }

  // ---- core control ------------------------------------------------------

  function onStatus(status) {
    const wasRunning = Boolean(app.status?.running);
    const previousVersion = app.status?.version;
    app.status = status;
    if (status.version && status.version !== previousVersion) syncWorkshopCore();
    if (!status.running) {
      app.workshopUnapplied = false;
      app.delays.clear();
      app.proxies = null;
      app.connections = [];
      app.traffic = { up: 0, down: 0 };
      app.memory = 0;
    } else if (!wasRunning) {
      refreshRuntime();
    }
    render();
  }

  async function applyActive(start, force = false) {
    clearTimeout(app.reloadTimer);
    if (app.applying) {
      app.reapply = true;
      return;
    }
    app.applying = true;
    app.error = "";
    render();
    try {
      // Workshop edits are saved after a 400 ms debounce; apply the latest.
      await flushWorkshopSaves();
      const json = await effectiveConfigJson(selectedProfile());
      if (!force && !start && app.status?.running && json === app.lastApplied) {
        app.workshopUnapplied = false;
        return;
      }
      app.deprecations.clear();
      app.status = await invoke("kernel_apply", { config: json, start: Boolean(start) });
      app.lastApplied = json;
      app.workshopUnapplied = false;
      toast(app.status.running ? (start ? "已连接" : "配置已重新加载") : "配置已校验");
      if (app.status.running) refreshRuntime();
    } catch (error) {
      app.error = String(error?.message || error);
      toast(app.error.split("\n")[0]);
    } finally {
      app.applying = false;
      render();
      if (app.reapply) {
        app.reapply = false;
        scheduleReload();
      }
    }
  }

  // Reload the running core after the active profile or an override changed.
  function scheduleReload(immediate = false) {
    render();
    if (!app.status?.running) return;
    if (!immediate && !app.index.settings.autoReload) return;
    clearTimeout(app.reloadTimer);
    app.reloadTimer = setTimeout(() => applyActive(false), immediate ? 0 : RELOAD_DELAY_MS);
  }

  async function stopCore() {
    clearTimeout(app.reloadTimer);
    try {
      app.status = await invoke("kernel_stop");
    } catch (error) {
      toast(String(error));
    }
    render();
  }

  function clashApi(method, path, body = null) {
    return invoke("clash_request", { method, path, body });
  }

  async function refreshRuntime() {
    if (!app.status?.running) return;
    try {
      const [proxies, configs] = await Promise.all([clashApi("GET", "/proxies"), clashApi("GET", "/configs")]);
      app.proxies = proxies?.proxies || {};
      app.mode = configs?.mode || "";
      app.modes = Array.isArray(configs?.["mode-list"]) ? configs["mode-list"] : [];
    } catch (error) {
      // The core may be restarting; the next status event refreshes again.
    }
    render();
  }

  async function setMode(mode) {
    try {
      await clashApi("PATCH", "/configs", { mode });
      app.mode = mode;
    } catch (error) {
      toast(String(error));
    }
    render();
  }

  async function selectOutbound(group, name) {
    try {
      await clashApi("PUT", `/proxies/${encodeURIComponent(group)}`, { name });
      if (app.proxies?.[group]) app.proxies[group].now = name;
    } catch (error) {
      toast(String(error));
    }
    render();
  }

  // Like the official clients, test each node on its own: nested groups are
  // skipped, 10 run at a time and every node gets its own timeout. The Clash
  // API group endpoint shares one timeout across the whole group and drops
  // the result of every node it cancels, so large groups came back empty.
  async function testGroups(names) {
    const queue = [];
    for (const name of names) {
      for (const member of app.proxies?.[name]?.all || []) {
        if (Array.isArray(app.proxies[member]?.all) || app.delays.get(member) === "testing") continue;
        app.delays.set(member, "testing");
        queue.push(member);
      }
    }
    names.forEach((name) => app.testing.add(name));
    render();
    let timer = null;
    const update = () => {
      timer ??= setTimeout(() => {
        timer = null;
        if (app.view === "groups") render();
      }, 200);
    };
    const worker = async () => {
      while (queue.length) {
        const member = queue.shift();
        try {
          const result = await clashApi("GET", `/proxies/${encodeURIComponent(member)}/delay?url=${encodeURIComponent(LATENCY_URL)}&timeout=${LATENCY_TIMEOUT_MS}`);
          app.delays.set(member, Number(result?.delay) || -1);
        } catch (error) {
          app.delays.set(member, -1);
        }
        update();
      }
    };
    await Promise.all(Array.from({ length: Math.min(LATENCY_CONCURRENCY, queue.length) }, worker));
    clearTimeout(timer);
    names.forEach((name) => app.testing.delete(name));
    await refreshRuntime();
  }

  function delayOf(member) {
    return app.delays.has(member) ? app.delays.get(member) : latestDelay(app.proxies?.[member]);
  }

  async function pollConnections() {
    if (!app.status?.running || !["overview", "connections"].includes(app.view)) return;
    let data;
    try {
      data = await clashApi("GET", "/connections");
    } catch (error) {
      return;
    }
    const next = Array.isArray(data?.connections) ? data.connections : [];
    const nextIds = new Set(next.map((connection) => connection.id));
    const now = Date.now();
    for (const connection of app.connections) {
      if (!nextIds.has(connection.id)) app.closed.unshift({ ...connection, closedAt: now });
    }
    if (app.closed.length > CLOSED_LIMIT) app.closed.length = CLOSED_LIMIT;
    app.connections = next;
    app.totals = { up: Number(data?.uploadTotal) || 0, down: Number(data?.downloadTotal) || 0 };
    updateLive();
    if (app.view === "connections") renderConnectionTable();
  }

  async function closeConnection(id) {
    await clashApi("DELETE", id ? `/connections/${encodeURIComponent(id)}` : "/connections").catch((error) => toast(String(error)));
    pollConnections();
  }

  // ---- remote profiles -------------------------------------------------

  async function updateRemote(profile, silent = false) {
    try {
      const userAgent = app.status?.version ? `sing-box ${app.status.version}` : "sing-box";
      const result = await invoke("http_fetch", { request: { url: profile.url, headers: [["User-Agent", userAgent]] } });
      if (result.status < 200 || result.status >= 300) throw new Error(`${result.status} ${result.statusText}`.trim());
      const config = safeParse(result.body);
      if (!config || typeof config !== "object" || Array.isArray(config) || !(config.outbounds || config.inbounds)) {
        throw new Error("返回内容不是 sing-box JSON 配置");
      }
      await invoke("profile_write", { id: profile.id, content: JSON.stringify(config, null, 2) });
      profile.updatedAt = Date.now();
      profile.lastError = "";
      if (!silent) toast(`已更新「${profile.name}」`);
      if (profile.id === app.index.selected) {
        app.activeInfo = inspectConfig(config);
        scheduleReload();
      }
    } catch (error) {
      profile.lastError = String(error?.message || error);
      profile.lastTriedAt = Date.now();
      if (!silent) toast(`更新失败：${profile.lastError}`);
    }
    saveIndex();
    render();
  }

  function updateDueRemotes() {
    const now = Date.now();
    for (const profile of app.index.profiles) {
      if (profile.kind !== "remote" || !profile.autoUpdate) continue;
      const interval = Math.max(15, Number(profile.updateInterval) || 1440) * 60 * 1000;
      const last = Math.max(profile.updatedAt || 0, profile.lastTriedAt || 0);
      if (now - last >= interval) updateRemote(profile, true);
    }
  }

  async function createProfile(profile, content) {
    if (content !== undefined) await invoke("profile_write", { id: profile.id, content });
    app.index.profiles.push(profile);
    if (!app.index.selected) {
      app.index.selected = profile.id;
      await refreshActiveInfo();
    }
    saveIndex();
  }

  async function selectProfile(id) {
    if (!profileById(id) || id === app.index.selected) return;
    app.index.selected = id;
    saveIndex();
    await prepareWorkshopProfile(id);
    await refreshActiveInfo();
    if (app.status?.running) await applyActive(false);
    render();
  }

  async function deleteProfile(id) {
    const profile = profileById(id);
    if (!profile) return;
    await invoke("profile_delete", { id }).catch(() => {});
    if (profile.kind === "workshop") {
      localStorage.removeItem(`${WORKSHOP_STATE_KEY}:${id}`);
      if (app.workshopLoaded === id) {
        app.workshopLoaded = null;
        els.workshopFrame.removeAttribute("src");
      }
    }
    app.index.profiles = app.index.profiles.filter((item) => item.id !== id);
    if (app.index.selected === id) {
      app.index.selected = app.index.profiles[0]?.id || null;
      await refreshActiveInfo();
    }
    if (app.workshopEditing === id) app.workshopEditing = null;
    saveIndex();
    render();
  }

  // ---- logs --------------------------------------------------------------

  function logLevelOf(line) {
    const match = /\b(TRACE|DEBUG|INFO|WARN|ERROR|FATAL|PANIC)\b/.exec(line);
    return match ? (match[1] === "PANIC" ? "fatal" : match[1].toLowerCase()) : "info";
  }

  function logVisible(line) {
    if (app.logLevel !== "all" && LOG_LEVELS.indexOf(logLevelOf(line)) < LOG_LEVELS.indexOf(app.logLevel)) return false;
    return !app.logSearch || line.toLowerCase().includes(app.logSearch.toLowerCase());
  }

  // sing-box reports deprecated fields as WARN (or ERROR + FATAL when the
  // removal is one minor version away, which alpha cores hit first).
  function collectDeprecation(line) {
    // "WARN[0000] msg" without log timestamps, "+0800 … WARN msg" with them.
    const match = /\b(?:WARN|ERROR)(?:\[\d+\])?\s+([^\n]+? is deprecated in sing-box [^\n]+)/.exec(line);
    if (match) app.deprecations.set(match[1], (app.deprecations.get(match[1]) || 0) + 1);
  }

  function appendLog(line) {
    const known = app.deprecations.size;
    collectDeprecation(line);
    if (app.deprecations.size !== known && app.view === "overview") render();
    app.logs.push(line);
    if (app.logs.length > LOG_LIMIT) app.logs.splice(0, app.logs.length - LOG_LIMIT);
    if (app.view !== "logs" || app.logPaused || !logVisible(line)) return;
    const body = document.getElementById("logBody");
    if (!body) return;
    body.append(logLineNode(line));
    while (body.childNodes.length > LOG_LIMIT) body.removeChild(body.firstChild);
    body.scrollTop = body.scrollHeight;
  }

  function logLineNode(line) {
    const div = document.createElement("div");
    div.className = `log-line level-${logLevelOf(line)}`;
    div.textContent = line;
    return div;
  }

  function renderLogBody() {
    const body = document.getElementById("logBody");
    if (!body) return;
    body.replaceChildren(...app.logs.filter(logVisible).map(logLineNode));
    body.scrollTop = body.scrollHeight;
  }

  async function downloadText(name, text, _type = "text/plain") {
    try {
      const path = await invoke("save_text_file", { defaultName: name, content: text });
      if (path) toast(`已导出到 ${path}`);
    } catch (error) {
      toast(`导出失败：${error}`);
    }
  }

  // ---- events ------------------------------------------------------------

  function handleClick(event) {
    const target = event.target.closest("[data-action], [data-view]");
    if (!target || target.disabled) return;
    if (target.dataset.view && !target.dataset.action) {
      const leavingWorkshop = app.view === "workshop" && target.dataset.view !== "workshop";
      app.view = target.dataset.view;
      render();
      // The edit that blurred on this click is still in its save debounce,
      // so workshopUnapplied alone would miss it.
      const selected = app.index.selected;
      const workshopEdited = app.workshopUnapplied || app.workshopPending.has(selected) || app.workshopSaving.has(selected);
      if (leavingWorkshop && workshopEdited && app.status?.running && app.index.settings.autoReload) applyActive(false);
      if (app.view === "groups") refreshRuntime();
      if (app.view === "connections") pollConnections();
      if (app.view === "settings") loadCores();
      return;
    }
    const { action, id } = target.dataset;
    const handlers = {
      "toggle-core": () => (app.status?.running ? stopCore() : applyActive(true)),
      reload: () => applyActive(false),
      "workshop-apply": () => applyActive(false),
      "set-theme": () => {
        applyTheme(id);
        saveIndex();
        render();
      },
      "substore-save": saveSubStore,
      "substore-edit": () => {
        app.subStoreEditing = true;
        render();
      },
      "substore-cancel": () => {
        app.subStoreEditing = false;
        render();
      },
      "substore-reload": () => {
        app.subStoreLoaded = "";
        render();
      },
      "substore-open": () => invoke("open_url", { url: subStoreUrl() || "https://github.com/sub-store-org/Sub-Store" }).catch((error) => toast(String(error))),
      elevate: () => invoke("relaunch_as_admin", { connect: Boolean(target.dataset.connect) || Boolean(app.status?.running) }).catch((error) => toast(String(error))),
      "dismiss-error": () => {
        app.error = "";
        render();
      },
      mode: () => setMode(target.dataset.mode),
      "select-outbound": () => selectOutbound(target.dataset.group, target.dataset.name),
      "test-group": () => testGroups([id]),
      "test-all": () => testGroups(groupEntries().map(([name]) => name)),
      "toggle-group": () => {
        if (app.collapsed.has(id)) app.collapsed.delete(id);
        else app.collapsed.add(id);
        render();
      },
      "conn-tab": () => {
        app.connTab = target.dataset.tab;
        render();
      },
      "close-conn": () => closeConnection(id),
      "close-all-conns": () => closeConnection(""),
      "log-clear": async () => {
        app.logs = [];
        await invoke("kernel_clear_logs").catch(() => {});
        renderLogBody();
      },
      "log-copy": () => navigator.clipboard.writeText(app.logs.filter(logVisible).join("\n")).then(() => toast("已复制日志")),
      "log-save": () => downloadText(`sing-box-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.log`, app.logs.join("\n")),
      "log-pause": () => {
        app.logPaused = !app.logPaused;
        if (!app.logPaused) renderLogBody();
        render();
      },
      "reset-overrides": () => {
        app.index.settings.overrides = defaultSettings().overrides;
        saveIndex();
        scheduleReload(true);
      },
      "profile-use": () => selectProfile(id),
      "profile-edit": () => editProfile(id),
      "profile-update": () => updateRemote(profileById(id)),
      "profile-copy": async () => {
        const profile = profileById(id);
        if (profile?.kind === "workshop") await flushWorkshopSaves();
        await navigator.clipboard.writeText(await invoke("profile_read", { id }));
        toast("已复制配置 JSON");
      },
      "profile-export": async () => {
        const profile = profileById(id);
        if (!profile) return;
        if (profile.kind === "workshop") await flushWorkshopSaves();
        await downloadText(`${profile.name}.json`, await invoke("profile_read", { id }), "application/json");
      },
      "profile-settings": () => openProfileDialog(profileById(id)),
      "profile-delete": () => confirmDelete(profileById(id)),
      "new-workshop": () => openProfileDialog({ kind: "workshop" }),
      "new-remote": () => openProfileDialog({ kind: "remote" }),
      "new-local": () => openProfileDialog({ kind: "local" }),
      "import-file": importProfileFile,
      "workshop-use": () => selectProfile(app.workshopEditing),
      "dialog-close": () => els.dialog.close(),
      "dialog-save-profile": saveProfileDialog,
      "dialog-delete-profile": async () => {
        els.dialog.close();
        await deleteProfile(id);
      },
      "editor-format": () => {
        const editor = document.getElementById("editorText");
        const parsed = safeParse(editor.value);
        if (!parsed) return setEditorMessage("不是合法 JSON", true);
        editor.value = JSON.stringify(parsed, null, 2);
        setEditorMessage("已格式化");
      },
      "editor-check": async () => {
        try {
          await invoke("kernel_check", { config: document.getElementById("editorText").value });
          setEditorMessage("sing-box check 通过");
        } catch (error) {
          setEditorMessage(String(error), true);
        }
      },
      "editor-save": () => saveEditor(id),
      "allow-deprecated": () => allowDeprecated(id.split(",")),
      "remove-deprecated": () => {
        app.index.settings.deprecatedEnv = app.index.settings.deprecatedEnv.filter((name) => name !== id);
        saveIndex();
        invoke("kernel_set_deprecated_env", { names: app.index.settings.deprecatedEnv }).catch(() => {});
        toast("已移除，下次连接时生效");
        render();
      },
      "check-releases": loadReleases,
      "install-core": () => installCore(id),
      "use-core": () => useCore(target.dataset.path || null),
      "remove-core": () => removeCore(id),
      "open-data-dir": () => invoke("open_data_dir").catch((error) => toast(String(error))),
      "mcp-copy": () => navigator.clipboard.writeText(mcpCommand(id)).then(() => toast("已复制")),
      "mcp-save-port": async () => {
        const value = document.getElementById("mcpPort")?.value;
        if (!validPort(value)) return toast("端口需要是 1024–65535 之间的整数");
        app.index.settings.mcp.port = Number(value);
        saveIndex();
        await configureMcp();
        toast(app.mcpInfo?.running ? "端口已保存" : "端口已保存，但 MCP 未能启动");
      },
      "save-core-path": async () => {
        try {
          app.status = await invoke("kernel_set_core_path", { path: document.getElementById("corePath").value || null });
          toast(app.status.coreOverride ? "已使用指定内核" : "已恢复自动查找");
        } catch (error) {
          toast(String(error));
        }
        render();
      },
      "clear-cache": async () => {
        try {
          await invoke("kernel_clear_cache");
          toast("已清除缓存");
        } catch (error) {
          toast(String(error));
        }
      },
    };
    handlers[action]?.();
  }

  function handleChange(event) {
    const target = event.target.closest("[data-change]");
    if (!target) return;
    const kind = target.dataset.change;
    if (kind === "select-profile") selectProfile(target.value);
    if (kind === "workshop-profile") {
      app.workshopEditing = target.value;
      render();
    }
    if (kind === "setting") {
      app.index.settings[target.dataset.key] = target.checked;
      saveIndex();
      if (target.dataset.key === "followCoreTarget") syncWorkshopCore().then(() => scheduleReload());
      render();
    }
    if (kind === "mcp-setting") {
      app.index.settings.mcp[target.dataset.key] = target.checked;
      saveIndex();
      if (target.dataset.key === "enabled") configureMcp();
      render();
    }
    if (kind === "override") {
      const key = target.dataset.key;
      const profileValue = key === "tun" ? app.activeInfo?.hasTun : app.activeInfo?.[key];
      const value = target.type === "checkbox" ? target.checked : target.value;
      app.index.settings.overrides[key] = target.type === "checkbox" ? (value === profileValue ? null : value) : value;
      saveIndex();
      scheduleReload(true);
    }
    if (kind === "log-level") {
      app.logLevel = target.value;
      renderLogBody();
    }
    if (kind === "conn-sort") {
      app.connSort = target.value;
      renderConnectionTable();
    }
  }

  function handleInput(event) {
    const target = event.target.closest("[data-input]");
    if (!target) return;
    if (target.dataset.input === "log-search") {
      app.logSearch = target.value;
      renderLogBody();
    }
    if (target.dataset.input === "conn-search") {
      app.connSearch = target.value;
      renderConnectionTable();
    }
  }

  // ---- dialogs -----------------------------------------------------------

  function openDialog(html) {
    els.dialog.innerHTML = html;
    if (!els.dialog.open) els.dialog.showModal();
  }

  function openProfileDialog(profile) {
    const existing = Boolean(profile.id);
    const kind = profile.kind;
    const title = existing ? "配置文件设置" : { workshop: "新建工坊配置", remote: "导入远程配置", local: "新建本地配置" }[kind];
    openDialog(`
      <form method="dialog" class="dialog-body">
        <h2>${esc(title)}</h2>
        <p class="muted">${esc({
          workshop: "用配置工坊可视化编辑：节点、订阅、分流组、规则、DNS。修改实时保存，正在使用时自动重载内核。",
          remote: "从链接下载完整的 sing-box JSON 配置（不是节点订阅）。节点订阅请在配置工坊的「订阅」页导入。",
          local: "直接编写或粘贴 sing-box JSON 配置。",
        }[kind])}</p>
        <label class="form-field">名称<input id="profileName" value="${esc(profile.name || "")}" placeholder="例如：日常" required /></label>
        ${kind === "remote" ? `
          <label class="form-field">链接<input id="profileUrl" value="${esc(profile.url || "")}" placeholder="https://" /></label>
          <div class="form-row">
            <label class="check"><input id="profileAutoUpdate" type="checkbox" ${profile.autoUpdate !== false ? "checked" : ""} />自动更新</label>
            <label class="form-field inline">间隔（分钟）<input id="profileInterval" type="number" min="15" value="${esc(profile.updateInterval || 1440)}" /></label>
          </div>` : ""}
        ${kind === "local" && !existing ? `
          <label class="form-field">内容<textarea id="profileContent" class="code" rows="10" placeholder="粘贴 sing-box config.json，留空则创建最小模板"></textarea></label>` : ""}
        <footer>
          <button type="button" class="btn" data-action="dialog-close">取消</button>
          <button type="button" class="btn primary" data-action="dialog-save-profile" data-id="${esc(profile.id || "")}" data-kind="${esc(kind)}">${existing ? "保存" : "创建"}</button>
        </footer>
      </form>
    `);
    document.getElementById("profileName").focus();
  }

  async function saveProfileDialog() {
    const button = els.dialog.querySelector("[data-action=dialog-save-profile]");
    const { id, kind } = button.dataset;
    const name = document.getElementById("profileName").value.trim();
    if (!name) return toast("请填写名称");
    const url = document.getElementById("profileUrl")?.value.trim();
    if (kind === "remote" && !/^https?:\/\//i.test(url || "")) return toast("请填写 http(s) 链接");
    const remote = kind === "remote"
      ? {
        url,
        autoUpdate: document.getElementById("profileAutoUpdate").checked,
        updateInterval: Math.max(15, Number(document.getElementById("profileInterval").value) || 1440),
      }
      : {};
    if (id) {
      Object.assign(profileById(id), { name }, remote);
      saveIndex();
      els.dialog.close();
      render();
      return;
    }
    const profile = { id: newProfileId(), name, kind, updatedAt: kind === "remote" ? 0 : Date.now(), ...remote };
    try {
      if (kind === "local") {
        const raw = document.getElementById("profileContent").value.trim();
        const config = raw ? safeParse(raw) : { log: { level: "info" }, inbounds: [{ type: "mixed", tag: "mixed-in", listen: "127.0.0.1", listen_port: 7890 }], outbounds: [{ type: "direct", tag: "direct" }] };
        if (!config || typeof config !== "object") return toast("内容不是合法 JSON");
        await createProfile(profile, JSON.stringify(config, null, 2));
      } else {
        await createProfile(profile);
      }
    } catch (error) {
      return toast(String(error));
    }
    els.dialog.close();
    if (kind === "workshop") {
      app.workshopEditing = profile.id;
      app.view = "workshop";
    }
    if (kind === "remote") updateRemote(profile);
    render();
  }

  function confirmDelete(profile) {
    openDialog(`
      <form method="dialog" class="dialog-body">
        <h2>删除配置文件</h2>
        <p>确定删除「${esc(profile.name)}」？${profile.kind === "workshop" ? "该配置在工坊中的节点、规则等编辑状态也会一并删除。" : ""}此操作无法撤销。</p>
        <footer>
          <button type="button" class="btn" data-action="dialog-close">取消</button>
          <button type="button" class="btn danger" data-action="dialog-delete-profile" data-id="${esc(profile.id)}">删除</button>
        </footer>
      </form>
    `);
  }

  async function editProfile(id) {
    const profile = profileById(id);
    if (profile.kind === "workshop") {
      app.workshopEditing = id;
      app.view = "workshop";
      render();
      return;
    }
    const content = await invoke("profile_read", { id }).catch(() => "");
    openDialog(`
      <form method="dialog" class="dialog-body wide">
        <h2>编辑「${esc(profile.name)}」</h2>
        ${profile.kind === "remote" ? `<p class="muted">远程配置下次更新时会覆盖这里的修改。</p>` : ""}
        <textarea id="editorText" class="code editor" spellcheck="false">${esc(content)}</textarea>
        <p id="editorMessage" class="editor-message"></p>
        <footer>
          <button type="button" class="btn" data-action="editor-format">格式化</button>
          <button type="button" class="btn" data-action="editor-check">校验</button>
          <span class="spacer"></span>
          <button type="button" class="btn" data-action="dialog-close">取消</button>
          <button type="button" class="btn primary" data-action="editor-save" data-id="${esc(id)}">保存</button>
        </footer>
      </form>
    `);
  }

  function setEditorMessage(text, isError = false) {
    const message = document.getElementById("editorMessage");
    message.textContent = text;
    message.classList.toggle("error", isError);
  }

  async function saveEditor(id) {
    const text = document.getElementById("editorText").value;
    const config = safeParse(text);
    if (!config || typeof config !== "object") return setEditorMessage("不是合法 JSON", true);
    await invoke("profile_write", { id, content: JSON.stringify(config, null, 2) });
    const profile = profileById(id);
    profile.updatedAt = Date.now();
    saveIndex();
    els.dialog.close();
    toast("已保存");
    if (id === app.index.selected) {
      app.activeInfo = inspectConfig(config);
      scheduleReload(true);
    }
    render();
  }

  function importProfileFile() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      if (!file) return;
      const config = safeParse(await file.text());
      if (!config || typeof config !== "object") return toast("文件不是合法 JSON");
      const profile = { id: newProfileId(), name: file.name.replace(/\.json$/i, ""), kind: "local", updatedAt: Date.now() };
      await createProfile(profile, JSON.stringify(config, null, 2));
      toast(`已导入「${profile.name}」`);
      render();
    });
    input.click();
  }

  // ---- rendering -----------------------------------------------------------

  // Mirror connection state into the tray menu and tooltip.
  function syncTray() {
    const state = {
      running: Boolean(app.status?.running),
      applying: Boolean(app.applying),
      mode: app.status?.running ? app.mode || "" : "",
      profile: selectedProfile()?.name || "",
    };
    const key = JSON.stringify(state);
    if (key === app.trayKey) return;
    app.trayKey = key;
    invoke("tray_sync", { state }).catch(() => {});
  }

  function render() {
    renderNav();
    syncTray();
    const workshop = app.view === "workshop";
    const subStore = app.view === "substore";
    els.view.hidden = workshop || subStore;
    els.workshopHost.hidden = !workshop;
    els.subStoreHost.hidden = !subStore;
    if (workshop) {
      renderWorkshop();
      return;
    }
    if (subStore) {
      renderSubStore();
      return;
    }
    const scroll = els.view.scrollTop;
    els.view.innerHTML = {
      overview: renderOverview,
      groups: renderGroups,
      connections: renderConnections,
      logs: renderLogs,
      profiles: renderProfiles,
      settings: renderSettings,
    }[app.view]();
    els.view.scrollTop = scroll;
    if (app.view === "logs") renderLogBody();
    if (app.view === "connections") renderConnectionTable();
  }

  function renderNav() {
    els.nav.innerHTML = VIEWS.map((view) => `
      <button class="nav-item ${app.view === view.id ? "active" : ""}" data-view="${view.id}">
        ${icon(view.icon)}<span>${esc(view.label)}</span>
      </button>
    `).join("");
    const running = Boolean(app.status?.running);
    const profile = selectedProfile();
    els.navFooter.innerHTML = `
      <div class="nav-status ${running ? "on" : ""}">
        <span class="dot"></span>
        <div>
          <strong>${app.applying ? "正在应用…" : running ? "已连接" : "未连接"}</strong>
          <span>${esc(profile?.name || "未选择配置")}${running && app.mode ? ` · ${esc(modeLabel(app.mode))}` : ""}</span>
        </div>
      </div>
    `;
  }

  function pageHead(title, subtitle, actions = "") {
    return `
      <header class="page-head">
        <div>
          <h1>${esc(title)}</h1>
          ${subtitle ? `<p>${subtitle}</p>` : ""}
        </div>
        ${actions ? `<div class="actions">${actions}</div>` : ""}
      </header>
    `;
  }

  function errorBlock() {
    if (!app.error) return "";
    const deprecated = [...new Set([...app.error.matchAll(/ENABLE_DEPRECATED_([A-Z0-9_]+)=true/g)].map((match) => match[1]))];
    return `
      <div class="alert error">
        <div class="alert-body">
          <pre>${esc(app.error)}</pre>
          ${deprecated.length ? `<p>当前内核拒绝运行即将移除的弃用字段。建议按上方链接迁移配置；也可以先为这些字段开启兼容（环境变量 ${deprecated.map((name) => `<code>ENABLE_DEPRECATED_${esc(name)}</code>`).join("、")}）继续使用。</p>` : ""}
        </div>
        <div class="actions">
          ${deprecated.length ? `<button class="btn small primary" data-action="allow-deprecated" data-id="${esc(deprecated.join(","))}">兼容并重试</button>` : ""}
          <button class="btn small" data-action="dismiss-error">关闭</button>
        </div>
      </div>
    `;
  }

  function deprecationBlock() {
    if (!app.deprecations.size || !app.status?.running) return "";
    return `
      <section class="card deprecations">
        <div class="card-head"><h2>弃用提示</h2><span class="muted">${app.deprecations.size} 项 · sing-box ${esc(app.status.version || "")}</span></div>
        <ul>${[...app.deprecations.keys()].map((message) => `<li>${esc(message)}</li>`).join("")}</ul>
        <p class="muted small">这些字段仍可使用，但会在后续版本移除；alpha 内核会更早拒绝运行它们。工坊配置可在「设置」开启「工坊目标版本跟随内核」重新生成。</p>
      </section>
    `;
  }

  function renderOverview() {
    const running = Boolean(app.status?.running);
    const profile = selectedProfile();
    const info = app.activeInfo;
    const overrides = app.index.settings.overrides;
    const effectiveTun = info?.hasTun && overrides.tun !== false;
    const needsAdmin = effectiveTun && app.status && !app.status.elevated;
    const uptime = running && app.status.startedAt ? formatDuration(Date.now() - app.status.startedAt) : "";

    if (!app.index.profiles.length) {
      return `${pageHead("概览", "")}
        <section class="card onboarding">
          <h2>还没有配置文件</h2>
          <p>先创建一个配置：用配置工坊从节点、订阅一步步搭建，或直接导入现成的 sing-box 配置。</p>
          <div class="actions">
            <button class="btn primary" data-action="new-workshop">${icon("workshop")}用配置工坊新建</button>
            <button class="btn" data-action="new-remote">导入远程配置</button>
            <button class="btn" data-action="import-file">导入本地文件</button>
          </div>
        </section>`;
    }

    return `
      ${pageHead("概览", "")}
      <section class="card hero ${running ? "on" : ""}">
        <button class="power" data-action="toggle-core" ${app.applying || !app.status?.corePath ? "disabled" : ""} title="${running ? "断开" : "连接"}">${icon("power")}</button>
        <div class="hero-text">
          <strong>${app.applying ? "正在应用配置…" : running ? "已连接" : "未连接"}</strong>
          <span>${running ? `已运行 ${esc(uptime)} · sing-box ${esc(app.status.version || "")}${channelOf(app.status.version) !== "stable" ? ` <span class="tag pre">${esc(channelOf(app.status.version))}</span>` : ""}` : esc(app.status?.lastExit || (app.status?.corePath ? "点击左侧按钮连接" : "未找到 sing-box 内核，请在设置中指定"))}</span>
        </div>
        <label class="hero-profile">
          <span>配置文件</span>
          <select data-change="select-profile">
            ${app.index.profiles.map((item) => `<option value="${esc(item.id)}" ${item.id === profile?.id ? "selected" : ""}>${esc(item.name)} · ${PROFILE_KINDS[item.kind]}</option>`).join("")}
          </select>
        </label>
        ${running && !app.index.settings.autoReload ? `<button class="btn" data-action="reload">重新加载</button>` : ""}
      </section>
      ${needsAdmin ? `
        <div class="alert warn">
          <span>当前配置包含 TUN 入站，需要管理员权限。可在下方关闭 TUN 改用系统代理，或以管理员身份重启客户端。</span>
          <button class="btn small" data-action="elevate" data-connect="1">以管理员身份重启并连接</button>
        </div>` : ""}
      ${errorBlock()}
      ${deprecationBlock()}
      <div class="stat-grid">
        ${statCard("up", "上传", `<span id="liveUp">${formatRate(app.traffic.up)}</span>`, `总计 <span id="liveUpTotal">${formatBytes(app.totals.up)}</span>`)}
        ${statCard("down", "下载", `<span id="liveDown">${formatRate(app.traffic.down)}</span>`, `总计 <span id="liveDownTotal">${formatBytes(app.totals.down)}</span>`)}
        ${statCard("memory", "内存", `<span id="liveMem">${running ? formatBytes(app.memory) : "—"}</span>`, "内核占用")}
        ${statCard("connections", "连接", `<span id="liveConn">${running ? app.connections.length : "—"}</span>`, `<a data-view="connections">查看连接</a>`)}
      </div>
      <div class="two-col">
        <section class="card">
          <div class="card-head"><h2>出站模式</h2><span class="muted">即时生效，不重启内核</span></div>
          <div class="segmented">
            ${modes().map((mode) => `<button class="${app.mode.toLowerCase() === mode.toLowerCase() ? "active" : ""}" data-action="mode" data-mode="${esc(mode)}" ${running ? "" : "disabled"}>${esc(modeLabel(mode))}</button>`).join("")}
          </div>
          ${running && modes().length < 2 ? `<p class="muted small">当前配置没有 clash_mode 规则，只有规则模式。工坊配置可在「设置 → Clash 模式规则」开启。</p>` : ""}
        </section>
        <section class="card">
          <div class="card-head">
            <h2>快捷开关</h2>
            ${Object.values(overrides).some((value) => value !== null && value !== "") ? `<button class="link" data-action="reset-overrides">恢复为配置默认</button>` : `<span class="muted">叠加在当前配置之上</span>`}
          </div>
          ${switchRow("systemProxy", "系统代理", info?.hasSystemProxyInbound ? `HTTP 代理 ${esc(info.ports.join("、"))}，退出时自动还原` : "配置中没有 mixed/http 入站", info?.hasSystemProxyInbound, overrides.systemProxy ?? info?.systemProxy)}
          ${switchRow("tun", "TUN 模式", info?.hasTun ? "虚拟网卡接管全部流量，需要管理员权限" : "配置中没有 TUN 入站", info?.hasTun, info?.hasTun && overrides.tun !== false)}
          ${switchRow("allowLan", "允许局域网连接", info?.hasProxyInbound ? "代理端口监听 0.0.0.0" : "配置中没有代理入站", info?.hasProxyInbound, overrides.allowLan ?? info?.allowLan)}
          <div class="switch-row">
            <div><strong>日志等级</strong><span>覆盖配置中的 log.level</span></div>
            <select data-change="override" data-key="logLevel">
              <option value="">跟随配置（${esc(info?.logLevel || "info")}）</option>
              ${["trace", "debug", "info", "warn", "error"].map((level) => `<option value="${level}" ${overrides.logLevel === level ? "selected" : ""}>${level}</option>`).join("")}
            </select>
          </div>
        </section>
      </div>
    `;
  }

  function statCard(iconName, label, value, foot) {
    return `
      <section class="card stat">
        <div class="stat-label">${icon(iconName)}${esc(label)}</div>
        <div class="stat-value">${value}</div>
        <div class="stat-foot">${foot}</div>
      </section>
    `;
  }

  function switchRow(key, title, hint, enabled, checked) {
    return `
      <label class="switch-row ${enabled ? "" : "disabled"}">
        <div><strong>${esc(title)}</strong><span>${hint}</span></div>
        <input type="checkbox" class="switch" data-change="override" data-key="${key}" ${checked ? "checked" : ""} ${enabled ? "" : "disabled"} />
      </label>
    `;
  }

  function modes() {
    if (app.modes.length) return app.modes;
    return ["Rule", "Global", "Direct"];
  }

  function modeLabel(mode) {
    return { rule: "规则", global: "全局", direct: "直连" }[String(mode).toLowerCase()] || mode;
  }

  function updateLive() {
    const set = (id, text) => {
      const element = document.getElementById(id);
      if (element) element.textContent = text;
    };
    set("liveUp", formatRate(app.traffic.up));
    set("liveDown", formatRate(app.traffic.down));
    set("liveUpTotal", formatBytes(app.totals.up));
    set("liveDownTotal", formatBytes(app.totals.down));
    set("liveMem", app.status?.running ? formatBytes(app.memory) : "—");
    set("liveConn", app.status?.running ? String(app.connections.length) : "—");
  }

  function groupEntries() {
    if (!app.proxies) return [];
    let order = [];
    try {
      order = (JSON.parse(app.lastApplied || "{}").outbounds || []).map((outbound) => outbound.tag);
    } catch (error) {
      order = [];
    }
    const position = (name) => {
      const index = order.indexOf(name);
      return index < 0 ? Infinity : index;
    };
    return Object.entries(app.proxies)
      .filter(([name, proxy]) => Array.isArray(proxy.all) && name !== "GLOBAL")
      .sort(([a], [b]) => position(a) - position(b) || a.localeCompare(b));
  }

  function latestDelay(proxy) {
    const history = Array.isArray(proxy?.history) ? proxy.history : [];
    const delay = Number(history[history.length - 1]?.delay);
    return delay > 0 ? delay : 0;
  }

  function renderGroups() {
    const running = Boolean(app.status?.running);
    const groups = groupEntries();
    const head = pageHead("分组", "selector 分组点击即可切换；开启 cache file 时内核会记住选择。", running && groups.length
      ? `<button class="btn" data-action="test-all" ${app.testing.size ? "disabled" : ""}>全部测速</button>`
      : "");
    if (!running) return `${head}<section class="card empty">连接后显示运行中的分组。</section>`;
    if (!app.proxies) return `${head}<section class="card empty">正在读取分组…</section>`;
    if (!groups.length) return `${head}<section class="card empty">当前配置没有 selector / urltest 分组。</section>`;
    return head + groups.map(([name, group]) => {
      const selectable = String(group.type).toLowerCase() === "selector";
      const collapsed = app.collapsed.has(name);
      return `
        <section class="card group">
          <div class="group-head">
            <button class="group-toggle" data-action="toggle-group" data-id="${esc(name)}" title="${collapsed ? "展开" : "折叠"}">${collapsed ? "▸" : "▾"}</button>
            <strong>${esc(name)}</strong>
            <span class="tag">${esc(group.type)}</span>
            <span class="muted ellipsis">${esc(group.now || "")}</span>
            <span class="muted">${group.all.length} 项</span>
            <button class="btn small" data-action="test-group" data-id="${esc(name)}" ${app.testing.has(name) ? "disabled" : ""}>${app.testing.has(name) ? "测速中…" : "测速"}</button>
          </div>
          ${collapsed ? "" : `
          <div class="members">
            ${group.all.map((member) => {
              const delay = delayOf(member);
              const tone = delay === "testing" || !delay ? "" : delay < 0 ? "bad" : delay < 300 ? "ok" : delay < 800 ? "warn" : "bad";
              const label = delay === "testing" ? "…" : delay < 0 ? "超时" : delay ? `${delay} ms` : "";
              const type = app.proxies[member]?.type || "";
              return `
                <button class="member ${member === group.now ? "active" : ""}" ${selectable ? `data-action="select-outbound" data-group="${esc(name)}" data-name="${esc(member)}"` : "disabled"}>
                  <span class="member-name">${esc(member)}</span>
                  <span class="member-meta"><span>${esc(type)}</span><span class="delay ${tone}">${label}</span></span>
                </button>`;
            }).join("")}
          </div>`}
        </section>
      `;
    }).join("");
  }

  function renderConnections() {
    const running = Boolean(app.status?.running);
    return `
      ${pageHead("连接", "", `<button class="btn danger" data-action="close-all-conns" ${running && app.connections.length ? "" : "disabled"}>关闭全部</button>`)}
      <div class="toolbar">
        <div class="segmented small">
          <button class="${app.connTab === "active" ? "active" : ""}" data-action="conn-tab" data-tab="active">活动 <span id="connActiveCount">${app.connections.length}</span></button>
          <button class="${app.connTab === "closed" ? "active" : ""}" data-action="conn-tab" data-tab="closed">已关闭 <span id="connClosedCount">${app.closed.length}</span></button>
        </div>
        <input class="search" data-input="conn-search" value="${esc(app.connSearch)}" placeholder="搜索域名、IP、进程、规则、出站" />
        <select data-change="conn-sort">
          ${[["time", "按时间"], ["download", "按下载"], ["upload", "按上传"], ["host", "按目标"]].map(([value, label]) => `<option value="${value}" ${app.connSort === value ? "selected" : ""}>${label}</option>`).join("")}
        </select>
      </div>
      <section class="card table-card">
        ${running || app.closed.length ? `<table class="conn-table">
          <thead><tr><th>目标</th><th>网络</th><th>入站</th><th>规则</th><th>出站链</th><th>进程</th><th class="num">上传</th><th class="num">下载</th><th class="num">时长</th><th></th></tr></thead>
          <tbody id="connBody"></tbody>
        </table>` : `<div class="empty">连接后显示实时连接。</div>`}
      </section>
    `;
  }

  function renderConnectionTable() {
    const body = document.getElementById("connBody");
    const activeCount = document.getElementById("connActiveCount");
    const closedCount = document.getElementById("connClosedCount");
    if (activeCount) activeCount.textContent = String(app.connections.length);
    if (closedCount) closedCount.textContent = String(app.closed.length);
    if (!body) return;
    const closed = app.connTab === "closed";
    const query = app.connSearch.trim().toLowerCase();
    const rows = (closed ? app.closed : app.connections)
      .map((connection) => ({ connection, view: connectionView(connection) }))
      .filter(({ view }) => !query || view.search.includes(query));
    const sorters = {
      time: (a, b) => b.view.start - a.view.start,
      download: (a, b) => b.connection.download - a.connection.download,
      upload: (a, b) => b.connection.upload - a.connection.upload,
      host: (a, b) => a.view.target.localeCompare(b.view.target),
    };
    rows.sort(sorters[app.connSort] || sorters.time);
    body.innerHTML = rows.slice(0, 500).map(({ connection, view }) => `
      <tr>
        <td class="ellipsis" title="${esc(view.target)}">${esc(view.target)}</td>
        <td>${esc(view.network)}</td>
        <td>${esc(view.inbound)}</td>
        <td class="ellipsis" title="${esc(view.rule)}">${esc(view.rule)}</td>
        <td class="ellipsis" title="${esc(view.chain)}">${esc(view.chain)}</td>
        <td class="ellipsis" title="${esc(view.processPath)}">${esc(view.process)}</td>
        <td class="num">${formatBytes(connection.upload)}</td>
        <td class="num">${formatBytes(connection.download)}</td>
        <td class="num">${formatDuration((connection.closedAt || Date.now()) - view.start)}</td>
        <td>${closed ? "" : `<button class="icon-btn" data-action="close-conn" data-id="${esc(connection.id)}" title="关闭连接">×</button>`}</td>
      </tr>
    `).join("") || `<tr><td colspan="10" class="empty">${closed ? "暂无已关闭的连接" : "暂无连接"}</td></tr>`;
  }

  function connectionView(connection) {
    const meta = connection.metadata || {};
    const host = meta.host || meta.destinationIP || "";
    const target = `${host}${meta.destinationPort ? `:${meta.destinationPort}` : ""}`;
    const chain = Array.isArray(connection.chains) ? [...connection.chains].reverse().join(" → ") : "";
    const rule = `${connection.rule || ""}${connection.rulePayload ? ` (${connection.rulePayload})` : ""}`;
    const processPath = meta.processPath || "";
    const process = processPath.split(/[\\/]/).pop();
    const network = String(meta.network || "").toUpperCase();
    const inbound = meta.type || "";
    return {
      target,
      chain,
      rule,
      process,
      processPath,
      network,
      inbound,
      start: Date.parse(connection.start) || Date.now(),
      search: [target, meta.destinationIP, chain, rule, processPath, inbound].join(" ").toLowerCase(),
    };
  }

  function renderLogs() {
    return `
      ${pageHead("日志", "内核 stdout / stderr 与客户端操作记录。")}
      <div class="toolbar">
        <select data-change="log-level">
          <option value="all" ${app.logLevel === "all" ? "selected" : ""}>全部等级</option>
          ${LOG_LEVELS.slice(0, 5).map((level) => `<option value="${level}" ${app.logLevel === level ? "selected" : ""}>${level} 及以上</option>`).join("")}
        </select>
        <input class="search" data-input="log-search" value="${esc(app.logSearch)}" placeholder="搜索日志" />
        <button class="btn" data-action="log-pause">${app.logPaused ? "继续滚动" : "暂停滚动"}</button>
        <button class="btn" data-action="log-copy">复制</button>
        <button class="btn" data-action="log-save">保存到文件</button>
        <button class="btn" data-action="log-clear">清空</button>
      </div>
      <section class="card log-card"><div id="logBody" class="log-body"></div></section>
    `;
  }

  function renderProfiles() {
    const head = pageHead("配置文件", "工坊配置在配置工坊里可视化编辑并实时生效；远程配置按间隔自动更新；本地配置可直接编辑 JSON。", `
      <button class="btn primary" data-action="new-workshop">${icon("plus")}工坊配置</button>
      <button class="btn" data-action="new-remote">远程配置</button>
      <button class="btn" data-action="new-local">本地配置</button>
      <button class="btn" data-action="import-file">导入文件</button>
    `);
    if (!app.index.profiles.length) return `${head}<section class="card empty">还没有配置文件。</section>`;
    return head + `<div class="profile-list">${app.index.profiles.map((profile) => {
      const active = profile.id === app.index.selected;
      const meta = [
        profile.kind === "remote" ? esc(hostOf(profile.url)) : "",
        profile.updatedAt ? `更新于 ${esc(timeAgo(profile.updatedAt))}` : profile.kind === "remote" ? "尚未下载" : "",
        profile.kind === "remote" && profile.autoUpdate ? `每 ${esc(formatInterval(profile.updateInterval))} 自动更新` : "",
      ].filter(Boolean).join(" · ");
      return `
        <section class="card profile ${active ? "active" : ""}">
          <div class="profile-main">
            <div class="profile-title">
              <strong>${esc(profile.name)}</strong>
              <span class="tag kind-${profile.kind}">${PROFILE_KINDS[profile.kind]}</span>
              ${active ? `<span class="tag on">使用中</span>` : ""}
            </div>
            <span class="muted">${meta}</span>
            ${profile.lastError ? `<span class="error-text">上次更新失败：${esc(profile.lastError)}</span>` : ""}
          </div>
          <div class="actions">
            ${active ? "" : `<button class="btn primary" data-action="profile-use" data-id="${esc(profile.id)}">使用</button>`}
            <button class="btn" data-action="profile-edit" data-id="${esc(profile.id)}">${profile.kind === "workshop" ? "在工坊中编辑" : "编辑"}</button>
            ${profile.kind === "remote" ? `<button class="btn" data-action="profile-update" data-id="${esc(profile.id)}">更新</button>` : ""}
            <button class="btn" data-action="profile-copy" data-id="${esc(profile.id)}">复制 JSON</button>
            <button class="btn" data-action="profile-export" data-id="${esc(profile.id)}">导出</button>
            <button class="btn" data-action="profile-settings" data-id="${esc(profile.id)}">设置</button>
            <button class="btn danger" data-action="profile-delete" data-id="${esc(profile.id)}">删除</button>
          </div>
        </section>
      `;
    }).join("")}</div>`;
  }

  function renderWorkshop() {
    const workshops = app.index.profiles.filter((profile) => profile.kind === "workshop");
    if (!profileById(app.workshopEditing) || profileById(app.workshopEditing).kind !== "workshop") {
      const selected = selectedProfile();
      app.workshopEditing = selected?.kind === "workshop" ? selected.id : workshops[0]?.id || null;
    }
    renderWorkshopBar();
    const id = app.workshopEditing;
    els.workshopFrame.hidden = !id;
    if (id) loadWorkshopFrame(id);
  }

  // Resolves once the workshop page for `id` has loaded (and so has
  // reported its generated config through the host API).
  function loadWorkshopFrame(id) {
    if (app.workshopLoaded === id) return app.workshopReady || Promise.resolve();
    app.workshopLoaded = id;
    app.workshopReady = new Promise((resolve) => {
      els.workshopFrame.addEventListener("load", () => setTimeout(resolve, 50), { once: true });
    });
    els.workshopFrame.src = `workshop/index.html?profile=${encodeURIComponent(id)}`;
    return app.workshopReady;
  }

  // Before a workshop profile is (re)applied, let the workshop regenerate it
  // for the current core and persist the result, even if never opened.
  async function prepareWorkshopProfile(id) {
    if (profileById(id)?.kind !== "workshop") return;
    app.workshopEditing = id;
    await loadWorkshopFrame(id);
    await syncWorkshopCore();
  }

  function renderWorkshopBar() {
    if (app.view !== "workshop") return;
    const workshops = app.index.profiles.filter((profile) => profile.kind === "workshop");
    const editing = profileById(app.workshopEditing);
    if (!editing) {
      els.workshopBar.innerHTML = `
        <div class="workshop-empty">
          <h1>配置工坊</h1>
          <p>用可视化方式搭建 sing-box 配置：导入节点与订阅、编排分流组和规则、设计 DNS。生成的配置作为「工坊配置」保存，选中使用后修改即自动生效。</p>
          <button class="btn primary" data-action="new-workshop">${icon("plus")}新建工坊配置</button>
        </div>`;
      return;
    }
    const active = editing.id === app.index.selected;
    const running = Boolean(app.status?.running);
    els.workshopBar.innerHTML = `
      <strong>配置工坊</strong>
      <select data-change="workshop-profile">
        ${workshops.map((profile) => `<option value="${esc(profile.id)}" ${profile.id === editing.id ? "selected" : ""}>${esc(profile.name)}</option>`).join("")}
      </select>
      <span class="tag ${active ? "on" : ""}">${active ? (running ? "使用中" : "使用中 · 未连接") : "未使用"}</span>
      ${editing.updatedAt ? `<span class="muted">已保存 ${esc(timeAgo(editing.updatedAt))}</span>` : ""}
      <span class="spacer"></span>
      ${active && running && (app.workshopUnapplied || app.applying) ? `
        <span class="muted">${app.applying ? "正在应用…" : app.index.settings.autoReload ? "有修改未应用，离开工坊页时自动应用" : "有修改未应用"}</span>
        <button class="btn small primary" data-action="workshop-apply" ${app.applying ? "disabled" : ""}>应用到内核</button>` : ""}
      ${active ? "" : `<button class="btn small primary" data-action="workshop-use">使用此配置</button>`}
      <button class="btn small" data-action="new-workshop">${icon("plus")}新建</button>
    `;
  }

  // ---- Sub-Store ---------------------------------------------------------

  // The Sub-Store frontend, embedded like the workshop. It talks to the
  // user's own backend (`?api=`); the client keeps no Sub-Store data.
  function subStoreUrl() {
    const { backend, frontend } = app.index.settings.subStore;
    if (!backend) return "";
    try {
      const url = new URL(frontend || SUB_STORE_FRONTEND);
      url.searchParams.set("api", backend);
      return url.href;
    } catch (error) {
      return "";
    }
  }

  // A backend already configured in a workshop profile's Sub-Store section.
  function workshopSubStoreBackend() {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith(WORKSHOP_STATE_KEY)) continue;
      const backend = String(safeParse(localStorage.getItem(key))?.subStoreBackend || "").trim();
      if (backend) return backend;
    }
    return "";
  }

  function renderSubStore() {
    const url = subStoreUrl();
    const editing = app.subStoreEditing || !url;
    els.subStoreFrame.hidden = editing;
    if (editing) {
      const { backend, frontend } = app.index.settings.subStore;
      els.subStoreBar.innerHTML = `
        <div class="workshop-empty">
          <h1>Sub-Store</h1>
          <p>内嵌 Sub-Store 前端，管理订阅、组合订阅和节点处理。需要你自己运行的 Sub-Store 后端；工坊「订阅」页可以把 Sub-Store 订阅同步为节点。</p>
          <label class="form-field wide-field">后端地址
            <input id="subStoreBackend" value="${esc(backend || workshopSubStoreBackend())}" placeholder="http://127.0.0.1:3001/你的后端路径" />
            <span class="muted small">可直接粘贴 Sub-Store「我的」→ 后端管理里复制得到的链接（带 <code>?api=</code>），会同时识别前端和后端。${backend ? "" : "工坊配置里填过 Sub-Store 后端时会自动带出。"}</span>
          </label>
          <label class="form-field wide-field">前端地址
            <input id="subStoreFrontend" value="${esc(frontend)}" placeholder="${SUB_STORE_FRONTEND}" />
            <span class="muted small">留空使用官方托管前端；后端自带前端（如 Docker 镜像）时填它的地址，例如 <code>http://127.0.0.1:3001</code>。</span>
          </label>
          <div class="actions">
            <button class="btn primary" data-action="substore-save">保存并打开</button>
            ${url ? `<button class="btn" data-action="substore-cancel">取消</button>` : ""}
          </div>
        </div>`;
      return;
    }
    const { backend } = app.index.settings.subStore;
    els.subStoreBar.innerHTML = `
      <strong>Sub-Store</strong>
      <span class="muted mono ellipsis" title="${esc(backend)}">${esc(backend)}</span>
      <span class="spacer"></span>
      <button class="btn small" data-action="substore-reload">${icon("refresh")}刷新</button>
      <button class="btn small" data-action="substore-open">${icon("external")}在浏览器打开</button>
      <button class="btn small" data-action="substore-edit">设置</button>
    `;
    if (app.subStoreLoaded !== url) {
      app.subStoreLoaded = url;
      els.subStoreFrame.src = url;
    }
  }

  function saveSubStore() {
    let backend = document.getElementById("subStoreBackend")?.value.trim() || "";
    let frontend = document.getElementById("subStoreFrontend")?.value.trim() || "";
    // Sub-Store's copy button gives <frontend>/?api=<backend>.
    try {
      const link = new URL(backend);
      const api = link.searchParams.get("api");
      if (api) {
        backend = api.trim();
        if (!frontend) frontend = `${link.origin}${link.pathname}`;
      }
    } catch (error) {
      // Validated below.
    }
    backend = backend.replace(/\/+$/, "");
    frontend = frontend.replace(/\/+$/, "");
    if (frontend === SUB_STORE_FRONTEND) frontend = "";
    if (!/^https?:\/\/[^/]/i.test(backend)) return toast("请填写 http(s):// 开头的 Sub-Store 后端地址");
    if (frontend && !/^https?:\/\/[^/]/i.test(frontend)) return toast("前端地址需以 http(s):// 开头");
    app.index.settings.subStore = { backend, frontend };
    app.subStoreEditing = false;
    saveIndex();
    render();
  }

  // ---- MCP -----------------------------------------------------------------

  // AI assistants call these tools over MCP; src-tauri/src/mcp.rs relays
  // their JSON-RPC here. Workshop tools edit workshop profiles through the
  // embedded workshop. Tools that touch the running core are listed only
  // with settings.mcp.allowRuntime, so by default an assistant cannot cut
  // the connection.

  function validPort(value) {
    const port = Number(value);
    return Number.isInteger(port) && port >= 1024 && port <= 65535;
  }

  async function configureMcp() {
    const { enabled, port } = app.index.settings.mcp;
    try {
      app.mcpInfo = await invoke("mcp_configure", { enabled, port });
    } catch (error) {
      app.mcpInfo = { running: false, port, error: String(error) };
    }
    if (app.view === "settings") render();
  }

  function handleMcpRequest({ id, message }) {
    app.mcpQueue = app.mcpQueue.then(async () => {
      const failure = (error) => ({ jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32603, message: String(error?.message || error) } });
      const response = mcpLib ? await mcpRpc().handle(message).catch(failure) : failure("MCP 工具没有加载");
      await invoke("mcp_respond", { id, body: response ? JSON.stringify(response) : "" }).catch(() => {});
    });
  }

  function mcpRpc() {
    app.mcpRpc ??= mcpLib.createRpcHandler({
      serverInfo: { name: "sarrange", title: "Sarrange", version: CLIENT_VERSION },
      instructions: [
        ...mcpLib.BASE_INSTRUCTIONS,
        "这是 Sarrange 客户端。工坊工具编辑「工坊」配置文件：profile 参数选择配置（list_profiles 查看；省略时用工坊页正在编辑的配置），修改实时保存到配置文件。",
        "内核正在使用的配置被修改后，内核仍运行修改前的配置，直到用户在工坊页点「应用到内核」。",
        "连接/断开、切换配置文件、模式和节点等运行时控制默认关闭，需要用户在 Sarrange「设置 → MCP」中允许。",
      ].join("\n"),
      listTools: mcpTools,
      unknownTool: (name) => (mcpRuntimeTools().some((tool) => tool.name === name)
        ? `${name} 属于运行时控制，当前未允许：请用户在 Sarrange「设置 → MCP」中打开「允许 AI 控制内核」`
        : ""),
      async callTool(tool, args) {
        try {
          return mcpLib.toolResult(await tool.run(args));
        } catch (error) {
          return mcpLib.toolError(error);
        }
      },
    });
    return app.mcpRpc;
  }

  function mcpTools() {
    app.mcpWorkshopTools ??= mcpLib.createWorkshopTools().map((tool) => ({
      ...tool,
      inputSchema: {
        ...tool.inputSchema,
        properties: {
          profile: { type: "string", description: "工坊配置文件的 id 或名称；省略时用工坊页正在编辑的配置，或正在使用的工坊配置" },
          ...tool.inputSchema.properties,
        },
      },
      run: (args) => withWorkshopProfile(args.profile, (api) => tool.run(api, args)),
    }));
    return [...mcpClientTools(), ...app.mcpWorkshopTools, ...(app.index.settings.mcp.allowRuntime ? mcpRuntimeTools() : [])];
  }

  function profileFor(ref) {
    const profile = ref ? profileById(ref) || app.index.profiles.find((item) => item.name === ref) : selectedProfile();
    if (!profile) throw new Error(ref ? `没有 id 或名称为「${ref}」的配置文件，先用 list_profiles 查看` : "还没有正在使用的配置文件");
    return profile;
  }

  function workshopProfileFor(ref) {
    const workshops = app.index.profiles.filter((profile) => profile.kind === "workshop");
    if (ref) {
      const profile = workshops.find((item) => item.id === ref) || workshops.find((item) => item.name === ref);
      if (!profile) throw new Error(`没有 id 或名称为「${ref}」的工坊配置，先用 list_profiles 查看`);
      return profile;
    }
    const editing = profileById(app.workshopEditing);
    if (editing?.kind === "workshop") return editing;
    if (selectedProfile()?.kind === "workshop") return selectedProfile();
    if (workshops.length === 1) return workshops[0];
    throw new Error(workshops.length ? "有多个工坊配置，请用 profile 参数指定（list_profiles 查看）" : "还没有工坊配置，先用 create_workshop_profile 新建");
  }

  // Loads the profile into the workshop frame (the workshop page follows),
  // runs the tool on its editing API and saves the regenerated config.
  async function withWorkshopProfile(ref, work) {
    const profile = workshopProfileFor(ref);
    app.workshopEditing = profile.id;
    await loadWorkshopFrame(profile.id);
    const api = els.workshopFrame.contentWindow?.__SINGBOX_WORKSHOP__?.editing;
    if (!api) throw new Error("配置工坊没有加载，请重试");
    const result = await work(api);
    // Saves are debounced; write now so the profile file, and the next
    // apply, have the edit before the assistant hears back.
    await flushWorkshopSaves(true);
    renderWorkshopBar();
    const unapplied = profile.id === app.index.selected && app.status?.running && app.workshopUnapplied;
    return {
      profile: { id: profile.id, name: profile.name },
      ...result,
      ...(unapplied ? { note: `已保存到配置文件。内核仍在运行修改前的配置，用户在工坊页点「应用到内核」${app.index.settings.mcp.allowRuntime ? "或调用 apply_config " : ""}后生效。` } : {}),
    };
  }

  function profileSummary(profile) {
    return {
      id: profile.id,
      name: profile.name,
      kind: profile.kind,
      selected: profile.id === app.index.selected,
      ...(profile.updatedAt ? { updatedAt: new Date(profile.updatedAt).toISOString() } : {}),
      ...(profile.kind === "remote" ? { url: mcpLib.redactUrl(profile.url), autoUpdate: profile.autoUpdate !== false, ...(profile.lastError ? { lastError: profile.lastError } : {}) } : {}),
    };
  }

  function coreSummary() {
    const status = app.status || {};
    return {
      running: Boolean(status.running),
      version: status.version || "",
      ...(status.running && app.mode ? { mode: app.mode } : {}),
      ...(app.error ? { error: app.error.split("\n")[0] } : {}),
    };
  }

  function mcpClientTools() {
    return [
      {
        name: "client_status",
        title: "客户端状态",
        description: "Sarrange 与内核的状态：内核是否运行、版本与模式、正在使用的配置文件、工坊中是否有未应用到内核的修改、是否允许运行时控制。",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        run: () => ({
          client: CLIENT_VERSION,
          core: coreSummary(),
          selectedProfile: selectedProfile() ? profileSummary(selectedProfile()) : null,
          workshopUnapplied: Boolean(app.workshopUnapplied),
          runtimeControl: app.index.settings.mcp.allowRuntime,
        }),
      },
      {
        name: "list_profiles",
        title: "列出配置文件",
        description: "列出全部配置文件：id、名称、类型（workshop 工坊 / local 本地 / remote 远程）、是否正在使用。工坊工具只能编辑 workshop 类型。",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        run: () => ({ profiles: app.index.profiles.map(profileSummary) }),
      },
      {
        name: "create_workshop_profile",
        title: "新建工坊配置",
        description: "新建一个「工坊」配置文件（默认模板），之后用工坊工具的 profile 参数编辑它。不会切换正在使用的配置。",
        inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
        async run(args) {
          const name = String(args.name || "").trim();
          if (!name) throw new Error("name 不能为空");
          const profile = { id: newProfileId(), name, kind: "workshop", updatedAt: Date.now() };
          await createProfile(profile);
          render();
          return withWorkshopProfile(profile.id, () => ({ created: true }));
        },
      },
      {
        name: "get_profile_config",
        title: "查看配置文件内容",
        description: "读取任一配置文件（工坊、本地或远程）当前保存的 sing-box 配置：概况，以及 sections 指定的顶层段（如 dns、route、outbounds，或 all），凭据显示为 <hidden>。",
        inputSchema: {
          type: "object",
          properties: {
            profile: { type: "string", description: "配置文件 id 或名称；省略为正在使用的配置" },
            sections: { type: "array", items: { type: "string" } },
          },
        },
        annotations: { readOnlyHint: true },
        async run(args) {
          const profile = profileFor(args.profile);
          await flushWorkshopSaves(true);
          const config = safeParse(await invoke("profile_read", { id: profile.id }).catch(() => ""));
          if (!config || typeof config !== "object") throw new Error(`配置「${profile.name}」还没有内容或不是合法 JSON`);
          return {
            profile: profileSummary(profile),
            summary: mcpLib.summarizeConfig(config),
            ...(Array.isArray(args.sections) && args.sections.length ? { config: mcpLib.pickSections(config, args.sections) } : {}),
          };
        },
      },
    ];
  }

  // Only with settings.mcp.allowRuntime: these change what the core runs.
  function mcpRuntimeTools() {
    const requireRunning = () => {
      if (!app.status?.running) throw new Error("内核未运行");
    };
    const groupFor = (name) => {
      const group = app.proxies?.[name];
      if (!group || !Array.isArray(group.all)) throw new Error(`没有分组「${name}」，先用 list_proxy_groups 查看`);
      return group;
    };
    return [
      {
        name: "use_profile",
        title: "切换配置文件",
        description: "切换正在使用的配置文件；内核运行中时会用新配置重启内核，连接会短暂中断。",
        inputSchema: { type: "object", properties: { profile: { type: "string", description: "配置文件 id 或名称" } }, required: ["profile"] },
        annotations: { destructiveHint: true },
        async run(args) {
          const profile = profileFor(args.profile);
          await selectProfile(profile.id);
          return { selectedProfile: profileSummary(profile), core: coreSummary() };
        },
      },
      {
        name: "connect",
        title: "连接",
        description: "用正在使用的配置文件启动内核（先 sing-box check）。",
        inputSchema: { type: "object", properties: {} },
        async run() {
          await applyActive(true);
          return { core: coreSummary() };
        },
      },
      {
        name: "disconnect",
        title: "断开",
        description: "停止内核，系统代理与 TUN 随之断开。",
        inputSchema: { type: "object", properties: {} },
        annotations: { destructiveHint: true },
        async run() {
          await stopCore();
          return { core: coreSummary() };
        },
      },
      {
        name: "apply_config",
        title: "应用到内核",
        description: "把正在使用的配置文件的最新内容应用到运行中的内核：sing-box check 通过后重启内核，连接会短暂中断；校验失败时内核保持原样。",
        inputSchema: { type: "object", properties: {} },
        annotations: { destructiveHint: true },
        async run() {
          requireRunning();
          await applyActive(false);
          return { core: coreSummary() };
        },
      },
      {
        name: "set_mode",
        title: "切换模式",
        description: "切换 Clash 模式（如 Rule、Global、Direct）。",
        inputSchema: { type: "object", properties: { mode: { type: "string" } }, required: ["mode"] },
        async run(args) {
          requireRunning();
          await refreshRuntime();
          if (app.modes.length && !app.modes.includes(args.mode)) throw new Error(`可选模式：${app.modes.join(" / ")}`);
          await clashApi("PATCH", "/configs", { mode: args.mode });
          app.mode = args.mode;
          render();
          return { mode: app.mode };
        },
      },
      {
        name: "list_proxy_groups",
        title: "列出分组",
        description: "运行中内核的分组：类型、当前选中的成员和各成员最近一次延迟（毫秒，0 表示未测，-1 表示失败）。",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        async run() {
          requireRunning();
          await refreshRuntime();
          return {
            groups: groupEntries().map(([name, group]) => ({
              name,
              type: group.type,
              now: group.now,
              members: group.all.map((member) => ({ name: member, delay: delayOf(member) })),
            })),
          };
        },
      },
      {
        name: "select_proxy",
        title: "选择节点",
        description: "为 selector 分组选择成员（节点或子分组）。",
        inputSchema: { type: "object", properties: { group: { type: "string" }, name: { type: "string" } }, required: ["group", "name"] },
        async run(args) {
          requireRunning();
          await refreshRuntime();
          const group = groupFor(args.group);
          if (group.type !== "Selector") throw new Error("只能为 selector 分组选择成员");
          if (!group.all.includes(args.name)) throw new Error(`「${args.name}」不是该分组的成员`);
          await clashApi("PUT", `/proxies/${encodeURIComponent(args.group)}`, { name: args.name });
          group.now = args.name;
          render();
          return { group: args.group, now: args.name };
        },
      },
      {
        name: "test_latency",
        title: "测延迟",
        description: "逐个测试分组成员的延迟（不切换节点）；groups 省略时测试全部分组。",
        inputSchema: { type: "object", properties: { groups: { type: "array", items: { type: "string" } } } },
        async run(args) {
          requireRunning();
          await refreshRuntime();
          const names = Array.isArray(args.groups) && args.groups.length ? args.groups : groupEntries().map(([name]) => name);
          const members = [...new Set(names.flatMap((name) => groupFor(name).all))];
          await testGroups(names);
          return { delays: Object.fromEntries(members.map((member) => [member, delayOf(member)])) };
        },
      },
    ];
  }

  function renderMcpSettings() {
    const mcp = app.index.settings.mcp;
    const info = app.mcpInfo;
    if (!mcpLib) return "";
    return `
      <section class="card settings">
        <h2>MCP</h2>
        ${mcpSettingRow("enabled", "开启 MCP", "让 Claude 等 AI 助手通过 MCP 查看和编辑工坊配置文件。只监听本机 127.0.0.1，需要访问令牌。", mcp.enabled)}
        ${mcpSettingRow("allowRuntime", "允许 AI 控制内核", "额外开放连接/断开、切换配置文件、模式和节点、测延迟。默认关闭，避免 AI 的操作导致断网；关闭时 AI 修改正在使用的配置也不会自动应用到内核。", mcp.allowRuntime)}
        ${mcp.enabled ? `
          <div class="setting-row">
            <div><strong>状态</strong><span>${info?.running ? `监听中 · <span class="mono">${esc(info.url)}</span>` : esc(info?.error || "正在启动…")}</span></div>
          </div>
          <div class="setting-row column">
            <div><strong>接入</strong><span>推荐让 MCP 客户端启动 <code>sarrange.exe --mcp</code>：它连接正在运行的 Sarrange，自动读取访问令牌。也可以用 HTTP 直接连接。</span></div>
            ${mcpSnippet("claude", "Claude Code", mcpCommand("claude"))}
            ${mcpSnippet("json", "其他客户端", mcpCommand("json"))}
            ${mcpSnippet("http", "HTTP", `${info?.url || ""}（Authorization: Bearer 令牌）`)}
          </div>
          <div class="setting-row column">
            <div><strong>端口</strong><span>HTTP 端点使用的本机端口。修改后，用 HTTP 接入的客户端需要同步修改；<code>--mcp</code> 方式自动跟随。</span></div>
            <div class="inline">
              <input id="mcpPort" type="number" min="1024" max="65535" value="${esc(mcp.port)}" />
              <button class="btn" data-action="mcp-save-port">保存</button>
            </div>
          </div>` : ""}
      </section>
    `;
  }

  function mcpSettingRow(key, title, hint, checked) {
    return `
      <label class="setting-row">
        <div><strong>${esc(title)}</strong><span>${esc(hint)}</span></div>
        <input type="checkbox" class="switch" data-change="mcp-setting" data-key="${key}" ${checked ? "checked" : ""} />
      </label>
    `;
  }

  function mcpCommand(kind) {
    const exe = app.mcpInfo?.exe || "sarrange.exe";
    if (kind === "claude") return `claude mcp add sarrange -- "${exe}" --mcp`;
    if (kind === "json") return JSON.stringify({ mcpServers: { sarrange: { command: exe, args: ["--mcp"] } } }, null, 2);
    return `claude mcp add --transport http sarrange ${app.mcpInfo?.url || ""} --header "Authorization: Bearer ${app.mcpInfo?.token || ""}"`;
  }

  // The HTTP snippet hides the token on screen; its copy button includes it.
  function mcpSnippet(kind, label, shown) {
    return `
      <div class="mcp-snippet">
        <span class="muted small">${esc(label)}</span>
        <code>${esc(shown)}</code>
        <button class="btn small" data-action="mcp-copy" data-id="${kind}">复制</button>
      </div>
    `;
  }

  // ---- theme ---------------------------------------------------------------

  function darkQuery() {
    return window.matchMedia("(prefers-color-scheme: dark)");
  }

  function resolvedTheme() {
    const theme = app.index.settings.theme;
    if (theme === "dark" || theme === "light") return theme;
    return darkQuery().matches ? "dark" : "light";
  }

  function readThemeCache() {
    darkQuery().addEventListener("change", () => {
      if (app.index.settings.theme === "system") applyTheme("system");
    });
    try {
      return localStorage.getItem(THEME_CACHE_KEY) || "system";
    } catch (error) {
      return "system";
    }
  }

  // The page, the native title bar (which also sets the webview's
  // prefers-color-scheme, so the Sub-Store frontend can follow) and the
  // embedded workshop.
  function applyTheme(theme) {
    if (!THEMES[theme]) theme = "system";
    app.index.settings.theme = theme;
    try {
      localStorage.setItem(THEME_CACHE_KEY, theme);
    } catch (error) {
      // Only a cache.
    }
    tauri.window?.getCurrentWindow?.().setTheme(theme === "system" ? null : theme).catch(() => {});
    document.documentElement.dataset.theme = resolvedTheme();
    els.workshopFrame.contentWindow?.__SINGBOX_WORKSHOP__?.themeChanged?.();
  }

  function renderSettings() {
    const status = app.status || {};
    const settings = app.index.settings;
    return `
      ${pageHead("设置", "")}
      <section class="card settings">
        <h2>应用</h2>
        <div class="setting-row">
          <div><strong>外观</strong><span>深色模式同时作用于窗口标题栏、内嵌的配置工坊和 Sub-Store；跟随系统时随 Windows 的应用主题切换。</span></div>
          <div class="segmented small">
            ${Object.entries(THEMES).map(([value, label]) => `<button class="${settings.theme === value ? "active" : ""}" data-action="set-theme" data-id="${value}">${esc(label)}</button>`).join("")}
          </div>
        </div>
        ${settingRow("autoConnect", "启动时自动连接", "打开客户端后用当前配置文件启动内核。", settings.autoConnect)}
        ${settingRow("autoReload", "配置变更时自动重载", "远程更新或快捷开关变化时，自动 sing-box check 并重启内核；工坊中的修改在离开工坊页时一并应用。校验失败不会影响正在运行的内核。", settings.autoReload)}
        <div class="setting-row"><div><strong>关闭窗口</strong><span>关闭主窗口只隐藏到托盘，内核继续运行；从托盘菜单退出。</span></div></div>
      </section>
      <section class="card settings">
        <h2>内核</h2>
        <div class="setting-row">
          <div>
            <strong>当前内核 ${status.version ? `<span class="tag ${channelOf(status.version) === "stable" ? "" : "pre"}">${esc(channelOf(status.version) === "stable" ? "稳定版" : channelOf(status.version))}</span>` : ""}</strong>
            <span>${esc(status.version ? `sing-box ${status.version}` : "未找到内核")}${status.corePath ? ` · <span class="mono">${esc(status.corePath)}</span>` : ""}</span>
          </div>
        </div>
        ${channelOf(status.version) !== "stable" && status.version ? `<p class="note">测试版内核（alpha / beta / rc）：配置结构可能随版本变化；计划在下一个小版本移除的弃用字段会直接导致启动失败，可在报错中一键开启兼容。工坊配置开启「目标版本跟随内核」后会按该内核生成。</p>` : ""}
        ${renderCoreVersions(status)}
        ${settingRow("followCoreTarget", "工坊目标版本跟随内核", "工坊配置按当前内核版本生成：1.15 alpha 使用 1.15.x 结构（不输出已弃用的 TUN stack），1.14 稳定版使用 1.14 结构。", settings.followCoreTarget)}
        <div class="setting-row column">
          <div><strong>弃用字段兼容</strong><span>为这些字段设置 <code>ENABLE_DEPRECATED_*=true</code> 后启动内核，让较新的内核继续运行使用了即将移除字段的配置。</span></div>
          <div class="chips">
            ${settings.deprecatedEnv.length
              ? settings.deprecatedEnv.map((name) => `<span class="chip">${esc(name)}<button data-action="remove-deprecated" data-id="${esc(name)}" title="移除">×</button></span>`).join("")
              : `<span class="muted small">未开启。内核因弃用字段拒绝启动时，可在报错中一键添加。</span>`}
          </div>
        </div>
        <div class="setting-row column">
          <div><strong>自定义内核路径</strong><span>优先于上方版本列表。留空时自动查找：程序目录 core\\sing-box.exe、程序目录、数据目录、PATH。</span></div>
          <div class="inline">
            <input id="corePath" value="${esc(status.coreOverride || "")}" placeholder="${esc(status.corePath || "sing-box.exe 的完整路径")}" />
            <button class="btn" data-action="save-core-path">保存</button>
          </div>
        </div>
        <div class="setting-row">
          <div><strong>管理员权限</strong><span>${status.elevated ? "客户端已以管理员身份运行，可以使用 TUN。" : "TUN 入站需要管理员权限。"}</span></div>
          ${status.elevated ? "" : `<button class="btn" data-action="elevate">以管理员身份重启</button>`}
        </div>
        <div class="setting-row">
          <div><strong>数据目录</strong><span class="mono">${esc(status.dataDir || "")}</span></div>
          <button class="btn" data-action="open-data-dir">打开</button>
        </div>
        <div class="setting-row">
          <div><strong>清除缓存</strong><span>删除内核工作目录（cache.db：已选出站、DNS / Fake-IP 缓存、下载的规则集）。需先断开。</span></div>
          <button class="btn danger" data-action="clear-cache" ${status.running ? "disabled" : ""}>清除</button>
        </div>
      </section>
      ${renderMcpSettings()}
      <section class="card settings">
        <h2>关于</h2>
        <div class="setting-row"><div><strong>Sarrange ${esc(CLIENT_VERSION)}</strong><span>使用官方 sing-box 内核，内置配置工坊。Sarrange 不是 SagerNet 官方项目，与 SagerNet 无关。</span></div></div>
      </section>
    `;
  }

  function renderCoreVersions(status) {
    const installed = new Map(app.cores.map((core) => [core.version, core]));
    const current = status.corePath || "";
    const releases = app.releases;
    const releaseRow = (release, label) => {
      if (!release) return "";
      // The bundled core counts as installed when it is that release.
      const builtin = status.defaultCoreVersion === release.version;
      const core = installed.get(release.version) || (builtin ? { path: "" } : null);
      const inUse = core && (builtin ? !status.coreOverride : core.path === current);
      return `
        <div class="core-row">
          <div><strong>${esc(label)}</strong><span class="mono">${esc(release.version)}</span><span class="muted small">${esc(release.date)}</span></div>
          ${inUse ? `<span class="tag on">使用中</span>`
            : core ? `<button class="btn small" data-action="use-core" data-path="${esc(core.path)}">使用</button>`
            : `<button class="btn small primary" data-action="install-core" data-id="${esc(release.version)}" ${app.download ? "disabled" : ""}>下载并使用</button>`}
        </div>`;
    };
    return `
      <div class="setting-row column">
        <div>
          <strong>版本管理</strong>
          <span>从 SagerNet/sing-box 的 GitHub Releases 下载官方 Windows 构建（${esc(status.arch || "amd64")}），可在稳定版和测试版之间切换；连接中切换会自动重启内核。</span>
        </div>
        <div class="core-list">
          ${releases?.error ? `<p class="error-text">获取版本失败：${esc(releases.error)}</p>` : ""}
          ${releases?.loading ? `<p class="muted small">正在获取版本…</p>` : ""}
          ${releaseRow(releases?.stable, "最新稳定版")}
          ${releaseRow(releases?.prerelease, `最新测试版（${channelOf(releases?.prerelease?.version || "")}）`)}
          ${app.download ? `<p class="muted small" id="downloadProgress">${esc(downloadLabel(app.download))}</p>` : ""}
          <div class="core-row">
            <div><strong>内置 / 自动查找</strong>${status.defaultCoreVersion ? `<span class="mono">${esc(status.defaultCoreVersion)}</span>` : ""}<span class="muted small">程序目录 core\\sing-box.exe、数据目录或 PATH 中的内核</span></div>
            ${status.coreOverride ? `<button class="btn small" data-action="use-core" data-path="">使用</button>` : `<span class="tag on">使用中</span>`}
          </div>
          ${app.cores.filter((core) => ![releases?.stable?.version, releases?.prerelease?.version].includes(core.version)).map((core) => `
            <div class="core-row">
              <div><strong>已安装</strong><span class="mono">${esc(core.version)}</span>${channelOf(core.version) !== "stable" ? `<span class="tag pre">${esc(channelOf(core.version))}</span>` : ""}</div>
              <div class="actions">
                ${core.path === current ? `<span class="tag on">使用中</span>` : `<button class="btn small" data-action="use-core" data-path="${esc(core.path)}">使用</button>`}
                <button class="btn small danger" data-action="remove-core" data-id="${esc(core.version)}">删除</button>
              </div>
            </div>`).join("")}
          <div class="actions"><button class="btn small" data-action="check-releases" ${releases?.loading ? "disabled" : ""}>检查更新</button></div>
        </div>
      </div>
    `;
  }

  function channelOf(version) {
    const match = /-(alpha|beta|rc)\b/i.exec(String(version || ""));
    return match ? match[1].toLowerCase() : "stable";
  }

  function downloadLabel(download) {
    if (!download) return "";
    const total = download.total ? ` / ${formatBytes(download.total)}` : "";
    return `正在下载 sing-box ${download.version}：${formatBytes(download.received)}${total}`;
  }

  async function loadCores() {
    app.cores = await invoke("core_list").catch(() => []);
    if (!app.releases) loadReleases();
    else render();
  }

  async function loadReleases() {
    app.releases = { ...(app.releases || {}), loading: true, error: "" };
    render();
    try {
      const result = await invoke("http_fetch", {
        request: { url: "https://api.github.com/repos/SagerNet/sing-box/releases?per_page=30", headers: [["Accept", "application/vnd.github+json"]] },
      });
      if (result.status !== 200) throw new Error(`HTTP ${result.status} ${result.statusText}`.trim());
      const arch = app.status?.arch || "amd64";
      const releases = JSON.parse(result.body)
        .filter((release) => !release.draft)
        .map((release) => ({
          version: String(release.tag_name).replace(/^v/, ""),
          prerelease: Boolean(release.prerelease),
          date: String(release.published_at || "").slice(0, 10),
          hasAsset: (release.assets || []).some((asset) => asset.name === `sing-box-${String(release.tag_name).replace(/^v/, "")}-windows-${arch}.zip`),
        }))
        .filter((release) => release.hasAsset);
      app.releases = {
        stable: releases.find((release) => !release.prerelease) || null,
        prerelease: releases.find((release) => release.prerelease) || null,
      };
    } catch (error) {
      app.releases = { error: String(error?.message || error) };
    }
    render();
  }

  async function installCore(version) {
    app.download = { version, received: 0, total: 0 };
    render();
    try {
      const core = await invoke("core_install", { version });
      app.download = null;
      app.cores = await invoke("core_list").catch(() => app.cores);
      await useCore(core.path);
      toast(`已安装并切换到 sing-box ${version}`);
    } catch (error) {
      app.download = null;
      toast(String(error));
    }
    render();
  }

  // Switch the core binary. The workshop regenerates for the new version
  // first (when following), then a running core restarts once.
  async function useCore(path) {
    try {
      app.status = await invoke("kernel_set_core_path", { path: path || null });
    } catch (error) {
      toast(String(error));
      return;
    }
    if (selectedProfile()?.kind === "workshop") await prepareWorkshopProfile(app.index.selected);
    else await syncWorkshopCore();
    if (app.status.running) await applyActive(true, true);
    else await refreshActiveInfo();
    render();
  }

  async function removeCore(version) {
    try {
      await invoke("core_remove", { version });
      app.cores = await invoke("core_list").catch(() => []);
      app.status = await invoke("kernel_status");
      await syncWorkshopCore();
    } catch (error) {
      toast(String(error));
    }
    render();
  }

  async function allowDeprecated(names) {
    const set = new Set(app.index.settings.deprecatedEnv);
    names.filter((name) => /^[A-Z0-9_]+$/.test(name)).forEach((name) => set.add(name));
    app.index.settings.deprecatedEnv = [...set];
    saveIndex();
    await invoke("kernel_set_deprecated_env", { names: app.index.settings.deprecatedEnv });
    app.error = "";
    await applyActive(true, true);
  }

  function settingRow(key, title, hint, checked) {
    return `
      <label class="setting-row">
        <div><strong>${esc(title)}</strong><span>${esc(hint)}</span></div>
        <input type="checkbox" class="switch" data-change="setting" data-key="${key}" ${checked ? "checked" : ""} />
      </label>
    `;
  }

  // ---- helpers -------------------------------------------------------------

  function icon(name) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  }

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    const units = ["KB", "MB", "GB", "TB"];
    let scaled = value / 1024;
    let unit = 0;
    while (scaled >= 1024 && unit < units.length - 1) {
      scaled /= 1024;
      unit += 1;
    }
    return `${scaled.toFixed(scaled < 10 ? 2 : 1)} ${units[unit]}`;
  }

  function formatRate(bytes) {
    return `${formatBytes(bytes)}/s`;
  }

  function formatDuration(ms) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} 小时 ${minutes % 60} 分`;
    return `${Math.floor(hours / 24)} 天 ${hours % 24} 小时`;
  }

  function timeAgo(timestamp) {
    const diff = Date.now() - timestamp;
    if (diff < 60 * 1000) return "刚刚";
    return `${formatDuration(diff)}前`;
  }

  function formatInterval(minutes) {
    const value = Number(minutes) || 1440;
    if (value % 1440 === 0) return `${value / 1440} 天`;
    if (value % 60 === 0) return `${value / 60} 小时`;
    return `${value} 分钟`;
  }

  function hostOf(url) {
    try {
      return new URL(url).host;
    } catch (error) {
      return url || "";
    }
  }

  function toast(message) {
    document.querySelector(".toast")?.remove();
    const element = document.createElement("div");
    element.className = "toast";
    element.textContent = message;
    document.body.append(element);
    setTimeout(() => element.remove(), 3000);
  }
})();
