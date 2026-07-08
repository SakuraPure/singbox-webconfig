import { mkdir, readFile, writeFile } from "node:fs/promises";
import vm from "node:vm";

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

  contains(name) {
    return this.values.has(name);
  }
}

class ElementStub {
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

const ids = [
  "navList",
  "sectionEyebrow",
  "sectionTitle",
  "nodeCount",
  "ruleCount",
  "warningCount",
  "profileSummary",
  "configPreview",
  "warningList",
  "copyButton",
  "formatButton",
  "downloadButton",
  "resetButton",
  "fileInput",
  "stateInput",
  "importStateButton",
  "exportStateButton",
  "collapsePreviewButton",
  "nodeDialog",
  "nodeForm",
  "nodeFormFields",
  "nodeDialogTitle",
  "groupDialog",
  "groupForm",
  "groupFormFields",
  "groupDialogTitle",
  "ruleDialog",
  "ruleForm",
  "ruleFormFields",
  "ruleDialogTitle",
  "ruleSetDialog",
  "ruleSetForm",
  "ruleSetFormFields",
  "ruleSetDialogTitle",
];

const elements = new Map(ids.map((id) => [id, new ElementStub(id)]));
const panels = ["overview", "nodes", "subscriptions", "groups", "rules", "settings"].map((panel) => {
  const element = new ElementStub();
  element.dataset.panel = panel;
  return element;
});
const contentGrid = new ElementStub("contentGrid");

const localStore = new Map();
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
  body: new ElementStub("body"),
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
  window: { isSecureContext: false, __SINGBOX_WEBCONFIG_TEST__: true },
  Blob: class BlobStub {
    constructor(parts, options) {
      this.parts = parts;
      this.options = options;
    }
  },
  URL: Object.assign(URL, {
    createObjectURL() {
      return "blob:stub";
    },
    revokeObjectURL() {},
  }),
  TextDecoder,
  Uint8Array,
  atob(value) {
    return Buffer.from(value, "base64").toString("binary");
  },
  confirm() {
    return true;
  },
  setTimeout() {},
  console,
};

const source = await readFile(new URL("./app.js", import.meta.url), "utf8");
vm.runInNewContext(source, context, { filename: "app.js" });

const preview = elements.get("configPreview").textContent;
const config = JSON.parse(preview);
const generatedConfigUrl = new URL("./.codex-tasks/20260706-singbox-114-support/raw/generated-config.json", import.meta.url);
const convertedConfigUrl = new URL("./.codex-tasks/20260706-singbox-114-support/raw/converted-config.json", import.meta.url);

if (!Array.isArray(config.inbounds) || !config.inbounds.length) {
  throw new Error("Expected generated config to include inbounds");
}

if (!Array.isArray(config.outbounds) || !config.outbounds.some((item) => item.tag === "PROXY")) {
  throw new Error("Expected generated config to include PROXY outbound group");
}

if (!config.route || !Array.isArray(config.route.rules)) {
  throw new Error("Expected generated config to include route rules");
}

if (config.http_clients?.length) {
  throw new Error("Expected default config to omit rule-set HTTP clients when remote rule-sets are disabled");
}

if (config.route.rule_set?.some((ruleSet) => ruleSet.type === "remote")) {
  throw new Error("Expected default config to omit remote rule-sets for offline-safe startup");
}

if (config.route.rules.some((rule) => Array.isArray(rule.rule_set))) {
  throw new Error("Expected default config to skip rules that depend on disabled remote rule-sets");
}

if (config.dns?.rules?.some((rule) => Array.isArray(rule.rule_set))) {
  throw new Error("Expected default DNS config to skip rules that depend on disabled remote rule-sets");
}

if (config.route.default_http_client) {
  throw new Error("Expected default config to omit route.default_http_client without remote rule-sets");
}

const tunInbound = config.inbounds.find((item) => item.type === "tun");
if (!tunInbound?.udp_timeout || tunInbound.endpoint_independent_nat !== true) {
  throw new Error("Expected TUN advanced options to be generated");
}

if (!config.services?.some((service) => service.type === "api" && service.tag === "api")) {
  throw new Error("Expected default API output to use sing-box services.api");
}

if (config.experimental?.clash_api) {
  throw new Error("Expected default 1.14 profile to omit legacy experimental.clash_api");
}

if (!config.route.rules.some((rule) => rule.action === "route-options" && rule.udp_connect === true)) {
  throw new Error("Expected route-options action to be generated");
}

if (!config.route.rules.some((rule) => rule.action === "resolve")) {
  throw new Error("Expected resolve route action to be generated");
}

if (!config.route.rules.some((rule) => rule.ip_is_private === true && rule.outbound === "DIRECT")) {
  throw new Error("Expected private IP direct route to be generated");
}

if (!config.route.rules.some((rule) => Array.isArray(rule.ip_cidr) && rule.ip_cidr.includes("198.18.0.0/15"))) {
  throw new Error("Expected Fake-IP route rule to be generated");
}

if (!config.dns?.servers?.some((server) => server.type === "hosts" && server.predefined?.["dns.google"]?.includes("8.8.8.8"))) {
  throw new Error("Expected DNS hosts bootstrap server to be generated");
}

if (config.dns?.timeout !== "3s" || config.dns?.cache_capacity !== 16384 || config.dns?.optimistic?.enabled !== true) {
  throw new Error("Expected DNS timeout/cache/optimistic options to be generated");
}

const api = context.window.__SINGBOX_WEBCONFIG_TEST_API__;
if (!api) {
  throw new Error("Expected test API to be exposed");
}

api.updateSettings({ ruleSetMode: "local" });
const localRuleSetConfig = api.buildConfig();
if (localRuleSetConfig.http_clients?.length || localRuleSetConfig.route.default_http_client) {
  throw new Error("Expected local rule-set mode to avoid HTTP clients");
}

const localRuleSet = localRuleSetConfig.route.rule_set?.find((ruleSet) => ruleSet.tag === "geosite-cn");
if (!localRuleSet || localRuleSet.type !== "local" || localRuleSet.path !== "rule-set/geosite-cn.srs") {
  throw new Error("Expected local rule-set mode to convert default remote rule-sets to local SRS paths");
}

if (!localRuleSetConfig.route.rules.some((rule) => Array.isArray(rule.rule_set) && rule.rule_set.includes("geosite-cn"))) {
  throw new Error("Expected local rule-set mode to keep rules that depend on rule_set");
}

if (!localRuleSetConfig.dns?.rules?.some((rule) => Array.isArray(rule.rule_set) && rule.rule_set.includes("geosite-cn"))) {
  throw new Error("Expected local rule-set mode to keep DNS rules that depend on rule_set");
}

api.updateSettings({ ruleSetMode: "remote" });
const remoteRuleSetConfig = api.buildConfig();
const ruleSetHttpClient = remoteRuleSetConfig.http_clients?.find((client) => client.tag === "rule-set-direct");
if (!ruleSetHttpClient) {
  throw new Error("Expected remote rule-set mode to define a rule-set HTTP client");
}

if (ruleSetHttpClient.detour === "DIRECT") {
  throw new Error("Expected direct rule-set HTTP client to omit empty DIRECT detour");
}

for (const ruleSet of remoteRuleSetConfig.route.rule_set || []) {
  if (ruleSet.type === "remote") {
    if (ruleSet.download_detour) {
      throw new Error("Expected remote rule-sets to omit deprecated download_detour");
    }
    if (ruleSet.http_client !== "rule-set-direct") {
      throw new Error(`Expected remote rule-set ${ruleSet.tag} to use rule-set-direct HTTP client`);
    }
    if (ruleSet.url.includes("raw.githubusercontent.com/SagerNet/")) {
      throw new Error(`Expected default SagerNet rule-set ${ruleSet.tag} to use CDN URL`);
    }
  }
}

if (remoteRuleSetConfig.route.default_http_client !== "rule-set-direct") {
  throw new Error("Expected route.default_http_client to be generated for remote rule-sets");
}

api.updateSettings({ ruleSetMode: "offline" });

if (config.route.default_domain_resolver !== "bootstrap") {
  throw new Error("Expected route.default_domain_resolver to be generated for sing-box 1.14");
}

for (const inbound of config.inbounds) {
  if ("sniff" in inbound || "sniff_override_destination" in inbound) {
    throw new Error(`Expected inbound ${inbound.tag} to omit legacy sniff fields`);
  }
}

if (!config.route.rules.some((rule) => rule.action === "sniff")) {
  throw new Error("Expected sniffing to be generated as a route action");
}

for (const outbound of config.outbounds) {
  if (outbound.type === "block" || outbound.type === "dns") {
    throw new Error(`Expected config to omit legacy special outbound ${outbound.type}`);
  }
}

if (config.dns?.fakeip) {
  throw new Error("Expected generated config to omit deprecated dns.fakeip");
}

if ("independent_cache" in (config.dns || {})) {
  throw new Error("Expected generated config to omit removed dns.independent_cache");
}

const fakeipServer = config.dns?.servers?.find((item) => item.tag === "fakeip");
if (!fakeipServer || fakeipServer.type !== "fakeip" || !fakeipServer.inet4_range) {
  throw new Error("Expected Fake-IP to use sing-box 1.12 DNS server format");
}

for (const server of config.dns?.servers || []) {
  if ("address" in server) {
    throw new Error(`Expected DNS server ${server.tag} to omit deprecated address field`);
  }
  if (!server.type) {
    throw new Error(`Expected DNS server ${server.tag} to include type`);
  }
  if (server.detour === "DIRECT") {
    throw new Error(`Expected DNS server ${server.tag} to omit empty DIRECT detour`);
  }
}

const localDns = config.dns?.servers?.find((item) => item.tag === "local");
if (localDns?.type !== "https" || localDns.server !== "dns.alidns.com" || localDns.path !== "/dns-query") {
  throw new Error("Expected https DNS address to convert to the new server/path format");
}

const remoteDns = config.dns?.servers?.find((item) => item.tag === "remote");
if (remoteDns?.type !== "tls" || remoteDns.server !== "8.8.8.8") {
  throw new Error("Expected tls DNS address to convert to the new server format");
}

for (const rule of config.dns?.rules || []) {
  if ("server" in rule && rule.action !== "route") {
    throw new Error("Expected DNS rules with server to use route action");
  }
  if ("outbound" in rule) {
    throw new Error("Expected DNS rules to omit removed outbound rule items");
  }
  if ((rule.ip_cidr || rule.ip_is_private || rule.rule_set_ip_cidr_accept_empty) && !rule.match_response) {
    throw new Error("Expected DNS address response match fields to require match_response");
  }
}

if (config.experimental?.cache_file?.store_rdrc) {
  throw new Error("Expected generated config to omit deprecated cache_file.store_rdrc");
}

if (config.experimental?.cache_file?.store_dns !== true) {
  throw new Error("Expected cache_file.store_dns to be enabled for sing-box 1.14");
}

if (config.ntp?.detour === "DIRECT") {
  throw new Error("Expected NTP to omit empty DIRECT detour");
}

await mkdir(new URL("./.codex-tasks/20260706-singbox-114-support/raw/", import.meta.url), { recursive: true });
await writeFile(generatedConfigUrl, `${JSON.stringify(config, null, 2)}\n`);

const mihomoYaml = `
proxies:
  - name: HK SS
    type: ss
    server: hk.example.com
    port: 8388
    cipher: aes-128-gcm
    password: secret
    dialer-proxy: SG Trojan
  - { name: JP VMess, type: vmess, server: jp.example.com, port: 443, uuid: 11111111-1111-1111-1111-111111111111, alterId: 0, cipher: auto, tls: true, network: ws, ws-opts: { path: /ws, headers: { Host: edge.example.com } } }
  - name: US VLESS
    type: vless
    server: us.example.com
    port: 443
    uuid: 22222222-2222-2222-2222-222222222222
    tls: true
    flow: xtls-rprx-vision
    client-fingerprint: chrome
  - name: BAD Hash Fingerprint
    type: vless
    server: bad.example.com
    port: 443
    uuid: 33333333-3333-3333-3333-333333333333
    tls: true
    client-fingerprint: bc53205c6e9d025262e60890d9f342480444ca5b753eb1009e15cfc7ee211399
  - name: SG Trojan
    type: trojan
    server: sg.example.com
    port: 443
    password: trojan-pass
    sni: sg.example.com
`;

const result = api.importText(mihomoYaml, "mihomo-smoke.yaml");
if (result.added !== 5) {
  throw new Error(`Expected 5 mihomo nodes, got ${result.added}`);
}

const converted = api.buildConfig();
const convertedTags = converted.outbounds.map((item) => item.tag);
for (const tag of ["HK-SS", "JP-VMess", "US-VLESS", "BAD-Hash-Fingerprint", "SG-Trojan"]) {
  if (!convertedTags.includes(tag)) {
    throw new Error(`Missing converted mihomo outbound ${tag}`);
  }
}

const vmess = converted.outbounds.find((item) => item.tag === "JP-VMess");
if (vmess.transport?.type !== "ws" || vmess.transport?.path !== "/ws" || vmess.transport?.headers?.Host !== "edge.example.com") {
  throw new Error("Expected mihomo ws-opts to map to sing-box transport");
}

const chained = converted.outbounds.find((item) => item.tag === "HK-SS");
if (chained?.detour !== "SG-Trojan") {
  throw new Error("Expected mihomo dialer-proxy to map to sing-box outbound detour");
}

const badFingerprint = converted.outbounds.find((item) => item.tag === "BAD-Hash-Fingerprint");
if (badFingerprint?.tls?.utls?.fingerprint) {
  throw new Error("Expected invalid mihomo client-fingerprint hashes to be omitted from sing-box uTLS");
}

if (converted.http_clients?.length || converted.route.default_http_client) {
  throw new Error("Expected converted config export to remain offline-safe by default");
}

if (converted.route.rule_set?.some((ruleSet) => ruleSet.type === "remote")) {
  throw new Error("Expected converted config export to omit remote rule-sets by default");
}

await writeFile(convertedConfigUrl, `${JSON.stringify(converted, null, 2)}\n`);

console.log("smoke test passed");
