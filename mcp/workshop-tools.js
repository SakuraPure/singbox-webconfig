// MCP tools for sing-box 配置工坊, shared by the Node stdio server
// (mcp/server.mjs), the Sarrange client (desktop/ui/client.js) and the
// WebUI's MCP page. Plain script: CommonJS in Node, a global
// (SingboxWorkshopMcp) in browsers. Tools run against the workshop editing
// API that app.js exposes (headlessEditingApi), so edits follow the UI's rules.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SingboxWorkshopMcp = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
  const HIDDEN = "<hidden>";
  const NODE_SECRETS = ["password", "uuid", "username", "obfsPassword", "psk", "hysteriaAuth", "privateKey", "privateKeyPassphrase"];
  const CONFIG_SECRETS = new Set(["password", "uuid", "username", "user", "psk", "private_key", "private_key_passphrase", "client_key", "pre_shared_key", "secret", "auth", "auth_str", "token"]);
  const SECRET_SETTINGS = new Set(["settings.clashSecret"]);
  const URL_SETTINGS = new Set(["subscriptionProxy", "subStoreBackend"]);
  const KINDS = ["nodes", "groups", "rules", "ruleSets", "nodeFolders", "subscriptions"];
  const EDITABLE_KINDS = ["nodes", "groups", "rules", "ruleSets", "nodeFolders"];
  const SETTING_PANELS = ["overview", "subscriptions", "nodes", "groups", "rules", "dns", "settings"];
  const OPTION_LIMIT = 40;

  const BASE_INSTRUCTIONS = [
    "sing-box 配置工坊：生成 sing-box 1.14+ 的 config.json，规则与 WebUI 完全一致。",
    "建议流程：get_overview 了解现状 → list_settings / describe_item 查看可改字段与可选值 → set_settings / save_item / import_nodes 修改 → generate_config 查看警告。",
    `节点密码、UUID、订阅地址等凭据在结果中显示为 ${HIDDEN}；写回 ${HIDDEN} 表示保持原值。`,
  ];

  class RpcError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
  const getPath = (target, keyPath) => keyPath.split(".").reduce((cursor, key) => cursor?.[key], target);
  const truncate = (value, length) => (String(value || "").length > length ? `${String(value).slice(0, length)}…` : value);

  function requireKind(kind, kinds = KINDS) {
    if (!kinds.includes(kind)) throw new Error(`kind 需要是 ${kinds.join(" / ")}`);
  }

  // --- Redaction --------------------------------------------------------------

  function redactUrl(value) {
    if (!value) return value;
    try {
      const url = new URL(value);
      return `${url.protocol}//${url.host}/${HIDDEN}`;
    } catch {
      return HIDDEN;
    }
  }

  function displaySetting(fieldPath, value) {
    if (SECRET_SETTINGS.has(fieldPath)) return value ? HIDDEN : value;
    if (URL_SETTINGS.has(fieldPath)) return redactUrl(value);
    return value;
  }

  function redactNode(node) {
    const copy = { ...node };
    for (const key of NODE_SECRETS) if (copy[key]) copy[key] = HIDDEN;
    if (typeof copy.extraJson === "string" && copy.extraJson.trim()) {
      try {
        const parsed = JSON.parse(copy.extraJson);
        if (isPlainObject(parsed)) copy.extraJson = JSON.stringify(redactConfig(parsed), null, 2);
      } catch {
        // Leave malformed JSON intact so validation warnings still surface.
      }
    }
    return copy;
  }

  function redactItem(kind, item) {
    if (kind === "nodes") return redactNode(item);
    if (kind === "subscriptions") return { ...item, url: redactUrl(item.url) };
    return item;
  }

  function redactConfig(value) {
    if (Array.isArray(value)) return value.map(redactConfig);
    if (!isPlainObject(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [
      key,
      CONFIG_SECRETS.has(key) && typeof entry === "string" && entry ? HIDDEN : redactConfig(entry),
    ]));
  }

  function pickSections(config, sections) {
    const redacted = redactConfig(config);
    if (sections.includes("all")) return redacted;
    return Object.fromEntries(sections.filter((key) => key in redacted).map((key) => [key, redacted[key]]));
  }

  // --- Fields -----------------------------------------------------------------

  function presentField(field, value) {
    const options = field.options?.map((option) => (option.value === option.label ? option.value : option));
    return {
      path: field.path,
      ...(field.panel ? { panel: field.panel } : {}),
      kind: field.kind,
      ...(field.label ? { label: field.label } : {}),
      ...(field.help ? { help: field.help } : {}),
      ...(field.hidden ? { hidden: true } : {}),
      value,
      ...(options ? { options: options.slice(0, OPTION_LIMIT) } : {}),
      ...(options && options.length > OPTION_LIMIT ? { optionCount: options.length } : {}),
    };
  }

  function coerce(field, value) {
    switch (field.kind) {
      case "boolean":
        if (typeof value === "boolean") return value;
        if (value === "true" || value === "false") return value === "true";
        throw new Error("需要 true 或 false");
      case "number": {
        const number = typeof value === "string" && value.trim() ? Number(value) : value;
        if (typeof number !== "number" || !Number.isFinite(number)) throw new Error("需要数字");
        return number;
      }
      case "select": {
        const text = value === null || value === undefined ? "" : String(value);
        const option = field.options.find((item) => item.value === text) || field.options.find((item) => item.label === text);
        if (!option) {
          const shown = field.options.slice(0, OPTION_LIMIT).map((item) => item.value || '""').join(" / ");
          throw new Error(`不是可选值，可选：${shown}${field.options.length > OPTION_LIMIT ? " …" : ""}`);
        }
        return option.value;
      }
      case "ruleSets": {
        const tags = Array.isArray(value) ? value : String(value ?? "").split(/[,\n]/);
        return tags.map((tag) => String(tag).trim()).filter(Boolean).join(", ");
      }
      case "list": {
        if (!Array.isArray(value)) throw new Error("需要字符串数组");
        const allowed = new Set(field.options.map((item) => item.value));
        const unknown = value.filter((item) => !allowed.has(String(item)));
        if (unknown.length) throw new Error(`不是可选成员：${unknown.join(", ")}`);
        return value.map(String);
      }
      case "json":
        return value;
      default:
        if (value === null || value === undefined) return "";
        if (Array.isArray(value) && value.every((item) => typeof item !== "object")) return value.join(", ");
        if (typeof value === "object") return JSON.stringify(value, null, 2);
        return String(value);
    }
  }

  function kindOfValue(value) {
    if (typeof value === "boolean") return "boolean";
    if (typeof value === "number") return "number";
    if (typeof value === "string") return "text";
    return "json";
  }

  // Fields the panels render, plus the remaining state.settings keys (shown
  // only under conditions, or derived) as hidden fields.
  function settingsSchema(api) {
    const state = api.getState();
    const shown = api.describeSettings();
    const shownPaths = new Set(shown.map((field) => field.path));
    const defaults = api.defaultSettings();
    const hidden = Object.keys({ ...defaults, ...state.settings })
      .filter((key) => !shownPaths.has(`settings.${key}`))
      .map((key) => ({ path: `settings.${key}`, kind: kindOfValue(defaults[key] ?? state.settings[key]), label: "", hidden: true }));
    return { state, fields: [...shown, ...hidden] };
  }

  function currentWarnings(api) {
    return api.validateConfig(api.buildConfig());
  }

  function warningDiff(before, after) {
    const previous = new Set(before);
    const next = new Set(after);
    return {
      total: after.length,
      ...(after.some((warning) => !previous.has(warning)) ? { added: after.filter((warning) => !previous.has(warning)) } : {}),
      ...(before.some((warning) => !next.has(warning)) ? { resolved: before.filter((warning) => !next.has(warning)) } : {}),
    };
  }

  function itemSummary(kind, item, state, index) {
    if (kind === "nodes") {
      const folder = state.nodeFolders.find((entry) => entry.id === item.folderId);
      return {
        id: item.id,
        tag: item.tag,
        type: item.type,
        server: item.server,
        serverPort: item.serverPort,
        ...(folder ? { folder: folder.name } : {}),
        ...(item.detour ? { detour: item.detour } : {}),
        tls: item.tlsEnabled,
        ...(item.realityEnabled ? { reality: true } : {}),
        transport: item.transportType,
        source: item.source,
      };
    }
    if (kind === "groups") {
      return { id: item.id, tag: item.tag, type: item.type, enabled: item.enabled, includeAllNodes: item.includeAllNodes, members: item.members, default: item.default || "" };
    }
    if (kind === "rules") {
      return {
        index,
        id: item.id,
        name: item.name,
        enabled: item.enabled,
        conditionType: item.conditionType,
        conditionValue: truncate(item.conditionValue, 200),
        action: item.action,
        ...(item.action === "route" ? { outbound: item.outbound } : {}),
      };
    }
    if (kind === "ruleSets") {
      const source = item.type === "local" ? { path: item.path } : item.type === "inline" ? { inlineRules: truncate(item.inlineRules, 200) } : { url: item.url, downloadDetour: item.downloadDetour };
      return { id: item.id, tag: item.tag, type: item.type, format: item.format, enabled: item.enabled, ...source };
    }
    if (kind === "nodeFolders") {
      return { id: item.id, name: item.name, nodes: state.nodes.filter((node) => node.folderId === item.id).length };
    }
    return { id: item.id, name: item.name, url: redactUrl(item.url), ...(item.source ? { source: item.source } : {}), ...(item.folderId ? { folderId: item.folderId } : {}) };
  }

  function summarizeConfig(config) {
    const outbounds = {};
    for (const outbound of config.outbounds || []) outbounds[outbound.type] = (outbounds[outbound.type] || 0) + 1;
    return {
      inbounds: (config.inbounds || []).map((inbound) => `${inbound.type}:${inbound.tag}`),
      outbounds,
      routeRules: config.route?.rules?.length || 0,
      ruleSets: config.route?.rule_set?.length || 0,
      routeFinal: config.route?.final,
      dnsServers: (config.dns?.servers || []).map((server) => `${server.type}:${server.tag}`),
      dnsRules: config.dns?.rules?.length || 0,
      dnsFinal: config.dns?.final,
      sections: Object.keys(config),
    };
  }

  // --- Tools ------------------------------------------------------------------

  const kindProperty = (kinds) => ({ type: "string", enum: kinds, description: "nodes 节点 / groups 分流组 / rules 路由规则 / ruleSets 规则集 / nodeFolders 节点文件夹 / subscriptions 订阅" });

  // options.files: { writeText(path, text), readText(path) } for tools that
  // read or write local files (Node only; omitted tools/fields otherwise).
  // options.stateFile: shown by get_overview.
  function createWorkshopTools(options = {}) {
    const files = options.files || null;
    const tools = [
      {
        name: "get_overview",
        title: "工坊概况",
        description: "当前配置概况：名称与目标版本、节点/分组/规则数量、关键开关（mixed、TUN、DNS、Fake-IP、默认出站）以及校验警告。开始工作时先调用。",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        run(api) {
          const state = api.getState();
          const keys = ["finalOutbound", "enableMixed", "mixedListen", "mixedPort", "enableTun", "tunStack", "enableDns", "dnsFinal", "fakeIp", "dnsStrategy", "enableClashApi", "logLevel"];
          return {
            ...(options.stateFile ? { stateFile: options.stateFile } : {}),
            meta: state.meta,
            counts: {
              nodes: state.nodes.length,
              nodeFolders: state.nodeFolders.length,
              subscriptions: state.subscriptions.length,
              groups: state.groups.length,
              rules: state.rules.length,
              ruleSets: state.ruleSets.length,
              savedDnsPresets: state.savedDnsPresets.length,
            },
            settings: Object.fromEntries(keys.map((key) => [key, state.settings[key]])),
            warnings: currentWarnings(api),
          };
        },
      },
      {
        name: "list_settings",
        title: "列出设置项",
        description: "列出可修改的设置项（与 WebUI 各页面的表单一致）：路径、类型、中文标签、说明、当前值和可选值。可按页面或关键词过滤；include_hidden 额外列出当前未显示（取决于其他开关或目标版本）的 settings 字段。",
        inputSchema: {
          type: "object",
          properties: {
            panel: { type: "string", enum: SETTING_PANELS, description: "只看某个页面：overview 概览 / subscriptions 订阅 / nodes / groups / rules / dns / settings 入站与高级" },
            query: { type: "string", description: "关键词，匹配路径、标签和说明；多个词用空格分隔，需全部命中" },
            include_hidden: { type: "boolean", description: "包含当前界面未显示的 settings 字段" },
          },
        },
        annotations: { readOnlyHint: true },
        run(api, args) {
          const { state, fields } = settingsSchema(api);
          const terms = String(args.query || "").toLowerCase().split(/\s+/).filter(Boolean);
          const matches = fields.filter((field) => {
            if (field.hidden && !args.include_hidden) return false;
            if (args.panel && field.panel !== args.panel) return false;
            const haystack = `${field.path} ${field.label} ${field.help || ""}`.toLowerCase();
            return terms.every((term) => haystack.includes(term));
          });
          return {
            total: matches.length,
            fields: matches.map((field) => presentField(field, displaySetting(field.path, getPath(state, field.path)))),
          };
        },
      },
      {
        name: "set_settings",
        title: "修改设置",
        description: "按路径批量修改设置，例如 {\"settings.dnsStrategy\": \"prefer_ipv4\", \"settings.mixedPort\": 7890, \"meta.version\": \"1.15.x\"}；路径可省略 settings. 前缀。值按字段类型校验，下拉项必须是可选值之一（也可传可选值的中文标签）。返回已应用、被规范化改写、被拒绝的项，以及新增/消除的校验警告。",
        inputSchema: {
          type: "object",
          properties: {
            values: { type: "object", description: "{路径: 值}，路径来自 list_settings", additionalProperties: true },
          },
          required: ["values"],
        },
        run(api, args) {
          const { values } = args;
          if (!isPlainObject(values) || !Object.keys(values).length) throw new Error("values 需要是非空的 {路径: 值} 对象");
          const before = currentWarnings(api);
          const applied = {};
          const rejected = {};
          let pending = Object.entries(values);
          // A choice can depend on another value in the same call (a DNS server
          // that another switch enables), so failed values get one retry.
          for (let pass = 0; pass < 2 && pending.length; pass += 1) {
            const byPath = new Map(settingsSchema(api).fields.map((field) => [field.path, field]));
            const batch = {};
            const retry = [];
            for (const [rawPath, value] of pending) {
              const fieldPath = byPath.has(rawPath) ? rawPath : byPath.has(`settings.${rawPath}`) ? `settings.${rawPath}` : null;
              if (!fieldPath) {
                rejected[rawPath] = "未知设置，先用 list_settings 查看可用路径";
                continue;
              }
              if (value === HIDDEN) continue;
              try {
                batch[fieldPath] = coerce(byPath.get(fieldPath), value);
                delete rejected[rawPath];
              } catch (error) {
                rejected[rawPath] = error.message;
                if (pass === 0) retry.push([rawPath, value]);
              }
            }
            if (!Object.keys(batch).length) break;
            api.applyValues(batch);
            Object.assign(applied, batch);
            pending = retry;
          }

          const state = api.getState();
          const adjusted = {};
          for (const [fieldPath, value] of Object.entries(applied)) {
            const actual = getPath(state, fieldPath);
            if (JSON.stringify(actual) !== JSON.stringify(value)) adjusted[fieldPath] = displaySetting(fieldPath, actual);
          }
          return {
            applied: Object.fromEntries(Object.entries(applied).map(([fieldPath, value]) => [fieldPath, displaySetting(fieldPath, value)])),
            ...(Object.keys(adjusted).length ? { adjusted } : {}),
            ...(Object.keys(rejected).length ? { rejected } : {}),
            warnings: warningDiff(before, currentWarnings(api)),
          };
        },
      },
      {
        name: "list_items",
        title: "列出项目",
        description: "列出节点、分流组、路由规则（按优先级顺序，带 index）、规则集、节点文件夹或订阅的摘要。节点凭据不显示。",
        inputSchema: {
          type: "object",
          properties: {
            kind: kindProperty(KINDS),
            query: { type: "string", description: "按 tag、名称、服务器、类型或条件值过滤" },
            offset: { type: "integer", minimum: 0 },
            limit: { type: "integer", minimum: 1, description: "默认 100" },
          },
          required: ["kind"],
        },
        annotations: { readOnlyHint: true },
        run(api, args) {
          requireKind(args.kind);
          const state = api.getState();
          const query = String(args.query || "").trim().toLowerCase();
          const items = state[args.kind]
            .map((item, index) => ({ item, index }))
            .filter(({ item }) => !query || [item.tag, item.name, item.server, item.type, item.conditionValue].some((value) => String(value || "").toLowerCase().includes(query)));
          const offset = args.offset || 0;
          const limit = args.limit || 100;
          return {
            kind: args.kind,
            total: state[args.kind].length,
            matched: items.length,
            items: items.slice(offset, offset + limit).map(({ item, index }) => itemSummary(args.kind, item, state, index)),
          };
        },
      },
      {
        name: "describe_item",
        title: "查看项目字段",
        description: "查看一个节点/分流组/规则/规则集/文件夹的全部可编辑字段（与 WebUI 编辑弹窗一致）：类型、标签、当前值和可选值。不传 id 时返回新建项目的默认值；节点字段随协议变化，可用 type 预览另一种协议（如 shadowsocks、vless、hysteria2）的字段。",
        inputSchema: {
          type: "object",
          properties: {
            kind: kindProperty(EDITABLE_KINDS),
            id: { type: "string", description: "已有项目的 id；省略表示新建" },
            type: { type: "string", description: "按这个 type 显示字段（节点协议、分组类型或规则集类型）" },
          },
          required: ["kind"],
        },
        annotations: { readOnlyHint: true },
        run(api, args) {
          requireKind(args.kind, EDITABLE_KINDS);
          const { item, fields } = api.describeItem(args.kind, args.id || "", args.type ? { type: args.type } : {});
          const shown = redactItem(args.kind, item);
          return {
            kind: args.kind,
            ...(args.id ? { id: args.id } : { new: true }),
            fields: fields.map((field) => presentField(field, shown[field.path])),
          };
        },
      },
      {
        name: "save_item",
        title: "新建或修改项目",
        description: "新建（不传 id）或修改（传 id）节点、分流组、规则、规则集或节点文件夹，values 的键来自 describe_item。只需传要改的字段。与 WebUI 保存时一致：tag 自动去重，节点或规则集改名会同步更新引用。任一字段校验失败则整体不保存。新规则追加在末尾，可再用 move_item 调整优先级。",
        inputSchema: {
          type: "object",
          properties: {
            kind: kindProperty(EDITABLE_KINDS),
            id: { type: "string", description: "要修改的项目 id；省略表示新建" },
            values: { type: "object", description: "{字段: 值}", additionalProperties: true },
          },
          required: ["kind", "values"],
        },
        run(api, args) {
          requireKind(args.kind, EDITABLE_KINDS);
          if (!isPlainObject(args.values)) throw new Error("values 需要是 {字段: 值} 对象");
          const before = currentWarnings(api);
          const type = typeof args.values.type === "string" ? { type: args.values.type } : {};
          const byPath = new Map(api.describeItem(args.kind, args.id || "", type).fields.map((field) => [field.path, field]));
          const accepted = {};
          const rejected = {};
          for (const [key, value] of Object.entries(args.values)) {
            const field = byPath.get(key);
            if (!field) {
              rejected[key] = "不是可编辑字段，先用 describe_item 查看";
            } else if (value !== HIDDEN) {
              try {
                accepted[key] = coerce(field, value);
              } catch (error) {
                rejected[key] = error.message;
              }
            }
          }
          if (Object.keys(rejected).length) return { saved: false, rejected };
          const saved = api.saveItem(args.kind, args.id || "", accepted);
          return { saved: redactItem(args.kind, saved), warnings: warningDiff(before, currentWarnings(api)) };
        },
      },
      {
        name: "delete_items",
        title: "删除项目",
        description: "按 id 删除项目。删除节点会同步移除分流组成员、默认成员和链式上游中的引用；删除文件夹会把其中节点移回未分类；删除订阅不会删除已导入的节点。",
        inputSchema: {
          type: "object",
          properties: {
            kind: kindProperty(KINDS),
            ids: { type: "array", items: { type: "string" }, minItems: 1 },
          },
          required: ["kind", "ids"],
        },
        annotations: { destructiveHint: true },
        run(api, args) {
          requireKind(args.kind);
          if (!Array.isArray(args.ids) || !args.ids.length) throw new Error("ids 需要是非空数组");
          const before = currentWarnings(api);
          const result = api.deleteItems(args.kind, args.ids.map(String));
          const notFound = args.ids.filter((id) => !result.removed.includes(String(id)));
          return {
            removed: result.removed,
            ...(notFound.length ? { notFound } : {}),
            ...(result.droppedReferences ? { droppedReferences: result.droppedReferences } : {}),
            warnings: warningDiff(before, currentWarnings(api)),
          };
        },
      },
      {
        name: "move_item",
        title: "调整顺序",
        description: "把项目移动到指定位置（从 0 开始）。路由规则按顺序匹配，靠前的优先。",
        inputSchema: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["nodes", "groups", "rules", "ruleSets"] },
            id: { type: "string" },
            index: { type: "integer", minimum: 0 },
          },
          required: ["kind", "id", "index"],
        },
        run(api, args) {
          if (!Number.isInteger(args.index) || args.index < 0) throw new Error("index 需要是非负整数");
          api.moveItem(args.kind, String(args.id), args.index);
          const items = api.getState()[args.kind];
          return { id: args.id, index: items.findIndex((item) => item.id === args.id), total: items.length };
        },
      },
      {
        name: "import_nodes",
        title: "导入节点",
        description: "导入节点文本：分享链接（ss/vmess/vless/trojan/hysteria2/tuic/anytls/socks/http，每行一个）、base64 订阅内容、mihomo/Clash YAML 的 proxies，或 sing-box JSON outbounds。",
        inputSchema: {
          type: "object",
          properties: {
            text: { type: "string" },
            source: { type: "string", description: "来源说明，默认 mcp" },
          },
          required: ["text"],
        },
        run(api, args) {
          if (typeof args.text !== "string" || !args.text.trim()) throw new Error("text 不能为空");
          const before = currentWarnings(api);
          const result = api.importText(args.text, args.source || "mcp");
          api.render();
          return { added: result.added, diff: result.diff, warnings: warningDiff(before, currentWarnings(api)) };
        },
      },
      {
        name: "fetch_subscriptions",
        title: "拉取订阅",
        description: "拉取订阅并把节点合并进该订阅的文件夹（新增/更新/删除与 WebUI 相同）。传 url 时新增或拉取该订阅；传 id 拉取已有订阅；都不传则更新全部订阅。",
        inputSchema: {
          type: "object",
          properties: {
            url: { type: "string" },
            name: { type: "string", description: "新增订阅时的名称" },
            id: { type: "string" },
          },
        },
        async run(api, args) {
          if (!args.url && !args.id && !api.getState().subscriptions.length) throw new Error("还没有订阅，请传入 url");
          const results = await api.refreshSubscriptions({ url: args.url || "", name: args.name || "", id: args.id || "" });
          return { results };
        },
      },
      {
        name: "list_dns_presets",
        title: "列出 DNS 预设",
        description: "列出内置与自己保存的 DNS 预设（id、名称、说明、要点）。",
        inputSchema: { type: "object", properties: { keyword: { type: "string" } } },
        annotations: { readOnlyHint: true },
        run(api, args) {
          return {
            presets: api.filteredDnsPresets(args.keyword || "", "all").map((preset) => ({
              id: preset.id,
              name: preset.name,
              source: preset.source,
              ...(preset.description ? { description: preset.description } : {}),
              ...(preset.points?.length ? { points: preset.points } : {}),
            })),
          };
        },
      },
      {
        name: "apply_dns_preset",
        title: "应用 DNS 预设",
        description: "应用 DNS 预设：更新 DNS、TUN 联动设置和所需规则集；节点与普通路由规则保留。",
        inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
        run(api, args) {
          if (!api.dnsPresetCatalog().some((preset) => preset.id === args.id)) throw new Error(`没有 id 为 ${args.id} 的 DNS 预设，先用 list_dns_presets 查看`);
          const before = currentWarnings(api);
          api.applyDnsPreset(args.id);
          return { applied: args.id, warnings: warningDiff(before, currentWarnings(api)) };
        },
      },
      {
        name: "save_dns_preset",
        title: "保存 DNS 预设",
        description: "把当前 DNS/TUN 联动设置和引用的规则集保存为自己的 DNS 预设（不含节点、订阅和凭据）。",
        inputSchema: {
          type: "object",
          properties: { name: { type: "string" }, description: { type: "string" } },
          required: ["name"],
        },
        run(api, args) {
          const preset = api.saveCurrentDnsPreset(String(args.name || ""), String(args.description || ""));
          api.render();
          return { id: preset.id, name: preset.name };
        },
      },
      {
        name: "search_ruleset_hub",
        title: "搜索规则集中心",
        description: "在规则集中心（geosite/geoip 索引）里搜索规则集，added 表示已添加。refresh 为 true 时先从网络更新索引。",
        inputSchema: {
          type: "object",
          properties: {
            keyword: { type: "string", description: "例如 google、cn、netflix" },
            limit: { type: "integer", minimum: 1, description: "默认 20" },
            refresh: { type: "boolean" },
          },
        },
        annotations: { readOnlyHint: true },
        async run(api, args) {
          if (args.refresh) await api.updateRulesetHub();
          const keyword = String(args.keyword || "").trim().toLowerCase();
          const result = api.searchRulesetHub(keyword);
          const rank = (entry) => (entry.name.toLowerCase() === keyword ? 0 : entry.name.toLowerCase().startsWith(keyword) ? 1 : 2);
          const items = result.items
            .map((entry, index) => ({ entry, index }))
            .sort((a, b) => rank(a.entry) - rank(b.entry) || a.index - b.index)
            .slice(0, args.limit || 20)
            .map(({ entry }) => entry);
          return { total: result.total, matched: result.matched, items };
        },
      },
      {
        name: "add_hub_ruleset",
        title: "添加规则集",
        description: "从规则集中心添加 remote 规则集（已存在则复用）；with_route_rule 为 true 时同时追加一条 route 规则，出站为默认出站，可再用 save_item 修改。",
        inputSchema: {
          type: "object",
          properties: {
            type: { type: "string", description: "geosite 或 geoip（来自 search_ruleset_hub）" },
            name: { type: "string" },
            format: { type: "string", enum: ["binary", "source"], description: "默认 binary（.srs）" },
            with_route_rule: { type: "boolean" },
          },
          required: ["type", "name"],
        },
        run(api, args) {
          const before = currentWarnings(api);
          const result = api.addHubRuleset(args.type, args.name, args.format || "binary", Boolean(args.with_route_rule));
          return { ruleSet: itemSummary("ruleSets", result.ruleSet), routeCreated: result.routeCreated, warnings: warningDiff(before, currentWarnings(api)) };
        },
      },
      {
        name: "apply_template",
        title: "应用一键模板",
        description: "应用概览页的一键模板：minimal 轻量代理（关闭 TUN/Fake-IP/DNS 劫持/Clash API）、tun TUN 优先（开启 TUN、Fake-IP、DNS 劫持、auto/strict route）、balanced 推荐模板（设置恢复默认，并把分组、规则、规则集重置为默认，节点保留）。",
        inputSchema: {
          type: "object",
          properties: { template: { type: "string", enum: ["balanced", "minimal", "tun"] } },
          required: ["template"],
        },
        annotations: { destructiveHint: true },
        run(api, args) {
          if (!["balanced", "minimal", "tun"].includes(args.template)) throw new Error("template 需要是 balanced / minimal / tun");
          const before = currentWarnings(api);
          api.applyTemplate(args.template);
          return { applied: args.template, warnings: warningDiff(before, currentWarnings(api)) };
        },
      },
      {
        name: "generate_config",
        title: "生成配置",
        description: `生成 sing-box config.json 并校验。返回概况与警告；sections 返回指定的顶层段（如 dns、route、inbounds、outbounds，或 all），其中凭据显示为 ${HIDDEN}。${files ? "output_path（绝对路径）写出完整配置文件。" : ""}variant 为 android/ios 时生成移动端版本。`,
        inputSchema: {
          type: "object",
          properties: {
            variant: { type: "string", enum: ["default", "android", "ios"] },
            ...(files ? { output_path: { type: "string", description: "写出完整 config.json 的绝对路径" } } : {}),
            sections: { type: "array", items: { type: "string" }, description: "要返回的顶层段，all 表示全部" },
          },
        },
        async run(api, args) {
          const config = args.variant === "android" ? api.buildAndroidConfig() : args.variant === "ios" ? api.buildIosConfig() : api.buildConfig();
          const result = { variant: args.variant || "default", version: api.getState().meta.version, summary: summarizeConfig(config), warnings: api.validateConfig(config) };
          if (files && args.output_path) result.written = await files.writeText(args.output_path, `${JSON.stringify(config, null, 2)}\n`);
          if (Array.isArray(args.sections) && args.sections.length) result.config = pickSections(config, args.sections);
          return result;
        },
      },
      ...(files ? [
        {
          name: "export_state",
          title: "导出工坊状态",
          description: "把完整工坊状态（含节点凭据）写到文件，可在 WebUI「导入状态」中打开。",
          inputSchema: { type: "object", properties: { path: { type: "string", description: "绝对路径" } }, required: ["path"] },
          async run(api, args) {
            return { written: await files.writeText(args.path, `${JSON.stringify(api.getState(), null, 2)}\n`) };
          },
        },
        {
          name: "import_state",
          title: "导入工坊状态",
          description: "用一个工坊状态文件（WebUI「导出状态」得到的 JSON）替换当前全部状态。",
          inputSchema: { type: "object", properties: { path: { type: "string", description: "绝对路径" } }, required: ["path"] },
          annotations: { destructiveHint: true },
          async run(api, args) {
            const next = JSON.parse(await files.readText(args.path));
            if (!isPlainObject(next)) throw new Error("状态文件需要是 JSON 对象");
            api.replaceState(next);
            const state = api.getState();
            return { imported: args.path, meta: state.meta, nodes: state.nodes.length, groups: state.groups.length, rules: state.rules.length, ruleSets: state.ruleSets.length };
          },
        },
      ] : []),
      {
        name: "reset_state",
        title: "恢复默认",
        description: "把工坊恢复为默认模板，清空节点、订阅和全部修改。不可撤销，调用前先向用户确认。",
        inputSchema: { type: "object", properties: {} },
        annotations: { destructiveHint: true },
        run(api) {
          api.resetState();
          return { reset: true };
        },
      },
    ];
    return tools;
  }

  // --- JSON-RPC ---------------------------------------------------------------

  function toolResult(value, messages = []) {
    const payload = messages.length && isPlainObject(value) ? { ...value, messages } : value;
    return { content: [{ type: "text", text: JSON.stringify(payload) }] };
  }

  function toolError(error) {
    return { content: [{ type: "text", text: `错误：${error?.message || error}` }], isError: true };
  }

  // listTools(): current tool definitions; callTool(tool, args): MCP tool
  // result; unknownTool(name): optional message for a tool not listed now.
  // handle() returns the response, or null for notifications.
  function createRpcHandler({ serverInfo, instructions, listTools, callTool, unknownTool }) {
    async function dispatch(method, params) {
      switch (method) {
        case "initialize":
          return {
            protocolVersion: PROTOCOL_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : PROTOCOL_VERSIONS[0],
            capabilities: { tools: { listChanged: false } },
            serverInfo,
            instructions,
          };
        case "ping":
          return {};
        case "tools/list":
          return { tools: listTools().map(({ run, ...tool }) => tool) };
        case "tools/call": {
          const tool = listTools().find((item) => item.name === params.name);
          if (!tool) throw new RpcError(-32602, unknownTool?.(params.name) || `Unknown tool: ${params.name}`);
          return callTool(tool, isPlainObject(params.arguments) ? params.arguments : {});
        }
        default:
          throw new RpcError(-32601, `Method not found: ${method}`);
      }
    }

    return {
      async handle(message) {
        if (!isPlainObject(message) || message.jsonrpc !== "2.0") {
          return { jsonrpc: "2.0", id: message?.id ?? null, error: { code: -32600, message: "Invalid Request" } };
        }
        // Responses and notifications (no id) get no reply.
        if (typeof message.method !== "string" || message.id === undefined) return null;
        try {
          return { jsonrpc: "2.0", id: message.id, result: await dispatch(message.method, isPlainObject(message.params) ? message.params : {}) };
        } catch (error) {
          return { jsonrpc: "2.0", id: message.id, error: { code: error.code || -32603, message: error.message } };
        }
      },
    };
  }

  return {
    HIDDEN,
    PROTOCOL_VERSIONS,
    BASE_INSTRUCTIONS,
    createWorkshopTools,
    createRpcHandler,
    toolResult,
    toolError,
    redactConfig,
    redactUrl,
    pickSections,
    summarizeConfig,
  };
});
