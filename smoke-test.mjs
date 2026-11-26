import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHeadlessWorkshop } from "./mcp/headless.mjs";
import workshopMcp from "./mcp/workshop-tools.js";

const { context, documentStub, elements, panels, localStore, runApp } = await createHeadlessWorkshop();

const wikiData = context.window.__DNS_WIKI_DATA__;
if (!wikiData || !Array.isArray(wikiData.sections) || wikiData.sections.length < 10) {
  throw new Error("Expected DNS Wiki data to include a complete section catalog");
}
for (const sectionId of ["top-level", "rule-actions", "fakeip-linkage", "errors"]) {
  if (!wikiData.sections.some((section) => section.id === sectionId)) {
    throw new Error(`Expected DNS Wiki section ${sectionId}`);
  }
}

if (documentStub.documentElement.dataset.theme !== "light" || !elements.get("themeButton").title.includes("跟随系统")) {
  throw new Error("Expected the standalone workshop to follow a light system theme by default");
}

const previewApi = context.window.__SINGBOX_WEBCONFIG_TEST_API__;
const preview = previewApi.getPreviewJson();
const config = JSON.parse(preview);
const highlightedPreview = elements.get("configPreview").innerHTML;
if (!highlightedPreview.includes('class="json-key"') || !highlightedPreview.includes('class="json-literal"')) {
  throw new Error("Expected config preview to render syntax-highlighted JSON");
}
const unhighlightedPreview = highlightedPreview
  .replace(/<[^>]+>/g, "")
  .replace(/&quot;/g, '"')
  .replace(/&#039;/g, "'")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&amp;/g, "&");
if (unhighlightedPreview !== preview) {
  throw new Error("Expected highlighted preview text to match the generated JSON exactly");
}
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

const dnsHijackRule = config.route.rules.find((rule) => rule.action === "hijack-dns");
if (dnsHijackRule?.type !== "logical" || dnsHijackRule.mode !== "or" || !dnsHijackRule.rules?.some((rule) => rule.port === 53) || !dnsHijackRule.rules?.some((rule) => rule.protocol === "dns")) {
  throw new Error("Expected DNS hijack to cover both port 53 and recognized DNS protocol");
}

const ntpRouteRule = config.route.rules.find((rule) => rule.action === "route" && rule.rules?.some?.((nested) => nested.protocol === "ntp"));
if (ntpRouteRule?.outbound !== "DIRECT" || !ntpRouteRule.rules.some((rule) => rule.network === "udp" && rule.port === 123)) {
  throw new Error("Expected NTP traffic to route DIRECT by protocol or UDP/123");
}
if (config.ntp?.domain_resolver !== "local-dns") {
  throw new Error("Expected top-level NTP to use its configured DNS resolver");
}

const defaultFirewallRules = config.route.rules.filter((rule) => rule.action === "reject" && ["tcp", "udp"].includes(rule.network));
if (!defaultFirewallRules.some((rule) => rule.network === "tcp" && rule.port_range?.includes("6881:6889")) ||
    !defaultFirewallRules.some((rule) => rule.network === "udp" && rule.port_range?.includes("6881:6889")) ||
    !defaultFirewallRules.some((rule) => rule.network === "udp" && rule.port?.includes(51820))) {
  throw new Error("Expected conservative BT/PT, backdoor and VPN firewall categories");
}
if (defaultFirewallRules.some((rule) => rule.port?.includes?.(80) || rule.port?.includes?.(443) || rule.port?.includes?.(3478))) {
  throw new Error("Expected default firewall not to block web, QUIC or STUN/game ports");
}
const firstFirewallIndex = config.route.rules.findIndex((rule) => rule.action === "reject" && rule.network === "tcp" && rule.port_range?.includes("6881:6889"));
const lastUserRuleIndex = Math.max(...config.route.rules.map((rule, index) => rule.rule_set || rule.domain_keyword ? index : -1));
if (firstFirewallIndex <= lastUserRuleIndex) {
  throw new Error("Expected default high-risk firewall to run after user route rules");
}

if (!config.http_clients?.some((client) => client.tag === "rule-set-direct") || !config.route.rule_set?.some((ruleSet) => ruleSet.type === "remote")) {
  throw new Error("Expected enabled remote rule-sets to remain remote and define an HTTP client");
}

if (!config.route.rules.some((rule) => Array.isArray(rule.rule_set)) || !config.dns?.rules?.some((rule) => Array.isArray(rule.rule_set))) {
  throw new Error("Expected route and DNS rules to reference enabled rule-sets directly");
}

if (config.route.default_http_client !== "rule-set-direct") {
  throw new Error("Expected remote rule-sets to configure route.default_http_client");
}

const tunInbound = config.inbounds.find((item) => item.type === "tun");
if (!tunInbound?.udp_timeout || tunInbound.udp_mapping !== "endpoint_independent" || tunInbound.udp_filtering !== "endpoint_independent" || "endpoint_independent_nat" in tunInbound) {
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

context.fetch = async () => {
  throw new TypeError("Failed to fetch");
};
const fallbackHub = await api.updateRulesetHub();
if (!fallbackHub?.list?.length || api.getState().rulesetHub.updatedAt !== "preloaded") {
  throw new Error("Expected rule-set hub updates to preserve the preloaded index when fetch is blocked");
}
const importedHub = api.importRulesetHubPayload({
  ...fallbackHub,
  list: [...fallbackHub.list, { name: "smoke-import", type: "geosite", count: 1 }],
}, "smoke-test");
if (!importedHub.list.some((entry) => entry.name === "smoke-import")) {
  throw new Error("Expected rule-set hub JSON imports to replace the current index");
}

api.updateSettings({
  firewallScope: "global",
  firewallCustomTcpPorts: "80, bad, 9000-9010",
  firewallCustomUdpPorts: "53, 123, 443, 3478",
  stunMode: "proxy",
  stunDetour: "PROXY",
  blockQuic: false,
});
const globalFirewallConfig = api.buildConfig();
const globalFirewallIndex = globalFirewallConfig.route.rules.findIndex((rule) => rule.action === "reject" && rule.network === "tcp" && rule.port_range?.includes("6881:6889"));
const privateRouteIndex = globalFirewallConfig.route.rules.findIndex((rule) => rule.ip_is_private === true);
if (globalFirewallIndex < 0 || globalFirewallIndex >= privateRouteIndex) {
  throw new Error("Expected global firewall scope to run before private and user rules");
}
const firewallWarnings = api.validateConfig(globalFirewallConfig).join("\n");
for (const marker of ["格式无效", "端口 53", "UDP 防火墙包含 123", "UDP 防火墙包含 443", "STUN 代理端口重叠", "TCP 防火墙包含 80/443"]) {
  if (!firewallWarnings.includes(marker)) throw new Error(`Expected firewall validation warning: ${marker}`);
}
api.updateSettings({
  firewallScope: "after_user",
  firewallCustomTcpPorts: "",
  firewallCustomUdpPorts: "",
  stunMode: "reject",
  blockQuic: true,
});

const originalRuleSets = api.getState().ruleSets;
api.replaceRuleSets([
  {
    tag: "test-remote",
    type: "remote",
    format: "binary",
    url: "https://example.com/test-remote.srs",
    enabled: true,
  },
  {
    tag: "test-remote-proxy",
    type: "remote",
    format: "binary",
    url: "https://example.com/test-remote-proxy.srs",
    downloadDetour: "PROXY",
    enabled: true,
  },
  {
    tag: "test-local",
    type: "local",
    format: "binary",
    path: "rule-set/test-local.srs",
    enabled: true,
  },
  {
    tag: "test-inline",
    type: "inline",
    inlineRules: '[{"domain_suffix":["inline.example"]}]',
    enabled: true,
  },
]);
api.updateSettings({
  dnsLocalRuleSets: "test-remote, test-local, test-inline",
  dnsFakeIpRuleSets: "",
  dnsRejectRuleSets: "",
  dnsEvaluateRuleSets: "",
  dnsBypassRuleSets: "",
});
const typedRuleSetConfig = api.buildConfig();
const typedRemote = typedRuleSetConfig.route.rule_set?.find((ruleSet) => ruleSet.tag === "test-remote");
const typedRemoteProxy = typedRuleSetConfig.route.rule_set?.find((ruleSet) => ruleSet.tag === "test-remote-proxy");
const typedLocal = typedRuleSetConfig.route.rule_set?.find((ruleSet) => ruleSet.tag === "test-local");
const typedInline = typedRuleSetConfig.route.rule_set?.find((ruleSet) => ruleSet.tag === "test-inline");
if (typedRemote?.type !== "remote" || typedRemote.url !== "https://example.com/test-remote.srs" || typedRemote.path) {
  throw new Error("Expected remote rule-set type to remain remote");
}
const directRuleSetClient = typedRuleSetConfig.http_clients?.find((client) => client.tag === typedRemote.http_client);
const proxyRuleSetClient = typedRuleSetConfig.http_clients?.find((client) => client.tag === typedRemoteProxy?.http_client);
if (directRuleSetClient?.detour || proxyRuleSetClient?.detour !== "PROXY" || typedRemote.http_client === typedRemoteProxy?.http_client) {
  throw new Error("Expected remote rule-sets to bind and reuse HTTP clients by download outbound");
}
if (typedLocal?.type !== "local" || typedLocal.path !== "rule-set/test-local.srs" || typedLocal.url) {
  throw new Error("Expected local rule-set type to remain local");
}
if (typedInline?.type !== "inline" || typedInline.format || typedInline.rules?.[0]?.domain_suffix?.[0] !== "inline.example") {
  throw new Error("Expected inline rule-set type to remain inline");
}
if (!typedRuleSetConfig.dns?.rules?.some((rule) => rule.server === "local-dns" && ["test-remote", "test-local", "test-inline"].every((tag) => rule.rule_set?.includes(tag)))) {
  throw new Error("Expected DNS rules to reference selected rule-sets regardless of their source type");
}
const typedRulesHtml = api.renderRules();
for (const marker of ["按 remote 类型原样输出", "按 local 类型原样输出", "按 inline 类型原样输出", "下载: PROXY", "open-ruleset-hub-file"]) {
  if (!typedRulesHtml.includes(marker)) throw new Error(`Expected rule-set UI to include ${marker}`);
}
const typedDnsHtml = api.renderDns();
for (const marker of ["dns-ruleset-picker", "test-remote", "test-local", "test-inline", "data-dns-ruleset-bind"]) {
  if (!typedDnsHtml.includes(marker)) throw new Error(`Expected DNS rule-set selector UI to include ${marker}`);
}

api.replaceRuleSets(originalRuleSets);

api.updateSettings({
  dnsLocalRuleSets: "",
  dnsFakeIpRuleSets: "",
  dnsRejectRuleSets: "",
  dnsEvaluateRuleSets: "geosite-cn",
});
const evaluateDnsConfig = api.buildConfig();
if (!evaluateDnsConfig.dns?.rules?.some((rule) => rule.action === "evaluate" && rule.server === "ggdns" && rule.rule_set?.includes("geosite-cn"))) {
  throw new Error("Expected DNS evaluate action to be generated for 1.14 response matching");
}
if (!evaluateDnsConfig.dns?.rules?.some((rule) => rule.match_response === true && rule.ip_is_private === true && rule.action === "reject")) {
  throw new Error("Expected DNS match_response reject rule to be generated after evaluate");
}

api.updateSettings({
  dnsLocalRuleSets: "private, geosite-cn, geoip-cn, cn, microsoft-cn, apple-cn, games-cn",
  dnsFakeIpRuleSets: "geosite-geolocation-!cn, google, fcm, android, proxy, gfw, ai",
  dnsRejectRuleSets: "geosite-category-ads-all, httpDNS, DNSreject, ads",
  dnsEvaluateRuleSets: "games, networktest, fakeip-filter",
});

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

if (config.route.default_domain_resolver !== "local-dns") {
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

const localDns = config.dns?.servers?.find((item) => item.tag === "local-dns");
if (localDns?.type !== "local") {
  throw new Error("Expected local-dns to use the 1.14 local DNS server format");
}

const remoteDns = config.dns?.servers?.find((item) => item.tag === "ggdns");
if (remoteDns?.type !== "https" || remoteDns.server !== "dns.google" || remoteDns.path !== "/dns-query" || remoteDns.domain_resolver !== "hosts_fix") {
  throw new Error("Expected ggdns to use DoH with hosts_fix domain resolver");
}

const backupDns = config.dns?.servers?.find((item) => item.tag === "backup-dns");
if (backupDns?.type !== "https" || backupDns.server !== "cloudflare-dns.com" || backupDns.domain_resolver !== "hosts_fix") {
  throw new Error("Expected backup-dns to use Cloudflare DoH with hosts_fix domain resolver");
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

if (!converted.http_clients?.length || !converted.route.rule_set?.some((ruleSet) => ruleSet.type === "remote")) {
  throw new Error("Expected imported nodes to preserve enabled remote rule-sets and their HTTP client");
}

// anytls：mihomo 条目没写 tls: true 也必须生成 tls，否则 sing-box 启动报 TLS required。
const anytlsYaml = `
proxies:
  - name: AnyTLS Yaml A
    type: anytls
    server: any-1.example.com
    port: 8444
    password: anytls-pass
    sni: any-1.example.com
  - { name: AnyTLS Yaml B, type: anytls, server: any-2.example.com, port: 8444, password: anytls-pass, sni: any-1.example.com }
`;
const anytlsYamlResult = api.importText(anytlsYaml, "mihomo-anytls.yaml");
if (anytlsYamlResult.added !== 2) {
  throw new Error(`Expected 2 anytls mihomo nodes, got ${anytlsYamlResult.added}`);
}

// anytls 分享链接：密码在 userinfo，协议本身强制 TLS。
const anytlsText = "anytls://anytls-pass@any-3.example.com:8444?sni=any-3.example.com&insecure=1#AnyTLS Link A anytls://anytls-pass@any-4.example.com:8444#AnyTLS Link B";
const anytlsLinkResult = api.importText(anytlsText, "anytls-links.txt");
if (anytlsLinkResult.added !== 2) {
  throw new Error(`Expected 2 anytls share links, got ${anytlsLinkResult.added}`);
}

const anytlsNodes = api.getState().nodes.filter((node) => node.type === "anytls");
if (anytlsNodes.length !== 4 || anytlsNodes.some((node) => node.password !== "anytls-pass" || !node.tlsEnabled)) {
  throw new Error("Expected imported anytls nodes to keep their password with TLS enabled");
}

const anytlsConfig = api.buildConfig();
const anytlsOutbounds = anytlsConfig.outbounds.filter((outbound) => outbound.type === "anytls");
if (anytlsOutbounds.length !== 4) {
  throw new Error(`Expected 4 anytls outbounds, got ${anytlsOutbounds.length}`);
}
for (const outbound of anytlsOutbounds) {
  if (outbound.password !== "anytls-pass" || outbound.tls?.enabled !== true || !outbound.tls.server_name) {
    throw new Error(`Expected anytls outbound ${outbound.tag} to include password, tls and server_name`);
  }
  if (outbound.transport || outbound.multiplex) {
    throw new Error(`Expected anytls outbound ${outbound.tag} to skip transport and multiplex`);
  }
}

const anytlsSniOutbound = anytlsOutbounds.find((outbound) => outbound.tag === "AnyTLS-Yaml-B");
if (anytlsSniOutbound?.tls?.server_name !== "any-1.example.com") {
  throw new Error("Expected mihomo anytls sni to become sing-box tls.server_name");
}

const anytlsInsecureOutbound = anytlsOutbounds.find((outbound) => outbound.tag === "AnyTLS-Link-A");
if (anytlsInsecureOutbound?.tls?.server_name !== "any-3.example.com" || anytlsInsecureOutbound?.tls?.insecure !== true) {
  throw new Error("Expected anytls link sni/insecure to reach sing-box tls fields");
}

// 没有密码的 anytls 节点不会导致启动失败，但需要在校验列表里被点名。
api.importText("anytls://@any-5.example.com:8444#AnyTLS NoPass", "anytls-nopass.txt");
const noInboundConfig = api.buildConfig();
delete noInboundConfig.inbounds;
if (!api.validateConfig(noInboundConfig).some((warning) => warning.includes("没有启用任何入站"))) {
  throw new Error("Expected a config without inbounds to validate with a warning instead of throwing");
}

const anytlsWarnings = api.validateConfig(api.buildConfig()).join("\n");
if (!anytlsWarnings.includes("AnyTLS-NoPass") || !anytlsWarnings.includes("缺少密码")) {
  throw new Error("Expected a validation warning for anytls nodes without a password");
}

api.applyDnsPreset("strict");
const strictPresetConfig = api.buildConfig();
const strictState = api.getState();
const strictDnsProxy = strictPresetConfig.outbounds.find((outbound) => outbound.tag === "DNS-PROXY");
if (!strictDnsProxy || strictDnsProxy.outbounds.includes("DIRECT")) {
  throw new Error("Expected strict DNS preset to create DNS-PROXY without DIRECT fallback");
}
if (strictPresetConfig.dns?.final !== "fakeip" || !strictPresetConfig.dns.servers.some((server) => server.tag === "fakeip")) {
  throw new Error("Expected strict DNS preset to use Fake-IP as the final DNS server");
}
const strictLocalDns = strictPresetConfig.dns.servers.find((server) => server.tag === "local-dns");
if (strictLocalDns?.type !== "https" || strictLocalDns.server !== "dns.alidns.com") {
  throw new Error("Expected strict DNS preset to use direct AliDNS DoH for domestic domains");
}
const strictRemoteDns = strictPresetConfig.dns.servers.find((server) => server.tag === "ggdns");
if (strictRemoteDns?.detour !== "DNS-PROXY" || strictPresetConfig.route.default_domain_resolver !== "ggdns") {
  throw new Error("Expected strict DNS preset to force remote DNS through DNS-PROXY");
}
if (!strictPresetConfig.route.rules.some((rule) => rule.action === "reject" && Array.isArray(rule.protocol) && rule.protocol.includes("stun"))) {
  throw new Error("Expected strict DNS preset to reject STUN/DTLS");
}
if (!strictPresetConfig.route.rules.some((rule) => rule.action === "reject" && rule.rule_set?.includes("geosite-category-doh"))) {
  throw new Error("Expected strict DNS preset to block known DoH bypass rule-sets");
}
if (!strictPresetConfig.route.rules.some((rule) => rule.action === "hijack-dns" && rule.type === "logical") ||
    !strictPresetConfig.route.rules.some((rule) => rule.action === "reject" && rule.network === "tcp" && rule.port_range?.includes("6881:6889"))) {
  throw new Error("Expected strict DNS preset to enable full DNS hijack and conservative high-risk firewall");
}
if (strictState.settings.dnsRejectNonAddressQueries !== true) {
  throw new Error("Expected strict DNS preset to reject non-address queries");
}
const strictHttpDnsRuleSet = strictPresetConfig.route.rule_set?.find((ruleSet) => ruleSet.tag === "geosite-category-httpdns-cn");
const strictHttpClient = strictPresetConfig.http_clients?.find((client) => client.tag === strictHttpDnsRuleSet?.http_client);
if (!strictHttpClient || strictHttpClient.detour !== "DNS-PROXY" || strictHttpDnsRuleSet?.type !== "remote" || !strictHttpDnsRuleSet.url || strictHttpDnsRuleSet.path) {
  throw new Error("Expected strict DNS preset to download remote rule-sets through DNS-PROXY without local paths");
}

api.applyDnsPreset("gaming");
const gamingPresetConfig = api.buildConfig();
const gamingState = api.getState();
if (gamingPresetConfig.dns?.final !== "ggdns" || gamingPresetConfig.dns.servers.some((server) => server.tag === "fakeip")) {
  throw new Error("Expected gaming DNS preset to use real-IP proxied DoH without Fake-IP");
}
if (!gamingPresetConfig.route.rules.some((rule) => rule.action === "route" && rule.outbound === "DNS-PROXY" && Array.isArray(rule.protocol) && rule.protocol.includes("stun"))) {
  throw new Error("Expected gaming DNS preset to route STUN/DTLS through DNS-PROXY");
}
if (gamingPresetConfig.route.rules.some((rule) => rule.action === "reject" && rule.protocol === "quic")) {
  throw new Error("Expected gaming DNS preset to keep QUIC available");
}
if (!gamingPresetConfig.route.rules.some((rule) => rule.action === "reject" && rule.network === "udp" && rule.port_range?.includes("6881:6889")) ||
    gamingPresetConfig.route.rules.some((rule) => rule.action === "reject" && rule.network === "udp" && rule.port?.includes?.(3478))) {
  throw new Error("Expected gaming DNS preset to keep the conservative firewall without blocking STUN/game ports");
}
if (gamingPresetConfig.dns.rules.some((rule) => rule.query_type?.includes?.("SVCB"))) {
  throw new Error("Expected gaming DNS preset to preserve SVCB/HTTPS compatibility");
}
if (gamingState.settings.dnsEvaluateRuleSets || gamingState.settings.dnsFakeIpRuleSets || gamingState.settings.dnsRejectNonAddressQueries) {
  throw new Error("Expected gaming DNS preset not to depend on game/Fake-IP rule lists or address-only queries");
}
if (!gamingPresetConfig.route.rule_set?.some((ruleSet) => ruleSet.type === "remote") || gamingPresetConfig.route.rule_set?.some((ruleSet) => ruleSet.type === "local" && !ruleSet.path)) {
  throw new Error("Expected gaming DNS preset rule-sets to preserve their configured types");
}

const presetNodesBefore = api.getState().nodes.map((node) => node.tag);
const presetRulesBefore = JSON.stringify(api.getState().rules);
const savedDnsPreset = api.saveCurrentDnsPreset("My Gaming DNS", "Real-IP gaming profile");
const portableDnsPreset = api.portableDnsPreset(savedDnsPreset.id);
if (!portableDnsPreset || portableDnsPreset.settings.fakeIp !== false || portableDnsPreset.settings.stunMode !== "proxy") {
  throw new Error("Expected current gaming DNS settings to be captured as a custom preset");
}
const portableText = JSON.stringify(portableDnsPreset);
if (portableText.includes('"nodes"') || portableText.includes('"password"') || portableText.includes("trojan-pass")) {
  throw new Error("Expected portable DNS presets to exclude nodes and proxy credentials");
}

api.applyDnsPreset("strict");
api.applyDnsPreset(savedDnsPreset.id);
const restoredDnsPresetState = api.getState();
if (restoredDnsPresetState.settings.fakeIp !== false || restoredDnsPresetState.settings.stunMode !== "proxy" || restoredDnsPresetState.settings.dnsFinal !== "ggdns") {
  throw new Error("Expected saved custom DNS preset to restore gaming DNS settings");
}
if (JSON.stringify(restoredDnsPresetState.nodes.map((node) => node.tag)) !== JSON.stringify(presetNodesBefore) || JSON.stringify(restoredDnsPresetState.rules) !== presetRulesBefore) {
  throw new Error("Expected applying a DNS preset to preserve nodes and ordinary route rules");
}

const importedPayload = {
  schema: "singbox-webconfig-dns-preset",
  version: 1,
  preset: { ...portableDnsPreset, id: "external-dns-preset", name: "Imported Gaming DNS" },
};
const firstImport = api.importDnsPresetPayload(importedPayload);
const secondImport = api.importDnsPresetPayload(importedPayload);
if (firstImport.added !== 1 || secondImport.updated !== 1) {
  throw new Error("Expected DNS preset import to add new IDs and update matching IDs");
}
const bundleImport = api.importDnsPresetPayload({
  schema: "singbox-webconfig-dns-preset",
  version: 1,
  presets: [
    { ...portableDnsPreset, id: "bundle-dns-a", name: "Bundle A" },
    { ...portableDnsPreset, id: "bundle-dns-b", name: "Bundle B" },
  ],
});
if (bundleImport.added !== 2) {
  throw new Error("Expected DNS preset bundles to import every valid preset");
}
const builtinSearch = api.filteredDnsPresets("游戏兼容", "builtin");
const customSearch = api.filteredDnsPresets("My Gaming", "custom");
if (builtinSearch.length !== 1 || builtinSearch[0].id !== "gaming" || customSearch.length !== 1 || customSearch[0].id !== savedDnsPreset.id) {
  throw new Error("Expected DNS preset browser search and source filters to return matching presets");
}
const dnsPresetHtml = api.renderDns();
for (const marker of ["DNS 预设库", "save-current-dns-preset", "open-dns-preset-import", "export-all-dns-presets", "My Gaming DNS", "dnsPresetKeyword", "DNS 劫持范围", "NTP 与高危端口防火墙", "firewallCustomTcpPorts", "防火墙优先级"]) {
  if (!dnsPresetHtml.includes(marker)) {
    throw new Error(`Expected DNS preset library UI to include ${marker}`);
  }
}

// Gaming 2.0 proxies STUN before ordinary routing and retires process exceptions.
const beforeDirectPreset = api.getState();
api.applyDnsPreset("gaming_direct");
let directGamingConfig = api.buildConfig();
if (api.filteredDnsPresets("游戏优化2.0", "builtin").length !== 1 || api.getState().settings.stunMode !== "proxy") {
  throw new Error("Expected renamed gaming preset with forced STUN proxy");
}
if (directGamingConfig.dns.final !== "ggdns" || directGamingConfig.dns.servers.some((server) => server.type === "fakeip") ||
    directGamingConfig.dns.rules.some((rule) => rule.query_type) ||
    directGamingConfig.route.rules.some((rule) => rule.protocol === "quic")) {
  throw new Error("Expected real DNS records and QUIC to follow ordinary routing");
}
if (JSON.stringify(api.getState().rules) !== JSON.stringify(beforeDirectPreset.rules) ||
    directGamingConfig.route.final !== beforeDirectPreset.settings.finalOutbound) {
  throw new Error("Expected routed gaming to preserve user routing and final outbound");
}
const routedGameRules = directGamingConfig.route.rules;
const domesticDirectIndex = routedGameRules.findIndex((rule) => rule.outbound === "DIRECT" && rule.rule_set?.includes("geoip-cn"));
const firewallIndex = routedGameRules.findIndex((rule) => rule.action === "reject" && rule.network === "udp" && rule.port_range?.includes("6881:6889"));
if (domesticDirectIndex < 0 || firewallIndex <= domesticDirectIndex ||
    !routedGameRules.some((rule) => rule.action === "reject" && rule.network === "udp" && rule.port?.includes(51820))) {
  throw new Error("Expected high-risk firewall retained after ordinary direct rules");
}
if (!directGamingConfig.dns.rules.some((rule) => rule.remove_client_subnet === true)) {
  throw new Error("Expected ECS protection in gaming preset");
}
// Old saved fields must neither generate exceptions nor survive normalization.
const retiredGameSettings = {
  gameDirectEnabled: true,
  gameDirectProcessNames: "test-game.exe, accelerator-service.exe",
  gameDirectProcessPaths: "C:\\Games With Spaces\\Game\\game.exe",
  gameDirectDnsDomains: "game.example, launcher.example",
};
api.updateSettings({
  ...retiredGameSettings,
  sniff: false,
  ntpRouteMode: "direct",
});
directGamingConfig = api.buildConfig();
const directRules = directGamingConfig.route.rules;
if (JSON.stringify(directGamingConfig).includes("test-game.exe") || JSON.stringify(directGamingConfig).includes("game.example")) {
  throw new Error("Expected retired game exception fields to have no routing or DNS effect");
}
const normalizedGamingState = api.normalizeState(api.getState());
if (Object.keys(retiredGameSettings).some((key) => key in normalizedGamingState.settings)) {
  throw new Error("Expected saved-state normalization to drop retired gaming settings");
}
const sniffIndex = directRules.findIndex((rule) => rule.action === "sniff");
const stunIndex = directRules.findIndex((rule) => rule.action === "route" && rule.outbound === "DNS-PROXY" && rule.protocol?.includes?.("stun"));
const ntpIndex = directRules.findIndex((rule) => rule.rules?.some((nested) => nested.protocol === "ntp"));
const ordinaryDirectIndex = directRules.findIndex((rule) => rule.outbound === "DIRECT" && (rule.ip_is_private || rule.clash_mode || rule.rule_set));
if (sniffIndex < 0 || stunIndex <= sniffIndex || ntpIndex <= stunIndex || ordinaryDirectIndex <= stunIndex ||
    !directRules[sniffIndex].sniffer.includes("dtls") || !directRules[stunIndex].protocol.includes("dtls")) {
  throw new Error("Expected mandatory STUN/DTLS sniffing and proxy before NTP/private/mode/user direct routing");
}
api.updateSettings({ stunPorts: "" });
if (api.buildConfig().route.rules.some((rule) => rule.rules?.some((nested) => nested.port?.includes?.(10000)))) {
  throw new Error("Expected blank STUN ports to disable broad port heuristics");
}
api.applyDnsPreset("gaming_direct");
const customDirectPreset = api.saveCurrentDnsPreset("Test gaming 2.0 preset");
const customDirectPortable = api.portableDnsPreset(customDirectPreset.id);
if (Object.keys(retiredGameSettings).some((key) => key in customDirectPortable.settings)) {
  throw new Error("Expected exported presets to omit retired gaming settings");
}
api.applyDnsPreset("strict");
api.importDnsPresetPayload({ schema: "singbox-webconfig-dns-preset", version: 1, preset: {
  ...customDirectPortable, id: "test-direct-roundtrip", settings: { ...customDirectPortable.settings, ...retiredGameSettings },
} });
api.applyDnsPreset("test-direct-roundtrip");
if (api.getState().settings.stunMode !== "proxy" || !api.getState().settings.failClosed || !api.getState().settings.dnsRemoveClientSubnet ||
    Object.keys(retiredGameSettings).some((key) => key in api.getState().settings) ||
    Object.keys(retiredGameSettings).some((key) => key in api.portableDnsPreset("test-direct-roundtrip").settings)) {
  throw new Error("Expected protection settings to roundtrip while retired exceptions are discarded");
}
api.applyDnsPreset("gaming_direct");
await writeFile(new URL("./.codex-tasks/20260706-singbox-114-support/raw/gaming-direct-config.json", import.meta.url), JSON.stringify(api.buildConfig(), null, 2));
api.updateSettings({ finalOutbound: "missing-protected-exit" });
if (api.buildConfig().route.final || api.buildConfig().route.rules.at(-1).action !== "reject") {
  throw new Error("Expected missing protected exit to reject instead of silently turning DIRECT");
}
await writeFile(new URL("./.codex-tasks/20260706-singbox-114-support/raw/gaming-direct-missing-exit.json", import.meta.url), JSON.stringify(api.buildConfig(), null, 2));
api.replaceGroups([
  ...api.getState().groups.filter((group) => group.tag !== "DNS-PROXY"),
  { tag: "nested-direct-test", type: "selector", members: ["DIRECT"], enabled: true },
  { tag: "DNS-PROXY", type: "selector", members: ["nested-direct-test"], default: "nested-direct-test", enabled: true },
]);
api.applyDnsPreset("gaming_direct");
const cleanedDnsGroup = api.buildConfig().outbounds.find((outbound) => outbound.tag === "DNS-PROXY");
if (cleanedDnsGroup?.outbounds.includes("nested-direct-test") || cleanedDnsGroup?.default === "nested-direct-test") {
  throw new Error("Expected preset to remove nested DIRECT paths and repair default DNS selection");
}
// sing-box only resolves outbound references at start (`check` passes), so an
// empty group must also vanish from every group that lists it, transitively.
const danglingOutboundRefs = (config) => {
  const tags = new Set(config.outbounds.map((outbound) => outbound.tag));
  const refs = [
    ...config.outbounds.flatMap((outbound) => [...(outbound.outbounds || []), ...(outbound.detour ? [outbound.detour] : [])].map((tag) => [`outbound ${outbound.tag}`, tag])),
    ...config.route.rules.filter((rule) => rule.outbound).map((rule) => ["route rule", rule.outbound]),
    ...(config.route.final ? [["route.final", config.route.final]] : []),
    ...(config.dns?.servers || []).filter((server) => server.detour).map((server) => [`dns ${server.tag}`, server.detour]),
    ...(config.http_clients || []).filter((client) => client.detour).map((client) => [`http_client ${client.tag}`, client.detour]),
    ...(config.ntp?.detour ? [["ntp", config.ntp.detour]] : []),
  ];
  return refs.filter(([, tag]) => !tags.has(tag)).map(([from, tag]) => `${from} -> ${tag}`);
};
const failClosedNode = api.getState().nodes.find((node) => node.type !== "shadowtls").tag;
api.replaceGroups([
  ...api.getState().groups,
  { tag: "emptied", type: "selector", members: ["gone-node"], allowDirectFallback: true, enabled: true },
  { tag: "only-emptied", type: "selector", members: ["emptied"], allowDirectFallback: true, enabled: true },
  { tag: "mixed-parent", type: "selector", members: ["emptied", "only-emptied", failClosedNode], default: "emptied", enabled: true },
]);
api.updateSettings({ finalOutbound: "only-emptied" });
const prunedConfig = api.buildConfig();
const prunedParent = prunedConfig.outbounds.find((outbound) => outbound.tag === "mixed-parent");
if (prunedConfig.outbounds.some((outbound) => ["emptied", "only-emptied"].includes(outbound.tag)) ||
    JSON.stringify(prunedParent?.outbounds) !== JSON.stringify([failClosedNode]) || "default" in prunedParent) {
  throw new Error(`Expected empty groups to be pruned transitively from parent groups: ${JSON.stringify(prunedParent)}`);
}
if (prunedConfig.route.final || prunedConfig.route.rules.at(-1).action !== "reject") {
  throw new Error("Expected a final outbound that pruned to nothing to reject instead of turning DIRECT");
}
for (const config of [prunedConfig, directGamingConfig]) {
  const dangling = danglingOutboundRefs(config);
  if (dangling.length) throw new Error(`Expected every outbound reference to resolve: ${dangling.join(", ")}`);
}
const prunedWarnings = api.validateConfig(prunedConfig);
if (!prunedWarnings.some((warning) => warning.includes("分流组 emptied 没有可用成员")) ||
    !prunedWarnings.some((warning) => warning.includes("分流组 mixed-parent 引用了不存在的成员 only-emptied"))) {
  throw new Error(`Expected warnings for pruned groups and members: ${prunedWarnings.join(" | ")}`);
}
api.replaceGroups([{ tag: "empty-protected", type: "selector", members: [], allowDirectFallback: true, enabled: true }]);
if (api.buildConfig().outbounds.some((outbound) => outbound.tag === "empty-protected")) {
  throw new Error("Expected fail-closed empty groups not to acquire DIRECT fallback");
}
const gamingPresetHtml = api.renderDns();
if (!gamingPresetHtml.includes("游戏优化2.0")) throw new Error("Expected renamed gaming preset in UI");
for (const marker of ["游戏与加速器直连例外", ...Object.keys(retiredGameSettings)]) {
  if (gamingPresetHtml.includes(marker)) throw new Error(`Unexpected retired gaming UI: ${marker}`);
}
api.updateSettings(beforeDirectPreset.settings);
api.replaceGroups(beforeDirectPreset.groups);

await writeFile(convertedConfigUrl, `${JSON.stringify(converted, null, 2)}\n`);

// Subscription fetches replace only their associated folder, including after reload.
const outsideNodes = JSON.stringify(api.getState().nodes);
documentStub.getElementById("subscriptionNameInput").value = "Test Airport";
documentStub.getElementById("subscriptionUrlInput").value = "https://example.com/sub";
let subscriptionBody = "trojan://pass@one.example:443#Sub-One\ntrojan://pass@old.example:443#Sub-Old";
context.fetch = async () => ({ ok: true, text: async () => subscriptionBody });
await api.fetchSubscriptionFromInputs();
let subscriptionState = api.getState();
const subscription = subscriptionState.subscriptions.find((sub) => sub.url === "https://example.com/sub");
const subscriptionFolder = subscriptionState.nodeFolders.find((folder) => folder.id === subscription?.folderId);
if (subscriptionFolder?.name !== "Test Airport" || subscriptionState.nodes.filter((node) => node.folderId === subscriptionFolder.id).length !== 2) {
  throw new Error("Expected first fetch to save a subscription and create its named folder");
}
const firstNode = subscriptionState.nodes.find((node) => node.subscriptionTag === "Sub-One");
subscriptionBody = "trojan://newpass@new.example:443#Sub-One\ntrojan://pass@two.example:443#Sub-Two";
await api.fetchSubscriptionById(subscription.id);
subscriptionState = api.getState();
const refreshedNodes = subscriptionState.nodes.filter((node) => node.folderId === subscriptionFolder.id);
if (refreshedNodes.length !== 2 || refreshedNodes.some((node) => node.tag === "Sub-Old") ||
    !refreshedNodes.some((node) => node.id === firstNode.id && node.server === "new.example" && node.password === "newpass")) {
  throw new Error("Expected refresh to replace stale nodes and update retained nodes without duplication");
}
if (JSON.stringify(subscriptionState.nodes.filter((node) => node.folderId !== subscriptionFolder.id)) !== outsideNodes) {
  throw new Error("Expected subscription refresh to preserve nodes outside its folder");
}
const beforeFailedFetch = JSON.stringify(subscriptionState);
subscriptionBody = "<html>Invalid subscription</html>";
await api.fetchSubscriptionById(subscription.id);
if (JSON.stringify(api.getState()) !== beforeFailedFetch) throw new Error("Invalid subscription erased existing state");
context.fetch = async () => { throw new Error("Network failure"); };
await api.fetchSubscriptionById(subscription.id);
if (JSON.stringify(api.getState()) !== beforeFailedFetch) throw new Error("Failed fetch erased existing state");

context.fetch = async () => ({ ok: true, text: async () => "trojan://pass@other.example:443#Sub-One" });
documentStub.getElementById("subscriptionUrlInput").value = "https://example.com/other-sub";
await api.fetchSubscriptionFromInputs();
const otherSubscription = api.getState().subscriptions.find((sub) => sub.url === "https://example.com/other-sub");
if (otherSubscription.folderId === subscription.folderId) throw new Error("Same-name subscriptions must have separate folders");

runApp();
const reloadedApi = context.window.__SINGBOX_WEBCONFIG_TEST_API__;
await reloadedApi.fetchSubscriptionById(subscription.id);
const reloadedState = reloadedApi.getState();
if (reloadedState.nodeFolders.length !== subscriptionState.nodeFolders.length + 1 ||
    reloadedState.nodes.filter((node) => node.folderId === subscription.folderId).length !== 1 ||
    reloadedState.nodes.filter((node) => node.folderId === otherSubscription.folderId).length !== 1) {
  throw new Error("Expected persisted subscription folder association to survive reload and isolate refreshes");
}

// Optional self-hosted subscription proxy wraps the subscription URL.
const proxyTarget = "https://example.com/sub?token=a&b=1";
const proxyCases = [
  ["", proxyTarget],
  ["https://proxy.example/", `https://proxy.example/?url=${encodeURIComponent(proxyTarget)}`],
  ["https://proxy.example/?key=k", `https://proxy.example/?key=k&url=${encodeURIComponent(proxyTarget)}`],
  ["https://proxy.example/?key=k&", `https://proxy.example/?key=k&url=${encodeURIComponent(proxyTarget)}`],
  ["https://proxy.example/raw/{url}", `https://proxy.example/raw/${encodeURIComponent(proxyTarget)}`],
];
for (const [proxy, expected] of proxyCases) {
  reloadedApi.setSubscriptionProxy(proxy);
  if (reloadedApi.subscriptionFetchUrl(proxyTarget) !== expected) throw new Error(`Unexpected proxied subscription URL for "${proxy}"`);
}
reloadedApi.setSubscriptionProxy("https://proxy.example/?key=k");
let proxiedFetchUrl = "";
context.fetch = async (url) => {
  proxiedFetchUrl = url;
  return { ok: true, text: async () => "trojan://pass@proxied.example:443#Sub-One" };
};
await reloadedApi.fetchSubscriptionById(subscription.id);
if (proxiedFetchUrl !== `https://proxy.example/?key=k&url=${encodeURIComponent(subscription.url)}` ||
    !reloadedApi.getState().nodes.some((node) => node.server === "proxied.example")) {
  throw new Error("Expected subscription fetch to go through the configured proxy");
}
if (reloadedApi.normalizeState({ subscriptionProxy: 42 }).subscriptionProxy !== "") throw new Error("Expected invalid subscriptionProxy to normalize to empty");
reloadedApi.setSubscriptionProxy("");

// Sub-Store sync: list subscriptions, pull sing-box JSON, diff by node name, keep local settings.
{
  const base = "http://127.0.0.1:3002/secret-path";
  // The address copied from Sub-Store's backend page is a frontend link carrying ?api=<backend>.
  reloadedApi.setSubStoreBackend(`http://127.0.0.1:3002/?api=${encodeURIComponent(base)}`);
  reloadedApi.setSubscriptionProxy("https://proxy.example/?key=k");
  context.fetch = async (url) => ({
    ok: true,
    json: async () => ({ data: url.endsWith("/api/subs") ? [{ name: "airport-a", displayName: "机场 A" }] : [{ name: "all nodes" }] }),
  });
  await reloadedApi.loadSubStoreCatalog();
  const catalog = reloadedApi.getSubStoreCatalog();
  if (JSON.stringify(catalog) !== JSON.stringify([
    { kind: "sub", name: "airport-a", displayName: "机场 A" },
    { kind: "collection", name: "all nodes", displayName: "all nodes" },
  ])) throw new Error(`Unexpected Sub-Store catalog: ${JSON.stringify(catalog)}`);
  reloadedApi.addSubStoreSubscriptions(catalog);
  reloadedApi.setSubStoreBackend(`${base}/`);
  reloadedApi.addSubStoreSubscriptions(catalog);
  const subStoreSubs = reloadedApi.getState().subscriptions.filter((sub) => sub.source === "substore");
  if (JSON.stringify(subStoreSubs.map((sub) => sub.url)) !== JSON.stringify([`${base}/download/airport-a/sing-box`, `${base}/download/collection/all%20nodes/sing-box`])) {
    throw new Error("Expected Sub-Store subscriptions to use sing-box download URLs once each");
  }
  const airportSub = subStoreSubs[0];
  // Leave only the Sub-Store subscription for update-all.
  const otherSubs = reloadedApi.getState().subscriptions.filter((sub) => sub.id !== airportSub.id);
  for (const sub of otherSubs) reloadedApi.deleteSubscription(sub.id);
  if (reloadedApi.getState().subscriptions.length !== 1) throw new Error("Expected only the Sub-Store subscription to remain");

  const trojan = (tag, server) => ({ type: "trojan", tag, server, server_port: 443, password: "p", tls: { enabled: true, server_name: server } });
  let outbounds = [trojan("HK 01", "hk1.example"), trojan("HK 02", "hk2.example"), trojan("US 01", "us1.example")];
  const fetchedUrls = [];
  context.fetch = async (url) => {
    fetchedUrls.push(url);
    return { ok: true, text: async () => JSON.stringify({ outbounds }) };
  };
  await reloadedApi.fetchSubscriptionById(airportSub.id);
  if (fetchedUrls[0] !== airportSub.url) throw new Error("Expected Sub-Store fetches to bypass the subscription proxy");
  let report = reloadedApi.getLastSyncReport().results[0];
  let folderNodes = () => reloadedApi.getState().nodes.filter((node) => node.source === "Sub-Store/机场 A");
  if (!report.ok || JSON.stringify(report.diff.added) !== '["HK-01","HK-02","US-01"]' || folderNodes().some((node) => !node.pendingAssign)) {
    throw new Error(`Expected first Sub-Store pull to add pending nodes: ${JSON.stringify(report)}`);
  }

  const groups = reloadedApi.getState().groups;
  reloadedApi.replaceGroups([...groups, { tag: "HK", type: "selector", members: [] }]);
  const hkGroup = reloadedApi.getState().groups.find((group) => group.tag === "HK");
  const hk1 = folderNodes().find((node) => node.tag === "HK-01");
  const hk2 = folderNodes().find((node) => node.tag === "HK-02");
  if (reloadedApi.assignNodesToGroup([hk1.id, hk2.id], hkGroup.id) !== 2) throw new Error("Expected two nodes assigned");
  reloadedApi.updateNode(hk1.id, { detour: "HK-02", domainStrategy: "ipv4_only" });

  // Second pull: HK 01 changes server, HK 02 unchanged, US 01 removed, JP 01 added.
  outbounds = [trojan("HK 01", "hk1-new.example"), trojan("HK 02", "hk2.example"), trojan("JP 01", "jp1.example")];
  await reloadedApi.updateAllSubscriptions();
  report = reloadedApi.getLastSyncReport().results.find((item) => item.name === "机场 A");
  if (JSON.stringify(report.diff) !== JSON.stringify({ added: ["JP-01"], changed: ["HK-01"], removed: ["US-01"], affectedRules: [] })) {
    throw new Error(`Unexpected Sub-Store diff: ${JSON.stringify(report.diff)}`);
  }
  const after = reloadedApi.getState();
  const hk1After = after.nodes.find((node) => node.id === hk1.id);
  if (hk1After?.server !== "hk1-new.example" || hk1After.pendingAssign) throw new Error("Expected changed node to update in place and stay assigned");
  if (hk1After.detour !== "HK-02" || hk1After.domainStrategy !== "ipv4_only") {
    throw new Error("Expected refresh to keep workshop-side node settings");
  }
  if (JSON.stringify(after.groups.find((group) => group.tag === "HK").members) !== '["HK-01","HK-02"]') throw new Error("Expected group membership to survive refresh");
  if (after.nodes.some((node) => node.tag === "US-01") || !after.nodes.find((node) => node.tag === "JP-01")?.pendingAssign) {
    throw new Error("Expected removed node deleted and new node pending");
  }

  // A failed pull reports the error and keeps the folder untouched.
  const beforeFailure = JSON.stringify(reloadedApi.getState());
  context.fetch = async () => { throw new TypeError("Failed to fetch"); };
  await reloadedApi.updateAllSubscriptions();
  report = reloadedApi.getLastSyncReport().results.find((item) => item.name === "机场 A");
  if (report.ok || !report.error.includes("Sub-Store") || JSON.stringify(reloadedApi.getState()) !== beforeFailure) {
    throw new Error("Expected failed Sub-Store pull to report and keep nodes");
  }
  reloadedApi.updateNode(hk1.id, { detour: "", domainStrategy: "" });
  reloadedApi.setSubscriptionProxy("");

  // First Sub-Store pull adopts a same-name folder of hand-pasted nodes and matches them by name.
  const trojanB = (tag, server) => ({ type: "trojan", tag, server, server_port: 443, password: "p", tls: { enabled: true, server_name: server } });
  reloadedApi.importText(JSON.stringify({ outbounds: [trojanB("B 01", "b1.example"), trojanB("B 02", "b2.example")] }), "paste");
  const manualFolderId = reloadedApi.addNodeFolder("机场 B");
  const manualB1 = reloadedApi.getState().nodes.find((node) => node.tag === "B-01");
  const manualB2 = reloadedApi.getState().nodes.find((node) => node.tag === "B-02");
  if (!manualB1 || !manualB2 || manualB1.subscriptionTag) throw new Error("Expected hand-pasted nodes without subscriptionTag");
  reloadedApi.updateNode(manualB1.id, { folderId: manualFolderId });
  reloadedApi.updateNode(manualB2.id, { folderId: manualFolderId });
  reloadedApi.replaceGroups(reloadedApi.getState().groups.map((group) => group.tag === "HK" ? { ...group, members: [...group.members, "B-01"] } : group));
  reloadedApi.addSubStoreSubscriptions([{ kind: "sub", name: "airport-b", displayName: "机场 B" }]);
  const subB = reloadedApi.getState().subscriptions.find((sub) => sub.name === "机场 B");
  context.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ outbounds: [trojanB("B 01", "b1-new.example"), trojanB("B 03", "b3.example")] }) });
  await reloadedApi.fetchSubscriptionById(subB.id);
  report = reloadedApi.getLastSyncReport().results[0];
  const stateB = reloadedApi.getState();
  if (stateB.nodeFolders.filter((folder) => folder.name === "机场 B").length !== 1) throw new Error("Expected Sub-Store pull to reuse the same-name folder");
  if (stateB.subscriptions.find((sub) => sub.id === subB.id).folderId !== manualFolderId) throw new Error("Expected subscription to own the adopted folder");
  if (JSON.stringify(report.diff) !== JSON.stringify({ added: ["B-03"], changed: ["B-01"], removed: ["B-02"], affectedRules: [] })) {
    throw new Error(`Unexpected adopted-folder diff: ${JSON.stringify(report.diff)}`);
  }
  const b1After = stateB.nodes.find((node) => node.id === manualB1.id);
  if (b1After?.server !== "b1-new.example" || b1After.pendingAssign || b1After.subscriptionTag !== "B 01") {
    throw new Error("Expected hand-pasted node to be updated in place and linked to the subscription");
  }
  if (!stateB.groups.find((group) => group.tag === "HK").members.includes("B-01")) throw new Error("Expected adopted node to keep group membership");
  reloadedApi.deleteSubscription(subB.id);
  reloadedApi.deleteSelectedNodes(stateB.nodes.filter((node) => node.folderId === manualFolderId).map((node) => node.id));

  // Adding a Sub-Store subscription named like a direct one switches that one over and keeps its folder.
  context.fetch = async () => ({ ok: true, text: async () => "trojan://p@c1.example:443#C 01" });
  documentStub.getElementById("subscriptionNameInput").value = "机场 C";
  documentStub.getElementById("subscriptionUrlInput").value = "https://example.com/airport-c";
  await reloadedApi.fetchSubscriptionFromInputs();
  const directC = reloadedApi.getState().subscriptions.find((sub) => sub.url === "https://example.com/airport-c");
  const subCount = reloadedApi.getState().subscriptions.length;
  reloadedApi.addSubStoreSubscriptions([{ kind: "sub", name: "airport-c", displayName: "机场 C" }]);
  const convertedC = reloadedApi.getState().subscriptions.find((sub) => sub.id === directC.id);
  if (reloadedApi.getState().subscriptions.length !== subCount || convertedC.source !== "substore" ||
      convertedC.url !== `${base}/download/airport-c/sing-box` || convertedC.folderId !== directC.folderId) {
    throw new Error("Expected same-name direct subscription to switch to Sub-Store in place");
  }
  context.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ outbounds: [trojanB("C 01", "c1-new.example")] }) });
  await reloadedApi.fetchSubscriptionById(directC.id);
  report = reloadedApi.getLastSyncReport().results[0];
  if (JSON.stringify(report.diff) !== JSON.stringify({ added: [], changed: ["C-01"], removed: [], affectedRules: [] }) ||
      reloadedApi.getState().nodeFolders.filter((folder) => folder.name === "机场 C").length !== 1) {
    throw new Error(`Expected converted subscription to update its existing folder: ${JSON.stringify(report.diff)}`);
  }
  const folderC = convertedC.folderId;
  reloadedApi.deleteSubscription(directC.id);
  reloadedApi.deleteSelectedNodes(reloadedApi.getState().nodes.filter((node) => node.folderId === folderC).map((node) => node.id));

  // Sub-Store emits ShadowTLS as a shadowsocks outbound chained to a separate shadowtls outbound.
  reloadedApi.addSubStoreSubscriptions([{ kind: "sub", name: "airport-stls", displayName: "机场 STLS" }]);
  const subStls = reloadedApi.getState().subscriptions.find((sub) => sub.name === "机场 STLS");
  const stlsPair = [
    { tag: "🇼🇸 台湾家宽_01 | 直连× 0.5", type: "shadowsocks", method: "2022-blake3-aes-256-gcm", password: "ss-pass", detour: "🇼🇸 台湾家宽_01 | 直连× 0.5_shadowtls" },
    { tag: "🇼🇸 台湾家宽_01 | 直连× 0.5_shadowtls", type: "shadowtls", server: "tw.example", server_port: 8443, version: 3, password: "stls-pass", tls: { enabled: true, server_name: "www.php.net" } },
  ];
  // Older imports dropped the shadowtls half and saved the raw detour; a refresh must repair it.
  context.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ outbounds: [stlsPair[0]] }) });
  await reloadedApi.fetchSubscriptionById(subStls.id);
  context.fetch = async () => ({ ok: true, text: async () => JSON.stringify({ outbounds: stlsPair }) });
  await reloadedApi.fetchSubscriptionById(subStls.id);
  const stlsNodes = reloadedApi.getState().nodes.filter((node) => node.folderId === reloadedApi.getState().subscriptions.find((sub) => sub.id === subStls.id).folderId);
  const ssNode = stlsNodes.find((node) => node.type === "shadowsocks");
  const stlsNode = stlsNodes.find((node) => node.type === "shadowtls");
  if (!ssNode || !stlsNode || ssNode.detour !== stlsNode.tag) throw new Error(`Expected shadowsocks node chained to imported shadowtls node: ${JSON.stringify(stlsNodes.map((node) => [node.tag, node.type, node.detour]))}`);
  if (stlsNode.pendingAssign || !ssNode.pendingAssign) throw new Error("Expected only the shadowsocks half to wait for group assignment");
  const stlsConfig = reloadedApi.buildConfig();
  const stlsOutbound = stlsConfig.outbounds.find((item) => item.tag === stlsNode.tag);
  if (stlsOutbound?.type !== "shadowtls" || stlsOutbound.version !== 3 || stlsOutbound.password !== "stls-pass" ||
      stlsOutbound.server !== "tw.example" || stlsOutbound.server_port !== 8443 || stlsOutbound.tls?.server_name !== "www.php.net") {
    throw new Error(`Unexpected shadowtls outbound: ${JSON.stringify(stlsOutbound)}`);
  }
  if (stlsConfig.outbounds.find((item) => item.tag === ssNode.tag)?.detour !== stlsNode.tag) throw new Error("Expected shadowsocks outbound detour to the shadowtls outbound");
  if (stlsConfig.outbounds.some((item) => Array.isArray(item.outbounds) && item.outbounds.includes(stlsNode.tag))) {
    throw new Error("Expected shadowtls transport node to stay out of groups");
  }
  if (reloadedApi.validateConfig(stlsConfig).some((warning) => warning.includes("链式上游"))) throw new Error("Expected no chain warnings for ShadowTLS pair");
  const stlsFolder = reloadedApi.getState().subscriptions.find((sub) => sub.id === subStls.id).folderId;
  reloadedApi.deleteSubscription(subStls.id);
  reloadedApi.deleteSelectedNodes(reloadedApi.getState().nodes.filter((node) => node.folderId === stlsFolder).map((node) => node.id));
}

// mihomo writes ShadowTLS as an ss plugin; it becomes a shadowsocks -> shadowtls chain.
{
  reloadedApi.importText(`proxies:
  - name: SS STLS
    type: ss
    server: stls.example.com
    port: 443
    cipher: 2022-blake3-aes-128-gcm
    password: ss-pass
    client-fingerprint: chrome
    plugin: shadow-tls
    plugin-opts:
      host: cloud.tencent.com
      password: stls-pass
      version: 3
`, "shadowtls.yaml");
  const config = reloadedApi.buildConfig();
  const ss = config.outbounds.find((item) => item.tag === "SS-STLS");
  const stls = config.outbounds.find((item) => item.tag === ss?.detour);
  if (stls?.type !== "shadowtls" || stls.server !== "stls.example.com" || stls.version !== 3 || stls.password !== "stls-pass" ||
      stls.tls?.server_name !== "cloud.tencent.com" || stls.tls?.utls?.fingerprint !== "chrome") {
    throw new Error(`Expected mihomo shadow-tls plugin to become a shadowtls outbound: ${JSON.stringify({ ss, stls })}`);
  }
  reloadedApi.deleteSelectedNodes(reloadedApi.getState().nodes.filter((node) => ["SS-STLS", ss.detour].includes(node.tag)).map((node) => node.id));
}

// Starting on the subscriptions tab must not touch state declared later in app.js.
{
  const key = "singbox-webconfig-state-v1";
  const saved = localStore.get(key);
  const parsed = JSON.parse(saved);
  localStore.set(key, JSON.stringify({ ...parsed, ui: { ...parsed.ui, currentView: "subscriptions" } }));
  runApp();
  const subscriptionsPanel = panels.find((panel) => panel.dataset.panel === "subscriptions");
  if (!String(subscriptionsPanel?.innerHTML || "").includes("Sub-Store")) throw new Error("Expected subscriptions tab to render on startup");
  localStore.set(key, saved);
}

// The Cloudflare Worker proxy enforces key/origin/host checks and adds CORS headers.
{
  const { default: worker } = await import("./cors-proxy/worker.mjs");
  const originalFetch = globalThis.fetch;
  let upstreamRequest = null;
  globalThis.fetch = async (url, init) => {
    upstreamRequest = { url, init };
    return new Response("vless-body", { status: 200, headers: { "Content-Type": "text/plain", "Subscription-Userinfo": "upload=1", "Set-Cookie": "x=1" } });
  };
  try {
    const env = { ACCESS_KEY: "secret", ALLOWED_ORIGINS: "null,https://ui.example", ALLOWED_HOSTS: "airport.example" };
    const call = (query, origin = "null", method = "GET") =>
      worker.fetch(new Request(`https://proxy.example/?${query}`, { method, headers: { Origin: origin, "User-Agent": "Browser/1" } }), env);
    const target = encodeURIComponent("https://sub.airport.example/api?token=t");

    const ok = await call(`key=secret&url=${target}&ua=clash.meta`);
    if (ok.status !== 200 || (await ok.text()) !== "vless-body" ||
        ok.headers.get("Access-Control-Allow-Origin") !== "null" ||
        ok.headers.get("Subscription-Userinfo") !== "upload=1" || ok.headers.get("Set-Cookie") ||
        upstreamRequest.url !== "https://sub.airport.example/api?token=t" ||
        upstreamRequest.init.headers["User-Agent"] !== "clash.meta") {
      throw new Error("Expected worker to proxy allowed subscription requests with CORS headers");
    }
    upstreamRequest = null;
    const statuses = [
      (await call(`key=wrong&url=${target}`)).status,
      (await call(`key=secret&url=${target}`, "https://evil.example")).status,
      (await call(`key=secret&url=${encodeURIComponent("https://evil.example/sub")}`)).status,
      (await call(`key=secret&url=${encodeURIComponent("file:///etc/passwd")}`)).status,
      (await call("key=secret")).status,
      (await call(`key=secret&url=${target}`, "null", "POST")).status,
    ];
    if (JSON.stringify(statuses) !== JSON.stringify([401, 403, 403, 400, 400, 405]) || upstreamRequest) {
      throw new Error(`Expected worker to reject disallowed requests, got ${statuses.join(",")}`);
    }
    const preflight = await call("", "https://ui.example", "OPTIONS");
    if (preflight.status !== 204 || preflight.headers.get("Access-Control-Allow-Origin") !== "https://ui.example") {
      throw new Error("Expected worker to answer CORS preflight for allowed origins");
    }
    const open = await worker.fetch(new Request(`https://proxy.example/?url=${target}`, { headers: { "User-Agent": "Browser/1" } }), {});
    if (open.status !== 200 || open.headers.get("Access-Control-Allow-Origin") !== "*" || upstreamRequest.init.headers["User-Agent"] !== "Browser/1") {
      throw new Error("Expected worker without env restrictions to allow any origin and forward the browser User-Agent");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
}

reloadedApi.importText([
  "vless://44444444-4444-4444-4444-444444444444@reality.example.com:443?encryption=none&flow=xtls-rprx-vision&security=reality&sni=www.microsoft.com&fp=firefox&pbk=Z84J2IelR9ch3k8VtlVhhs5ycBUlXA7wHBWcBrjqnAw&sid=6ba85179e30d4fc2&spx=%2F&type=tcp#Reality Link",
  "vless://66666666-6666-6666-6666-666666666666@udp443.example.com:443?flow=xtls-rprx-vision-udp443&security=reality&sni=www.apple.com&pbk=Key443#Reality UDP443",
].join("\n"), "reality-links.txt");
reloadedApi.importText(`proxies:
  - name: Reality YAML NoFp
    type: vless
    server: yaml-reality.example.com
    port: 443
    uuid: 55555555-5555-5555-5555-555555555555
    network: tcp
    tls: true
    flow: xtls-rprx-vision
    servername: www.apple.com
    reality-opts:
      public-key: YamlPublicKey
      short-id: 0123abcd
  - name: Reality YAML QuotedSid
    type: vless
    server: yaml-reality2.example.com
    port: 443
    uuid: 55555555-5555-5555-5555-555555555555
    tls: true
    servername: www.apple.com
    reality-opts:
      public-key: YamlPublicKey
      short-id: '06'
  - name: Reality YAML BareSid
    type: vless
    server: yaml-reality3.example.com
    port: 443
    uuid: 55555555-5555-5555-5555-555555555555
    tls: true
    servername: www.apple.com
    reality-opts: { public-key: YamlPublicKey, short-id: 06 }
`, "reality.yaml");
const realityOutbounds = new Map(reloadedApi.buildConfig().outbounds.map((item) => [item.tag, item]));
const realityLink = realityOutbounds.get("Reality-Link");
if (realityLink?.flow !== "xtls-rprx-vision" ||
    realityLink.tls?.server_name !== "www.microsoft.com" ||
    realityLink.tls?.utls?.fingerprint !== "firefox" ||
    realityLink.tls?.reality?.enabled !== true ||
    realityLink.tls.reality.public_key !== "Z84J2IelR9ch3k8VtlVhhs5ycBUlXA7wHBWcBrjqnAw" ||
    realityLink.tls.reality.short_id !== "6ba85179e30d4fc2") {
  throw new Error(`Expected vless:// Reality link to keep pbk/sid/fp/flow: ${JSON.stringify(realityLink)}`);
}
if (realityOutbounds.get("Reality-UDP443")?.flow !== "xtls-rprx-vision") {
  throw new Error("Expected xtls-rprx-vision-udp443 to normalize to sing-box xtls-rprx-vision");
}
const realityYaml = realityOutbounds.get("Reality-YAML-NoFp");
if (realityYaml?.tls?.utls?.enabled !== true || realityYaml.tls.utls.fingerprint !== "chrome" || realityYaml.tls.reality?.short_id !== "0123abcd") {
  throw new Error("Expected mihomo Reality node without client-fingerprint to fall back to chrome uTLS and keep short-id");
}
for (const tag of ["Reality-YAML-QuotedSid", "Reality-YAML-BareSid"]) {
  const shortId = realityOutbounds.get(tag)?.tls?.reality?.short_id;
  if (shortId !== "06") throw new Error(`Expected mihomo short-id 06 to keep its leading zero for ${tag}, got ${JSON.stringify(shortId)}`);
}
reloadedApi.importText(`proxies:
  - { name: Reality YAML OddSid, type: vless, server: odd.example.com, port: 443, uuid: 55555555-5555-5555-5555-555555555555, tls: true, servername: www.apple.com, reality-opts: { public-key: YamlPublicKey, short-id: '6' } }
`, "reality-odd.yaml");
const oddSidWarnings = reloadedApi.validateConfig(reloadedApi.buildConfig());
if (!oddSidWarnings.some((warning) => warning.includes("Reality-YAML-OddSid") && warning.includes("short_id"))) {
  throw new Error("Expected an odd-length Reality short_id to produce a warning");
}
if (oddSidWarnings.some((warning) => warning.includes("Reality-YAML-QuotedSid") && warning.includes("short_id"))) {
  throw new Error("Expected a valid Reality short_id not to warn");
}
reloadedApi.deleteNode(reloadedApi.getState().nodes.find((node) => node.tag === "Reality-YAML-OddSid").id);
reloadedApi.importText(JSON.stringify({ outbounds: [{ ...realityLink, tag: "Reality JSON" }] }), "reality.json");
const realityJson = reloadedApi.buildConfig().outbounds.find((item) => item.tag === "Reality-JSON");
if (JSON.stringify(realityJson?.tls) !== JSON.stringify(realityLink.tls)) {
  throw new Error("Expected sing-box JSON import to round-trip Reality TLS settings");
}
const realityNode = reloadedApi.getState().nodes.find((node) => node.tag === "Reality-Link");
const realityWarnings = reloadedApi.validateConfig(reloadedApi.buildConfig());
if (realityWarnings.some((warning) => warning.includes("Reality-Link"))) {
  throw new Error(`Expected a complete Reality node to pass validation: ${realityWarnings.join(" | ")}`);
}
if (!realityNode?.realityEnabled) throw new Error("Expected Reality fields to persist on the imported node");

const groupsBeforeDelete = reloadedApi.getState().groups;
const nodeIdByTag = (tag) => reloadedApi.getState().nodes.find((node) => node.tag === tag)?.id;
if (reloadedApi.getState().nodes.find((node) => node.tag === "HK-SS")?.detour !== "SG-Trojan") {
  throw new Error("Expected HK-SS to chain through SG-Trojan before deletion test");
}
reloadedApi.replaceGroups([
  ...groupsBeforeDelete,
  { tag: "PICKED", type: "selector", members: ["Reality-Link", "Reality-UDP443", "Reality-JSON", "SG-Trojan"], default: "Reality-Link" },
]);
reloadedApi.deleteNode(nodeIdByTag("Reality-Link"));
reloadedApi.deleteSelectedNodes([nodeIdByTag("Reality-UDP443"), nodeIdByTag("SG-Trojan")]);
const pickedGroup = reloadedApi.getState().groups.find((group) => group.tag === "PICKED");
if (JSON.stringify(pickedGroup.members) !== JSON.stringify(["Reality-JSON"]) || pickedGroup.default !== "") {
  throw new Error(`Expected deleted nodes to be unchecked from group members/default: ${JSON.stringify(pickedGroup)}`);
}
if (reloadedApi.getState().nodes.find((node) => node.tag === "HK-SS")?.detour !== "") {
  throw new Error("Expected deleting a chain upstream node to reset dependent detour");
}
if (reloadedApi.validateConfig(reloadedApi.buildConfig()).some((warning) => warning.includes("不存在的成员") || warning.includes("链式上游"))) {
  throw new Error("Expected no dangling group/chain warnings after deleting nodes");
}

reloadedApi.importText(`proxies:
  - name: V6 Only
    type: trojan
    server: v6.example.com
    port: 443
    password: pass
    ip-version: ipv6
  - name: V4 Prefer Chained
    type: trojan
    server: chained.example.com
    port: 443
    password: pass
    ip-version: ipv4-prefer
    dialer-proxy: V6 Only
`, "ip-version.yaml");
reloadedApi.importText(JSON.stringify({ outbounds: [
  { type: "socks", tag: "Legacy Strategy", server: "legacy.example.com", server_port: 1080, domain_strategy: "prefer_ipv6" },
  { type: "socks", tag: "Resolver Object", server: "obj.example.com", server_port: 1080, domain_resolver: { server: "ggdns", strategy: "ipv4_only" } },
] }), "ip-strategy.json");
const strategyConfig = reloadedApi.buildConfig();
const strategyOutbounds = new Map(strategyConfig.outbounds.map((item) => [item.tag, item]));
const v6Only = strategyOutbounds.get("V6-Only");
if (v6Only?.domain_resolver?.strategy !== "ipv6_only" || v6Only.domain_resolver.server !== strategyConfig.route.default_domain_resolver || "domain_strategy" in v6Only) {
  throw new Error(`Expected mihomo ip-version to become domain_resolver.strategy: ${JSON.stringify(v6Only)}`);
}
if ("domain_resolver" in strategyOutbounds.get("V4-Prefer-Chained")) {
  throw new Error("Expected chained node to omit dial domain_resolver because sing-box ignores it with detour");
}
if (strategyOutbounds.get("Legacy-Strategy")?.domain_resolver?.strategy !== "prefer_ipv6") {
  throw new Error("Expected legacy sing-box domain_strategy to migrate into domain_resolver.strategy");
}
const resolverObject = strategyOutbounds.get("Resolver-Object")?.domain_resolver;
if (resolverObject?.server !== "ggdns" || resolverObject.strategy !== "ipv4_only") {
  throw new Error("Expected sing-box domain_resolver object to round-trip server and strategy");
}
const strategyWarnings = reloadedApi.validateConfig(reloadedApi.buildConfig());
if (!strategyWarnings.some((warning) => warning.includes("V4-Prefer-Chained") && warning.includes("忽略"))) {
  throw new Error("Expected warning that chained node ignores its IP strategy");
}
if (strategyWarnings.some((warning) => warning.includes("domain_strategy"))) {
  throw new Error("Expected per-node IP strategy not to trigger legacy domain_strategy warning");
}
// Anti-leak setup: global resolver ggdns dialing through DNS-PROXY, nodes only pick an IP strategy.
reloadedApi.importText(JSON.stringify({ outbounds: [
  { type: "socks", tag: "DNS Path IP", server: "203.0.113.10", server_port: 1080 },
  { type: "socks", tag: "DNS Path Domain", server: "dnspath.example.com", server_port: 1080 },
] }), "dns-path.json");
const groupsForLoopTest = reloadedApi.getState().groups.filter((group) => group.tag !== "DNS-PROXY");
reloadedApi.replaceGroups([...groupsForLoopTest, { tag: "DNS-PROXY", type: "selector", members: ["DNS-Path-IP"], allowDirectFallback: false }]);
reloadedApi.updateSettings({ defaultDomainResolver: "ggdns", dnsRemoteDetour: "DNS-PROXY" });
const antiLeakConfig = reloadedApi.buildConfig();
if (JSON.stringify(antiLeakConfig.outbounds.find((item) => item.tag === "V6-Only")?.domain_resolver) !== JSON.stringify({ server: "ggdns", strategy: "ipv6_only" })) {
  throw new Error("Expected strategy-only node to keep the global ggdns resolver");
}
if (reloadedApi.validateConfig(antiLeakConfig).some((warning) => warning.includes("启动循环"))) {
  throw new Error("Expected no loop warning when DNS-PROXY only contains IP nodes");
}
reloadedApi.replaceGroups([...groupsForLoopTest, { tag: "DNS-PROXY", type: "selector", members: ["DNS-Path-IP", "DNS-Path-Domain"], allowDirectFallback: false }]);
const loopWarnings = reloadedApi.validateConfig(reloadedApi.buildConfig()).filter((warning) => warning.includes("启动循环"));
if (loopWarnings.length !== 1 || !loopWarnings[0].includes("DNS-Path-Domain") || loopWarnings[0].includes("V6-Only") || loopWarnings[0].includes("local-dns")) {
  throw new Error(`Expected loop warning only for domain nodes inside ggdns's detour, without suggesting local-dns: ${loopWarnings.join(" | ")}`);
}
reloadedApi.updateSettings({ enableDns: false });
if ("domain_resolver" in reloadedApi.buildConfig().outbounds.find((item) => item.tag === "V6-Only")) {
  throw new Error("Expected no outbound domain_resolver when DNS is disabled");
}
reloadedApi.updateSettings({ enableDns: true });

reloadedApi.updateSettings({ enableTun: true, tunStack: "system", tunMultiQueue: true, enableCacheFile: true, cacheBufferSize: "4MB", cacheFlushInterval: "5m" });
const config114 = reloadedApi.buildConfig();
const tun114 = config114.inbounds.find((inbound) => inbound.type === "tun");
if (tun114?.stack !== "system" || "multi_queue" in tun114) {
  throw new Error("Expected 1.14 target to keep TUN stack and omit 1.15-only multi_queue");
}
if ("buffer_size" in config114.experimental.cache_file || "flush_interval" in config114.experimental.cache_file) {
  throw new Error("Expected 1.14 target to omit 1.15-only cache_file fields");
}

if ("exclude_interface" in tun114 || "route_exclude_address" in tun114) {
  throw new Error("Expected no Docker TUN exclusions by default");
}
reloadedApi.updateSettings({ autoRoute: true, tunBypassDocker: true, tunDockerInterfaces: "docker0, br-app", tunDockerAddresses: "172.17.0.0/16, 10.88.0.1, fd00:d0c::/64" });
const dockerTun = reloadedApi.buildConfig().inbounds.find((inbound) => inbound.type === "tun");
if (JSON.stringify(dockerTun.exclude_interface) !== JSON.stringify(["docker0", "br-app"])
  || JSON.stringify(dockerTun.route_exclude_address) !== JSON.stringify(["172.17.0.0/16", "10.88.0.1/32", "fd00:d0c::/64"])
  || "inet4_route_exclude_address" in dockerTun) {
  throw new Error(`Expected Docker bypass to emit 1.10+ exclude_interface/route_exclude_address: ${JSON.stringify(dockerTun)}`);
}
reloadedApi.updateSettings({ autoRoute: false });
const noRouteConfig = reloadedApi.buildConfig();
const noRouteTun = noRouteConfig.inbounds.find((inbound) => inbound.type === "tun");
if ("exclude_interface" in noRouteTun || "route_exclude_address" in noRouteTun
  || !reloadedApi.validateConfig(noRouteConfig).some((warning) => warning.includes("TUN 不接管 Docker"))) {
  throw new Error("Expected Docker bypass to be skipped with a warning when auto_route is off");
}
reloadedApi.updateSettings({ autoRoute: true });

reloadedApi.updateMeta({ version: "1.15.x" });
const config115 = reloadedApi.buildConfig();
const tun115 = config115.inbounds.find((inbound) => inbound.type === "tun");
if (!tun115 || "stack" in tun115 || tun115.multi_queue !== true) {
  throw new Error("Expected 1.15 target to drop deprecated TUN stack and emit multi_queue");
}
if (!tun115.exclude_interface?.includes("docker0") || !tun115.route_exclude_address?.includes("172.17.0.0/16")) {
  throw new Error("Expected 1.15 target to keep Docker TUN exclusions");
}
if (config115.experimental.cache_file.buffer_size !== "4MB" || config115.experimental.cache_file.flush_interval !== "5m") {
  throw new Error("Expected 1.15 target to emit cache_file buffer_size and flush_interval");
}
if (reloadedApi.validateConfig(config115).some((warning) => warning.includes("stack"))) {
  throw new Error("Expected generated 1.15 config not to trigger TUN stack deprecation warning");
}
if (!reloadedApi.validateConfig({ ...config115, inbounds: [{ ...tun115, stack: "gvisor" }] }).some((warning) => warning.includes("stack"))) {
  throw new Error("Expected 1.15 validation to flag deprecated TUN stack");
}

const dnsGraph = reloadedApi.buildDnsGraph(config115);
const graphIds = new Set(dnsGraph.nodes.map((node) => node.id));
for (const server of config115.dns.servers) {
  if (!graphIds.has(`server:${server.tag}`)) throw new Error(`Expected DNS graph to include server ${server.tag}`);
}
if (!graphIds.has("entry:hijack") || !graphIds.has("rule:final")) {
  throw new Error("Expected DNS graph to include hijack-dns entry and final rule");
}
if (!dnsGraph.edges.some((edge) => edge.from === "rule:final" && edge.to === `server:${config115.dns.final}`)) {
  throw new Error("Expected DNS graph final rule to point at dns.final");
}
if (!dnsGraph.edges.some((edge) => edge.kind === "bootstrap" && edge.to === "server:hosts_fix")) {
  throw new Error("Expected DNS graph to draw domain_resolver bootstrap edges");
}
if (!dnsGraph.edges.every((edge) => graphIds.has(edge.from) && graphIds.has(edge.to))) {
  throw new Error("Expected DNS graph edges to reference existing nodes");
}
if (!reloadedApi.renderLabs().includes("<svg")) throw new Error("Expected labs page to render the DNS graph SVG");
reloadedApi.updateSettings({ enableDns: false });
if (reloadedApi.buildDnsGraph(reloadedApi.buildConfig()) !== null) throw new Error("Expected no DNS graph when DNS is disabled");

// Clash mode rules: Direct/Global switches for the desktop client and panels.
reloadedApi.updateSettings({ enableDns: true, clashModeRules: true, mixedSystemProxy: true, enableMixed: true });
const modeConfig = reloadedApi.buildConfig();
const routeModeRules = modeConfig.route.rules.filter((rule) => rule.clash_mode);
if (JSON.stringify(routeModeRules.map((rule) => [rule.clash_mode, rule.outbound])) !== JSON.stringify([["Direct", "DIRECT"], ["Global", modeConfig.route.final === "DIRECT" ? "PROXY" : modeConfig.route.final]])) {
  throw new Error(`Expected Direct/Global clash_mode route rules, got ${JSON.stringify(routeModeRules)}`);
}
const fakeIpRouteIndex = modeConfig.route.rules.findIndex((rule) => rule.ip_cidr && rule.action === "route");
if (fakeIpRouteIndex >= 0 && modeConfig.route.rules.indexOf(routeModeRules[1]) > fakeIpRouteIndex) {
  throw new Error("Expected clash_mode route rules before the Fake-IP and user rules");
}
const dnsModeRules = modeConfig.dns.rules.filter((rule) => rule.clash_mode);
if (JSON.stringify(dnsModeRules.map((rule) => [rule.clash_mode, rule.server])) !== JSON.stringify([["Direct", "local-dns"], ["Global", "ggdns"]])) {
  throw new Error(`Expected Direct/Global clash_mode DNS rules, got ${JSON.stringify(dnsModeRules)}`);
}
if (modeConfig.inbounds.find((inbound) => inbound.type === "mixed")?.set_system_proxy !== true) {
  throw new Error("Expected mixed inbound set_system_proxy when mixedSystemProxy is enabled");
}
reloadedApi.updateSettings({ clashModeRules: false, mixedSystemProxy: false });
const noModeConfig = reloadedApi.buildConfig();
if (noModeConfig.route.rules.some((rule) => rule.clash_mode) || noModeConfig.dns.rules.some((rule) => rule.clash_mode)) {
  throw new Error("Expected no clash_mode rules when clashModeRules is disabled");
}
if ("set_system_proxy" in (noModeConfig.inbounds.find((inbound) => inbound.type === "mixed") || {})) {
  throw new Error("Expected no set_system_proxy by default");
}

// IPv6 DNS handling: allow / reject / predefined NOERROR, and migration of the old dnsRejectIpv6 boolean.
const ipv6DnsRules = (mode) => {
  reloadedApi.updateSettings({ enableDns: true, dnsIpv6Mode: mode });
  return reloadedApi.buildConfig().dns.rules.filter((rule) => rule.ip_version === 6);
};
if (ipv6DnsRules("allow").length) throw new Error("Expected no ip_version DNS rule when IPv6 DNS is allowed");
if (JSON.stringify(ipv6DnsRules("reject")) !== JSON.stringify([{ ip_version: 6, action: "reject" }])) {
  throw new Error("Expected IPv6 DNS reject mode to emit ip_version 6 reject");
}
if (JSON.stringify(ipv6DnsRules("predefined")) !== JSON.stringify([{ ip_version: 6, action: "predefined", rcode: "NOERROR" }])) {
  throw new Error("Expected IPv6 DNS predefined mode to emit ip_version 6 predefined NOERROR");
}
if (!reloadedApi.buildDnsGraph(reloadedApi.buildConfig()).nodes.some((node) => node.title.includes("predefined NOERROR") && node.detail === "ip_version: 6")) {
  throw new Error("Expected DNS graph to label the predefined NOERROR rule");
}
for (const [settings, expected] of [
  [{ dnsRejectIpv6: true }, "reject"],
  [{ dnsRejectIpv6: false }, "allow"],
  [{ dnsRejectIpv6: true, dnsIpv6Mode: "predefined" }, "predefined"],
  [{ dnsIpv6Mode: "bogus" }, "allow"],
]) {
  const migrated = reloadedApi.normalizeState({ settings }).settings;
  if (migrated.dnsIpv6Mode !== expected || "dnsRejectIpv6" in migrated) {
    throw new Error(`Expected ${JSON.stringify(settings)} to normalize to dnsIpv6Mode ${expected}, got ${migrated.dnsIpv6Mode}`);
  }
}
reloadedApi.importDnsPresetPayload({ preset: { id: "legacy-ipv6-preset", name: "Legacy IPv6", settings: { dnsRejectIpv6: true } } });
const legacyIpv6Preset = reloadedApi.getState().savedDnsPresets.find((preset) => preset.id === "legacy-ipv6-preset");
if (legacyIpv6Preset?.settings.dnsIpv6Mode !== "reject" || "dnsRejectIpv6" in legacyIpv6Preset.settings) {
  throw new Error("Expected legacy DNS preset dnsRejectIpv6 to migrate to dnsIpv6Mode reject");
}
reloadedApi.updateSettings({ dnsIpv6Mode: "allow" });

// Desktop client: the workshop target follows the core version.
for (const [version, target] of [["1.15.0-alpha.13", "1.15.x"], ["1.16.0-beta.1", "1.15.x"], ["1.14.4", "1.14+"], ["1.13.11", "1.13+"], ["1.11.0", null], ["", null]]) {
  if (reloadedApi.targetForCoreVersion(version) !== target) {
    throw new Error(`Expected core ${version || "(none)"} to map to target ${target}, got ${reloadedApi.targetForCoreVersion(version)}`);
  }
}

// The MCP page lists the tools from the same definitions the servers use.
{
  const api = context.window.__SINGBOX_WEBCONFIG_TEST_API__;
  context.window.SingboxWorkshopMcp = workshopMcp;
  const page = api.renderMcp();
  delete context.window.SingboxWorkshopMcp;
  for (const text of ["mcp/server.mjs", "sarrange.exe --mcp", "允许 AI 控制内核", "<code>set_settings</code>", "<code>export_state</code>", "<code>client_status</code>"]) {
    if (!page.includes(text)) throw new Error(`Expected the MCP page to mention ${text}`);
  }
}

// Embedded in Sarrange, the workshop hands its editing API to the client's MCP
// tools (only then), and every edit is reported to the client as usual.
{
  if (context.window.__SINGBOX_WORKSHOP__) throw new Error("Expected the standalone workshop not to expose the client editing API");
  const reported = [];
  const host = {
    workshopConfigChanged: (profileId, json) => reported.push([profileId, json]),
    coreInfo: () => ({ version: "1.14.4", followTarget: true }),
    fetch: async () => ({ ok: false, status: 503, statusText: "offline", text: async () => "" }),
    theme: () => "light",
  };
  const embedded = await createHeadlessWorkshop({
    embedHost: host,
    profileId: "p-mcp",
    confirm: () => {
      throw new Error("MCP tools must not ask for confirmation");
    },
  });
  const editing = embedded.context.window.__SINGBOX_WORKSHOP__?.editing;
  const clientTools = workshopMcp.createWorkshopTools();
  const runTool = (name, args = {}) => clientTools.find((tool) => tool.name === name).run(editing, args);
  if (!editing || clientTools.some((tool) => ["export_state", "import_state"].includes(tool.name)) ||
      "output_path" in clientTools.find((tool) => tool.name === "generate_config").inputSchema.properties) {
    throw new Error("Expected the embedded editing API, and client tools without local file access");
  }
  const portResult = await runTool("set_settings", { values: { mixedPort: 7999 } });
  const lastReport = JSON.parse(reported.at(-1)?.[1] || "{}");
  if (portResult.applied["settings.mixedPort"] !== 7999 || reported.at(-1)?.[0] !== "p-mcp" ||
      lastReport.inbounds?.find((inbound) => inbound.type === "mixed")?.listen_port !== 7999 ||
      JSON.parse(embedded.localStore.get("singbox-webconfig-state-v1:p-mcp")).settings.mixedPort !== 7999) {
    throw new Error("Expected embedded MCP edits to reach the profile's saved state and the client");
  }
  const folder = await runTool("save_item", { kind: "nodeFolders", values: { name: "MCP 文件夹" } });
  const folderRemoved = await runTool("delete_items", { kind: "nodeFolders", ids: [folder.saved.id] });
  if (folderRemoved.removed[0] !== folder.saved.id) throw new Error("Expected folders to be deleted through MCP without a confirmation dialog");

  const savedFiles = [];
  let cancelNextSave = false;
  host.saveFile = async (name, text) => {
    savedFiles.push([name, text]);
    if (cancelNextSave) return { saved: false, path: null };
    return { saved: true, path: `C:\\exports\\${name}` };
  };
  embedded.api.downloadConfig();
  embedded.api.downloadAndroidConfig();
  embedded.api.downloadIosConfig();
  embedded.api.exportState();
  await Promise.resolve();
  if (
    savedFiles.map(([name]) => name).join(",") !==
    "config.json,config.android.json,config.ios.json,singbox-webconfig-state.json"
  ) {
    throw new Error(`Expected embedded download/export to delegate via host.saveFile, got: ${savedFiles.map(([n]) => n).join(",")}`);
  }
  const exportedConfig = JSON.parse(savedFiles[0][1]);
  if (!Array.isArray(exportedConfig.inbounds) || !Array.isArray(exportedConfig.outbounds)) {
    throw new Error("Expected embedded downloadConfig to emit valid config JSON");
  }
  const exportedState = JSON.parse(savedFiles[3][1]);
  if (exportedState.settings?.mixedPort !== 7999) {
    throw new Error("Expected embedded exportState to serialize current workshop state");
  }
  const toastCountBeforeCancel = embedded.toasts.length;
  cancelNextSave = true;
  embedded.api.downloadAndroidConfig();
  await Promise.resolve();
  if (embedded.toasts.length !== toastCountBeforeCancel) {
    throw new Error("Expected cancelled save dialog not to show a success toast");
  }
}

// MCP server (mcp/server.mjs): JSON-RPC over stdio driving the same headless
// workshop. Edits follow the UI's rules, persist to the state file, and tool
// results never show credentials.
{
  const dir = await mkdtemp(path.join(os.tmpdir(), "singbox-mcp-"));
  const statePath = path.join(dir, "state.json");
  const serverPath = fileURLToPath(new URL("./mcp/server.mjs", import.meta.url));
  const transcript = [];
  const startServer = () => {
    const child = spawn(process.execPath, [serverPath, "--state", statePath], { stdio: ["pipe", "pipe", "pipe"] });
    const pending = new Map();
    let stdout = "";
    let stderr = "";
    let nextId = 1;
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
      let index;
      while ((index = stdout.indexOf("\n")) >= 0) {
        // Anything but JSON-RPC on stdout breaks MCP clients, so parse strictly.
        const message = JSON.parse(stdout.slice(0, index));
        stdout = stdout.slice(index + 1);
        pending.get(message.id)?.resolve(message);
        pending.delete(message.id);
      }
    });
    child.on("exit", (code) => {
      for (const { reject } of pending.values()) reject(new Error(`MCP server exited (${code}): ${stderr}`));
    });
    const request = (method, params) => new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
    const call = async (name, args = {}) => {
      const response = await request("tools/call", { name, arguments: args });
      if (response.error) throw new Error(`MCP ${name}: ${response.error.message}`);
      const text = response.result.content[0].text;
      transcript.push(text);
      if (response.result.isError) throw new Error(`MCP ${name} failed: ${text}`);
      return JSON.parse(text);
    };
    const initialize = () => request("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke-test", version: "0" } });
    const stop = () => new Promise((resolve) => {
      child.on("exit", resolve);
      child.stdin.end();
    });
    return { request, call, initialize, stop };
  };

  const subscriptionServer = http.createServer((request, response) => response.end("trojan://mcp-sub-pass@sub.example:443?sni=sub.example#MCP-Sub-Node"));
  await new Promise((resolve) => subscriptionServer.listen(0, "127.0.0.1", resolve));
  const subscriptionUrl = `http://127.0.0.1:${subscriptionServer.address().port}/sub?token=mcp-sub-token`;

  const mcp = startServer();
  const init = await mcp.initialize();
  if (init.result?.protocolVersion !== "2025-06-18" || !init.result.capabilities?.tools || init.result.serverInfo?.name !== "singbox-workshop") {
    throw new Error(`Expected MCP initialize to negotiate the client's protocol version: ${JSON.stringify(init)}`);
  }
  const toolList = (await mcp.request("tools/list", {})).result.tools;
  for (const name of ["get_overview", "list_settings", "set_settings", "describe_item", "save_item", "delete_items", "generate_config"]) {
    if (!toolList.some((tool) => tool.name === name && tool.inputSchema?.type === "object")) throw new Error(`Expected MCP tool ${name}`);
  }
  if ((await mcp.request("tools/call", { name: "no_such_tool", arguments: {} })).error?.code !== -32602) {
    throw new Error("Expected an unknown MCP tool to be a JSON-RPC error");
  }

  const settingsList = await mcp.call("list_settings");
  const strategyField = settingsList.fields.find((field) => field.path === "settings.dnsStrategy");
  if (settingsList.total < 60 || strategyField?.kind !== "select" || !strategyField.options.includes("ipv4_only") || !strategyField.label) {
    throw new Error("Expected list_settings to describe the panel fields with labels and choices");
  }
  const settingsResult = await mcp.call("set_settings", { values: { dnsStrategy: "ipv4_only", "settings.mixedPort": "7891", "settings.logLevel": "loud", "settings.nope": 1 } });
  if (settingsResult.applied["settings.dnsStrategy"] !== "ipv4_only" || settingsResult.applied["settings.mixedPort"] !== 7891 ||
      !settingsResult.rejected?.["settings.logLevel"] || !settingsResult.rejected?.["settings.nope"]) {
    throw new Error(`Expected set_settings to coerce valid values and reject unknown paths or choices: ${JSON.stringify(settingsResult)}`);
  }

  const imported = await mcp.call("import_nodes", {
    text: "trojan://mcp-trojan-pass@t.example:443?sni=t.example#MCP-Trojan\nvless://0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0@v.example:443?security=tls&sni=v.example&type=ws&path=%2Fws#MCP-VLESS",
  });
  const nodeList = await mcp.call("list_items", { kind: "nodes" });
  const trojanNode = nodeList.items.find((node) => node.tag === "MCP-Trojan");
  if (imported.added !== 2 || !trojanNode) throw new Error("Expected import_nodes to add share-link nodes");
  const trojanFields = await mcp.call("describe_item", { kind: "nodes", id: trojanNode.id });
  const ssFields = await mcp.call("describe_item", { kind: "nodes", type: "shadowsocks" });
  if (trojanFields.fields.find((field) => field.path === "password")?.value !== "<hidden>" || !ssFields.fields.some((field) => field.path === "method" && field.kind === "select")) {
    throw new Error("Expected describe_item to hide credentials and follow the node protocol");
  }
  const renamedNode = await mcp.call("save_item", { kind: "nodes", id: trojanNode.id, values: { tag: "MCP-Trojan-2", server: "t2.example", password: "<hidden>" } });
  const badNode = await mcp.call("save_item", { kind: "nodes", values: { type: "shadowsocks", tag: "MCP-SS", method: "rot13" } });
  if (renamedNode.saved.server !== "t2.example" || renamedNode.saved.password !== "<hidden>" || badNode.saved !== false || !badNode.rejected?.method) {
    throw new Error("Expected save_item to keep <hidden> credentials and reject invalid choices without saving");
  }
  const group = await mcp.call("save_item", { kind: "groups", values: { tag: "MCP-GROUP", members: ["PROXY", "MCP-Trojan-2"] } });
  const badGroup = await mcp.call("save_item", { kind: "groups", values: { tag: "MCP-BAD", members: ["NOPE"] } });
  if (group.saved.tag !== "MCP-GROUP" || badGroup.saved !== false) throw new Error("Expected group members to be validated against the candidates");
  const rule = await mcp.call("save_item", { kind: "rules", values: { name: "MCP 规则", conditionType: "domain_suffix", conditionValue: ["mcp.example", "mcp.test"], outbound: "MCP-GROUP" } });
  await mcp.call("move_item", { kind: "rules", id: rule.saved.id, index: 0 });
  const ruleList = await mcp.call("list_items", { kind: "rules" });
  if (ruleList.items[0]?.id !== rule.saved.id || ruleList.items[0].conditionValue !== "mcp.example, mcp.test") {
    throw new Error("Expected move_item to put the MCP rule first");
  }

  const hubSearch = await mcp.call("search_ruleset_hub", { keyword: "netflix", limit: 5 });
  const hubAdded = await mcp.call("add_hub_ruleset", { type: "geosite", name: "netflix", with_route_rule: true });
  if (hubSearch.items[0]?.name !== "netflix" || hubAdded.ruleSet.tag !== "geosite-netflix" || !hubAdded.routeCreated) {
    throw new Error("Expected the MCP ruleset hub search to rank exact names first and add remote rule-sets");
  }
  const fetched = await mcp.call("fetch_subscriptions", { url: subscriptionUrl, name: "MCP 订阅" });
  const subscriptionList = await mcp.call("list_items", { kind: "subscriptions" });
  if (!fetched.results[0]?.ok || fetched.results[0].total !== 1 || subscriptionList.items[0]?.url !== `http://${new URL(subscriptionUrl).host}/<hidden>`) {
    throw new Error(`Expected fetch_subscriptions to import over Node fetch and list a redacted URL: ${JSON.stringify(fetched)}`);
  }

  await mcp.call("set_settings", { values: { "meta.version": "1.15.x" } });
  const configPath = path.join(dir, "config.json");
  const generated = await mcp.call("generate_config", { output_path: configPath, sections: ["outbounds"] });
  const written = JSON.parse(await readFile(configPath, "utf8"));
  if (generated.config.outbounds.find((outbound) => outbound.tag === "MCP-Trojan-2")?.password !== "<hidden>" ||
      written.outbounds.find((outbound) => outbound.tag === "MCP-Trojan-2")?.password !== "mcp-trojan-pass" ||
      !written.outbounds.find((outbound) => outbound.tag === "MCP-GROUP")?.outbounds?.includes("MCP-Trojan-2") ||
      !written.route.rules.some((item) => item.domain_suffix?.includes("mcp.example") && item.outbound === "MCP-GROUP") ||
      "stack" in (written.inbounds.find((inbound) => inbound.type === "tun") || {})) {
    throw new Error("Expected generate_config to redact its result, write the full 1.15 config, and include MCP edits");
  }
  const removed = await mcp.call("delete_items", { kind: "nodes", ids: [trojanNode.id] });
  if (removed.droppedReferences < 1) throw new Error("Expected deleting a node through MCP to drop its group references");
  await mcp.stop();

  // The state file is WebUI state JSON, and a restarted server picks it up.
  const savedState = JSON.parse(await readFile(statePath, "utf8"));
  if (savedState.settings.dnsStrategy !== "ipv4_only" || savedState.meta.version !== "1.15.x" || !savedState.nodes.some((node) => node.tag === "MCP-VLESS")) {
    throw new Error("Expected MCP edits to persist to the state file");
  }
  const restarted = startServer();
  await restarted.initialize();
  const overview = await restarted.call("get_overview");
  await restarted.stop();
  subscriptionServer.close();
  if (overview.counts.nodes !== savedState.nodes.length || overview.settings.dnsStrategy !== "ipv4_only") {
    throw new Error("Expected a restarted MCP server to load the saved state");
  }

  const leaked = ["mcp-trojan-pass", "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0", "mcp-sub-pass", "mcp-sub-token"].filter((secret) => transcript.some((text) => text.includes(secret)));
  if (leaked.length) throw new Error(`Expected MCP tool results to hide credentials, leaked: ${leaked.join(", ")}`);
  await rm(dir, { recursive: true, force: true });
}

// Deleting a group must automatically prune references to it from other groups
// (members + default) and chained node detours, both in the UI and in MCP.
{
  const workshop = await createHeadlessWorkshop();
  workshop.api.importText("ss://YWVzLTI1Ni1nY206cGFzcw@1.2.3.4:8388#Group-Test-Node");
  workshop.api.replaceGroups([
    { id: "g-auto", tag: "AUTO", type: "urltest", includeAllNodes: true, members: [], enabled: true },
    { id: "g-proxy", tag: "PROXY", type: "selector", includeAllNodes: true, members: ["AUTO", "DIRECT"], default: "AUTO", enabled: true },
    { id: "g-media", tag: "MEDIA", type: "selector", includeAllNodes: false, members: ["PROXY", "AUTO", "DIRECT"], default: "PROXY", enabled: true },
    { id: "g-def-only", tag: "DEF-ONLY", type: "selector", includeAllNodes: false, members: ["DIRECT"], default: "AUTO", enabled: true },
  ]);
  const nodeId = workshop.api.getState().nodes[0].id;
  workshop.api.updateNode(nodeId, { detour: "AUTO" });
  workshop.api.deleteGroup("g-auto");

  const afterUiDelete = workshop.api.getState();
  const proxyAfterUi = afterUiDelete.groups.find((group) => group.id === "g-proxy");
  const mediaAfterUi = afterUiDelete.groups.find((group) => group.id === "g-media");
  const defOnlyAfterUi = afterUiDelete.groups.find((group) => group.id === "g-def-only");
  if (
    afterUiDelete.groups.some((group) => group.id === "g-auto") ||
    proxyAfterUi.members.includes("AUTO") ||
    proxyAfterUi.default !== "" ||
    mediaAfterUi.members.includes("AUTO") ||
    mediaAfterUi.default !== "PROXY" ||
    defOnlyAfterUi.default !== "" ||
    afterUiDelete.nodes[0].detour !== ""
  ) {
    throw new Error("Expected deleteGroup to remove all group member/default/detour dependencies on AUTO");
  }
  const warnings = workshop.api.validateConfig(workshop.api.buildConfig());
  if (warnings.some((warning) => warning.includes("引用了不存在的成员 AUTO"))) {
    throw new Error(`Expected no missing-member warning after deleting AUTO, got: ${warnings.join(" | ")}`);
  }

  const mcpDeleteResult = workshop.api.deleteItems("groups", ["g-proxy"]);
  const afterMcpDelete = workshop.api.getState();
  const mediaAfterMcp = afterMcpDelete.groups.find((group) => group.id === "g-media");
  if (
    mcpDeleteResult.droppedReferences !== 1 ||
    mediaAfterMcp.members.includes("PROXY") ||
    mediaAfterMcp.default !== ""
  ) {
    throw new Error("Expected MCP deleteItems(groups) to release other groups' dependencies on PROXY");
  }
}

// Large config highlight cap and collapsed preview skipping.
{
  const workshop = await createHeadlessWorkshop();
  const links = [];
  for (let i = 0; i < 150; i += 1) {
    links.push(`vless://11111111-1111-1111-1111-111111111111@p${i}.example.com:443?encryption=none&security=tls#Perf-${i}`);
  }
  workshop.api.importText(links.join("\n"));
  workshop.api.render();
  const fullJson = workshop.api.getPreviewJson();
  const highlighted = workshop.api.highlightJson(fullJson);
  const spanCount = (highlighted.match(/<span class="/g) || []).length;
  const plainText = highlighted
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  if (spanCount !== 2500 || plainText !== fullJson) {
    throw new Error(`Expected highlightJson to cap spans at 2500 while preserving full JSON (spans=${spanCount})`);
  }

  const previewBeforeCollapse = workshop.elements.get("configPreview").innerHTML;
  workshop.api.applyValues({ "ui.previewCollapsed": true, "meta.name": "collapsed-test" });
  workshop.api.importText("ss://YWVzLTI1Ni1nY206cGFzcw@9.9.9.9:8388#Collapsed-Node");
  workshop.api.render();
  if (
    !workshop.api.getPreviewJson().includes("Collapsed-Node") ||
    workshop.elements.get("configPreview").innerHTML !== previewBeforeCollapse
  ) {
    throw new Error("Expected collapsed preview to update previewJson while skipping preview DOM rendering");
  }
  workshop.api.applyValues({ "ui.previewCollapsed": false });
  if (!workshop.elements.get("configPreview").innerHTML.includes("Collapsed-Node")) {
    throw new Error("Expected expanding preview to render the latest config JSON");
  }
}

// Hysteria2 port hopping (server_ports + hop_interval) and Salamander obfs across
// share links, mihomo YAML, sing-box JSON round-trip, validation, and MCP redaction.
{
  const workshop = await createHeadlessWorkshop();
  workshop.api.importText([
    "hysteria2://hy2-secret@hy2-a.example.com:443?mport=20000-50000&hop-interval=30&obfs=salamander&obfs-password=sal-a&sni=cdn-a.example.com&insecure=1#Hy2-Query",
    "hy2://hy2-b%3Apass@hy2-b.example.com:443,20000-20100,30000-30100/?obfs=salamander&obfs-password=sal-b#Hy2-Auth-Multi",
    "hy2://hy2-range@hy2-c.example.com:20000-50000?obfs-password=sal-c#Hy2-Range-Only",
    "hy2://hy2-v6@[2001:db8::1]:443,60000-61000?sni=v6.example.com#Hy2-IPv6",
  ].join("\n"));

  workshop.api.importText(`proxies:
  - name: Hy2-YAML-Scalar
    type: hysteria2
    server: hy2-yaml1.example.com
    port: 443
    ports: 20000-50000,30000-30100
    hop-interval: 45
    password: yaml-pw-1
    obfs: salamander
    obfs-password: yaml-sal-1
    sni: yaml1.example.com
  - name: Hy2-YAML-Block
    type: hysteria2
    server: hy2-yaml2.example.com
    ports:
      - 10000-20000
      - 443
    hop_interval: 1m
    password: yaml-pw-2
    obfs:
      type: salamander
      password: yaml-sal-2
`);

  workshop.api.importText(JSON.stringify({
    outbounds: [
      {
        type: "hysteria2",
        tag: "Hy2-JSON",
        server: "hy2-json.example.com",
        server_ports: ["20000:50000"],
        hop_interval: "20s",
        password: "json-pw",
        obfs: { type: "salamander", password: "json-sal" },
        tls: { enabled: true, server_name: "json.example.com" },
      },
    ],
  }));

  workshop.api.render();
  const cfg = workshop.api.buildConfig();
  const byTag = (tag) => cfg.outbounds.find((item) => item.tag === tag);

  const q = byTag("Hy2-Query");
  if (
    q?.server_port !== 443 ||
    JSON.stringify(q?.server_ports) !== '["20000:50000"]' ||
    q?.hop_interval !== "30s" ||
    q?.obfs?.type !== "salamander" ||
    q?.obfs?.password !== "sal-a" ||
    q?.tls?.server_name !== "cdn-a.example.com" ||
    q?.tls?.insecure !== true
  ) {
    throw new Error(`Unexpected Hy2-Query outbound: ${JSON.stringify(q)}`);
  }

  const m = byTag("Hy2-Auth-Multi");
  if (
    m?.password !== "hy2-b:pass" ||
    m?.server_port !== 443 ||
    JSON.stringify(m?.server_ports) !== '["20000:20100","30000:30100"]' ||
    m?.obfs?.type !== "salamander" ||
    m?.obfs?.password !== "sal-b"
  ) {
    throw new Error(`Unexpected Hy2-Auth-Multi outbound: ${JSON.stringify(m)}`);
  }

  const r = byTag("Hy2-Range-Only");
  if (
    "server_port" in (r || {}) ||
    JSON.stringify(r?.server_ports) !== '["20000:50000"]' ||
    r?.obfs?.type !== "salamander" ||
    r?.obfs?.password !== "sal-c"
  ) {
    throw new Error(`Unexpected Hy2-Range-Only outbound: ${JSON.stringify(r)}`);
  }

  const v6 = byTag("Hy2-IPv6");
  if (
    v6?.server !== "2001:db8::1" ||
    v6?.server_port !== 443 ||
    JSON.stringify(v6?.server_ports) !== '["60000:61000"]'
  ) {
    throw new Error(`Unexpected Hy2-IPv6 outbound: ${JSON.stringify(v6)}`);
  }

  const y1 = byTag("Hy2-YAML-Scalar");
  const y2 = byTag("Hy2-YAML-Block");
  const js = byTag("Hy2-JSON");
  if (
    y1?.server_port !== 443 ||
    JSON.stringify(y1?.server_ports) !== '["20000:50000","30000:30100"]' ||
    y1?.hop_interval !== "45s" ||
    y1?.obfs?.password !== "yaml-sal-1" ||
    "server_port" in (y2 || {}) ||
    JSON.stringify(y2?.server_ports) !== '["10000:20000","443:443"]' ||
    y2?.hop_interval !== "1m" ||
    y2?.obfs?.password !== "yaml-sal-2" ||
    "server_port" in (js || {}) ||
    JSON.stringify(js?.server_ports) !== '["20000:50000"]' ||
    js?.hop_interval !== "20s" ||
    js?.obfs?.password !== "json-sal"
  ) {
    throw new Error("Expected mihomo YAML and sing-box JSON hysteria2 port hopping & salamander round-trip");
  }

  const hy2Tools = workshopMcp.createWorkshopTools();
  const describeHy2 = hy2Tools.find((tool) => tool.name === "describe_item").run(workshop.api, {
    kind: "nodes",
    id: workshop.api.getState().nodes.find((node) => node.tag === "Hy2-Query").id,
  });
  const obfsPwField = describeHy2.fields.find((field) => field.path === "obfsPassword");
  const serverPortsField = describeHy2.fields.find((field) => field.path === "serverPorts");
  if (obfsPwField?.value !== "<hidden>" || serverPortsField?.value !== "20000:50000") {
    throw new Error("Expected MCP describe_item to expose serverPorts and redact hysteria2 obfsPassword");
  }

  const invalidSaved = workshop.api.saveItem("nodes", null, {
    tag: "Hy2-Invalid-Obfs",
    type: "hysteria2",
    server: "hy2-bad.example.com",
    serverPort: 443,
    serverPorts: "bad-port",
    hopInterval: "15x",
    password: "pw",
    obfsType: "salamander",
    obfsPassword: "",
  });
  const badWarnings = workshop.api.validateConfig(workshop.api.buildConfig());
  const badOutbound = workshop.api.buildConfig().outbounds.find((item) => item.id === invalidSaved.id || item.tag === "Hy2-Invalid-Obfs");
  if (
    badOutbound?.obfs ||
    !badWarnings.some((w) => w.includes("端口跳跃格式")) ||
    !badWarnings.some((w) => w.includes("跳跃间隔")) ||
    !badWarnings.some((w) => w.includes("Salamander 混淆但缺少密码"))
  ) {
    throw new Error(`Expected validation warnings for malformed hysteria2 options, got: ${badWarnings.join(" | ")}`);
  }

  // Protocol-scoped node editing: describe_item only exposes fields belonging to each protocol.
  const describeFieldPaths = (type) =>
    hy2Tools.find((tool) => tool.name === "describe_item").run(workshop.api, { kind: "nodes", type }).fields.map((f) => f.path);
  const ssPaths = describeFieldPaths("shadowsocks");
  const hy2Paths = describeFieldPaths("hysteria2");
  const vlessPaths = describeFieldPaths("vless");
  if (
    !ssPaths.includes("method") ||
    !ssPaths.includes("plugin") ||
    ssPaths.includes("transportType") ||
    ssPaths.includes("tlsEnabled") ||
    ssPaths.includes("realityPublicKey") ||
    hy2Paths.includes("transportType") ||
    hy2Paths.includes("multiplexEnabled") ||
    hy2Paths.includes("realityEnabled") ||
    hy2Paths.includes("utlsFingerprint") ||
    !hy2Paths.includes("serverPorts") ||
    !hy2Paths.includes("upMbps") ||
    !hy2Paths.includes("obfsType") ||
    !vlessPaths.includes("transportType") ||
    !vlessPaths.includes("realityPublicKey")
  ) {
    throw new Error("Expected describe_item fields to be scoped by node protocol");
  }
}

// Comprehensive sing-box protocol import/generation compatibility (P0 + P1 + P2).
{
  const workshop = await createHeadlessWorkshop();
  const byTag = (tag) => workshop.api.buildConfig().outbounds.find((item) => item.tag === tag);

  // P0: QUIC protocols never emit uTLS; non-Reality links without fp omit uTLS; IPv6 strips brackets;
  // httpupgrade & quic transports preserved; VLESS packet_encoding="" stays disabled; multi-link https/socks4a/socks5.
  const vmessGrpcBase64 = Buffer.from(JSON.stringify({
    ps: "VMess-gRPC-Link",
    add: "[2001:db8::2]",
    port: "443",
    id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
    aid: "0",
    scy: "auto",
    net: "grpc",
    path: "my-grpc-svc",
    tls: "tls",
    sni: "grpc.example.com",
    alpn: "h2",
    allowInsecure: true,
    globalPadding: true,
    authenticatedLength: true,
    packetEncoding: "xudp",
  })).toString("base64");
  const vmessWsEdBase64 = Buffer.from(JSON.stringify({
    ps: "VMess-WS-ED",
    add: "ws-ed.example.com",
    port: 443,
    id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    net: "ws",
    path: "/ws?ed=2048",
    host: "cdn.example.com",
    tls: "tls",
    fp: "firefox",
  })).toString("base64");

  const linkBatch = [
    "vless://11111111-1111-1111-1111-111111111111@[2001:db8::10]:443?security=tls&sni=v6.example.com&type=httpupgrade&host=up.example.com&path=%2Fup&packetEncoding=#VLESS-IPv6-Upgrade",
    "vless://22222222-2222-2222-2222-222222222222@ed.example.com:443?security=tls&type=ws&path=%2Fchat%3Fed%3D2048&host=edge.example.com#VLESS-WS-ED",
    "trojan://tr-pw@[2001:db8::11]:443?sni=tr.example.com&type=quic#Trojan-QUIC-IPv6",
    "hy2://hy2-pw@[2001:db8::12]:443?sni=hy2.example.com&fp=chrome&upmbps=100&downmbps=500&pinSHA256=19BF2EA5E000A5DCAA46816795B796A7C8658608E4F9ED83203427CCC191C31D#Hy2-NoUtls-BW",
    "tuic://33333333-3333-3333-3333-333333333333:tuic-pw@[2001:db8::13]:443?sni=tuic.example.com&alpn=h3&congestion_control=bbr&udp_relay_mode=quic&reduce_rtt=1&heartbeat=15&disable_sni=1&allow_insecure=1#TUIC-Full",
    "anytls://any-pw@any.example.com:443?sni=any.example.com&idle_session_check_interval=20s&idle_session_timeout=45s&min_idle_session=3#AnyTLS-Pool",
    "ss://YWVzLTI1Ni1nY206c3MtcHc=@obfs.example.com:8388?plugin=obfs-local%3Bobfs%3Dhttp%3Bobfs-host%3Dwww.bing.com&uot=1#SS-Obfs-UoT",
    "ss://MjAyMi1ibGFrZTMtYWVzLTEyOC1nY206c3Mtc3Rscw==@stls-link.example.com:443?plugin=shadow-tls%3Bhost%3Dwww.apple.com%3Bpassword%3Dstls-pw%3Bversion%3D3%3Bfp%3Dchrome#SS-STLS-Link",
    "shadowtls://stls-standalone@stls.example.com:8443?version=3&sni=cdn.example.com&alpn=h2&fp=safari#STLS-Link",
    "hysteria://hy1.example.com:443?auth=hy1-auth&obfsParam=hy1-obfs&upmbps=50&downmbps=200&peer=hy1.example.com&alpn=h3#Hy1-Link",
    "naive+https://nuser:npass@naive.example.com:443#Naive-H2",
    "naive+quic://nuser:npass@naiveq.example.com:443#Naive-QUIC",
    "ssh://root:sshpass@ssh.example.com:2222#SSH-Link",
    "https://huser:hpass@https-proxy.example.com:8443/proxy#HTTPS-Link socks4a://s4user@s4.example.com:1080#SOCKS4a-Link socks5://s5u:s5p@[2001:db8::14]:1080?uot=1#SOCKS5-IPv6",
    `vmess://${vmessGrpcBase64}`,
    `vmess://${vmessWsEdBase64}`,
  ].join("\n");
  workshop.api.importText(linkBatch, "compat-links.txt");

  const vlessUp = byTag("VLESS-IPv6-Upgrade");
  if (
    vlessUp?.server !== "2001:db8::10" ||
    vlessUp?.transport?.type !== "httpupgrade" ||
    vlessUp?.transport?.host !== "up.example.com" ||
    vlessUp?.transport?.path !== "/up" ||
    "packet_encoding" in (vlessUp || {}) ||
    vlessUp?.tls?.utls
  ) {
    throw new Error(`Unexpected VLESS-IPv6-Upgrade outbound: ${JSON.stringify(vlessUp)}`);
  }

  const vlessEd = byTag("VLESS-WS-ED");
  if (
    vlessEd?.transport?.type !== "ws" ||
    vlessEd?.transport?.path !== "/chat" ||
    vlessEd?.transport?.max_early_data !== 2048 ||
    vlessEd?.transport?.early_data_header_name !== "Sec-WebSocket-Protocol"
  ) {
    throw new Error(`Unexpected VLESS-WS-ED outbound: ${JSON.stringify(vlessEd)}`);
  }

  const trQuic = byTag("Trojan-QUIC-IPv6");
  if (trQuic?.server !== "2001:db8::11" || trQuic?.transport?.type !== "quic" || trQuic?.tls?.utls) {
    throw new Error(`Unexpected Trojan-QUIC-IPv6 outbound: ${JSON.stringify(trQuic)}`);
  }

  const hy2Bw = byTag("Hy2-NoUtls-BW");
  if (
    hy2Bw?.server !== "2001:db8::12" ||
    hy2Bw?.up_mbps !== 100 ||
    hy2Bw?.down_mbps !== 500 ||
    hy2Bw?.tls?.utls ||
    hy2Bw?.tls?.certificate_public_key_sha256 ||
    hy2Bw?.tls?.certificate_sha256
  ) {
    throw new Error(`Unexpected Hy2-NoUtls-BW outbound (pinSHA256 must not populate certificate_public_key_sha256 under 1.14): ${JSON.stringify(hy2Bw)}`);
  }

  const tuicFull = byTag("TUIC-Full");
  if (
    tuicFull?.server !== "2001:db8::13" ||
    tuicFull?.udp_relay_mode !== "quic" ||
    tuicFull?.zero_rtt_handshake !== true ||
    tuicFull?.heartbeat !== "15s" ||
    tuicFull?.tls?.disable_sni !== true ||
    tuicFull?.tls?.insecure !== true ||
    tuicFull?.tls?.alpn?.[0] !== "h3" ||
    tuicFull?.tls?.utls
  ) {
    throw new Error(`Unexpected TUIC-Full outbound: ${JSON.stringify(tuicFull)}`);
  }

  const anyPool = byTag("AnyTLS-Pool");
  if (
    anyPool?.idle_session_check_interval !== "20s" ||
    anyPool?.idle_session_timeout !== "45s" ||
    anyPool?.min_idle_session !== 3 ||
    anyPool?.tls?.utls
  ) {
    throw new Error(`Unexpected AnyTLS-Pool outbound: ${JSON.stringify(anyPool)}`);
  }

  const ssObfs = byTag("SS-Obfs-UoT");
  if (ssObfs?.plugin !== "obfs-local" || ssObfs?.plugin_opts !== "obfs=http;obfs-host=www.bing.com" || ssObfs?.udp_over_tcp !== true) {
    throw new Error(`Unexpected SS-Obfs-UoT outbound: ${JSON.stringify(ssObfs)}`);
  }

  const ssStlsLink = byTag("SS-STLS-Link");
  const stlsHalf = byTag(ssStlsLink?.detour);
  if (
    stlsHalf?.type !== "shadowtls" ||
    stlsHalf?.version !== 3 ||
    stlsHalf?.password !== "stls-pw" ||
    stlsHalf?.tls?.server_name !== "www.apple.com" ||
    stlsHalf?.tls?.utls?.fingerprint !== "chrome"
  ) {
    throw new Error(`Unexpected SS-STLS-Link pair: ${JSON.stringify({ ssStlsLink, stlsHalf })}`);
  }

  const vmessGrpc = byTag("VMess-gRPC-Link");
  if (
    vmessGrpc?.server !== "2001:db8::2" ||
    vmessGrpc?.transport?.type !== "grpc" ||
    vmessGrpc?.transport?.service_name !== "my-grpc-svc" ||
    vmessGrpc?.tls?.insecure !== true ||
    vmessGrpc?.tls?.alpn?.[0] !== "h2" ||
    vmessGrpc?.tls?.utls ||
    vmessGrpc?.global_padding !== true ||
    vmessGrpc?.authenticated_length !== true ||
    vmessGrpc?.packet_encoding !== "xudp"
  ) {
    throw new Error(`Unexpected VMess-gRPC-Link outbound: ${JSON.stringify(vmessGrpc)}`);
  }

  const vmessEd = byTag("VMess-WS-ED");
  if (vmessEd?.transport?.path !== "/ws" || vmessEd?.transport?.max_early_data !== 2048 || vmessEd?.tls?.utls?.fingerprint !== "firefox") {
    throw new Error(`Unexpected VMess-WS-ED outbound: ${JSON.stringify(vmessEd)}`);
  }

  const httpsOut = byTag("HTTPS-Link");
  const s4aOut = byTag("SOCKS4a-Link");
  const s5Out = byTag("SOCKS5-IPv6");
  const hy1Out = byTag("Hy1-Link");
  const naiveH2 = byTag("Naive-H2");
  const naiveQ = byTag("Naive-QUIC");
  const sshOut = byTag("SSH-Link");
  if (
    httpsOut?.type !== "http" || httpsOut?.tls?.enabled !== true || httpsOut?.path !== "/proxy" ||
    s4aOut?.version !== "4a" ||
    s5Out?.server !== "2001:db8::14" || s5Out?.udp_over_tcp !== true ||
    hy1Out?.type !== "hysteria" || hy1Out?.auth_str !== "hy1-auth" || hy1Out?.obfs !== "hy1-obfs" || hy1Out?.up_mbps !== 50 || hy1Out?.tls?.utls ||
    naiveH2?.type !== "naive" || naiveH2?.quic || naiveH2?.tls?.utls ||
    naiveQ?.type !== "naive" || naiveQ?.quic !== true || naiveQ?.tls?.utls ||
    sshOut?.type !== "ssh" || sshOut?.user !== "root" || sshOut?.server_port !== 2222
  ) {
    throw new Error("Unexpected extra share-link protocol outbounds");
  }

  // P1 & P2 mihomo YAML: httpupgrade via v2ray-http-upgrade, smux+brutal, SS obfs, Hy2 up/down,
  // TUIC heartbeat ms + reduce-rtt, AnyTLS pool, Snell, ECH, udp: false, http-opts path array, mieru warning.
  workshop.api.importText(`proxies:
  - name: YAML-Upgrade-Mux
    type: vless
    server: up-yaml.example.com
    port: 443
    uuid: 44444444-4444-4444-4444-444444444444
    tls: true
    udp: false
    network: ws
    ws-opts:
      path: /up-path
      v2ray-http-upgrade: true
      headers:
        Host: up.yaml.example
        X-Custom: abc
    smux:
      enabled: true
      protocol: h2mux
      max-connections: 8
      min-streams: 4
      padding: true
      brutal-opts:
        enabled: true
        up: 100 Mbps
        down: 500 Mbps
  - name: YAML-HTTP-ArrPath
    type: vmess
    server: h-yaml.example.com
    port: 80
    uuid: 55555555-5555-5555-5555-555555555555
    cipher: auto
    network: http
    http-opts:
      method: POST
      path:
        - /first
        - /second
      headers:
        Host: h.yaml.example
  - name: YAML-SS-Obfs
    type: ss
    server: ss-yaml.example.com
    port: 8388
    cipher: 2022-blake3-chacha20-poly1305
    password: ss-yaml-pw
    udp-over-tcp: true
    plugin: obfs
    plugin-opts:
      mode: tls
      host: www.bing.com
  - name: YAML-Hy2-BW
    type: hysteria2
    server: hy2-bw.example.com
    port: 443
    password: pw
    up: 100 Mbps
    down: 1 Gbps
  - name: YAML-TUIC-Full
    type: tuic
    server: tuic-y.example.com
    port: 443
    uuid: 66666666-6666-6666-6666-666666666666
    password: tpw
    udp-relay-mode: quic
    reduce-rtt: true
    heartbeat-interval: 10000
    disable-sni: true
    alpn:
      - h3
  - name: YAML-Snell-v4
    type: snell
    server: snell.example.com
    port: 443
    psk: snell-secret-key
    version: 4
    obfs-opts:
      mode: http
      host: bing.com
  - name: YAML-Mieru-Warn
    type: mieru
    server: mieru.example.com
    port: 443
    username: muser
    password: mpass
`, "compat.yaml");

  const yUp = byTag("YAML-Upgrade-Mux");
  if (
    yUp?.network !== "tcp" ||
    yUp?.transport?.type !== "httpupgrade" ||
    yUp?.transport?.host !== "up.yaml.example" ||
    yUp?.transport?.headers?.["X-Custom"] !== "abc" ||
    yUp?.multiplex?.protocol !== "h2mux" ||
    yUp?.multiplex?.min_streams !== 4 ||
    yUp?.multiplex?.padding !== true ||
    yUp?.multiplex?.brutal?.up_mbps !== 100 ||
    yUp?.multiplex?.brutal?.down_mbps !== 500
  ) {
    throw new Error(`Unexpected YAML-Upgrade-Mux outbound: ${JSON.stringify(yUp)}`);
  }

  const yHttp = byTag("YAML-HTTP-ArrPath");
  if (yHttp?.transport?.type !== "http" || yHttp?.transport?.path !== "/first" || yHttp?.transport?.method !== "POST") {
    throw new Error(`Unexpected YAML-HTTP-ArrPath outbound: ${JSON.stringify(yHttp)}`);
  }

  const ySs = byTag("YAML-SS-Obfs");
  if (ySs?.method !== "2022-blake3-chacha20-poly1305" || ySs?.plugin !== "obfs-local" || ySs?.plugin_opts !== "obfs=tls;obfs-host=www.bing.com" || ySs?.udp_over_tcp !== true) {
    throw new Error(`Unexpected YAML-SS-Obfs outbound: ${JSON.stringify(ySs)}`);
  }

  const yHy2 = byTag("YAML-Hy2-BW");
  if (yHy2?.up_mbps !== 100 || yHy2?.down_mbps !== 1000 || yHy2?.tls?.utls) {
    throw new Error(`Unexpected YAML-Hy2-BW outbound: ${JSON.stringify(yHy2)}`);
  }

  const yTuic = byTag("YAML-TUIC-Full");
  if (yTuic?.udp_relay_mode !== "quic" || yTuic?.zero_rtt_handshake !== true || yTuic?.heartbeat !== "10s" || yTuic?.tls?.disable_sni !== true || yTuic?.tls?.utls) {
    throw new Error(`Unexpected YAML-TUIC-Full outbound: ${JSON.stringify(yTuic)}`);
  }

  const ySnell = byTag("YAML-Snell-v4");
  if (ySnell?.type !== "snell" || ySnell?.psk !== "snell-secret-key" || ySnell?.version !== 4 || ySnell?.obfs_mode !== "http" || ySnell?.obfs_host !== "bing.com") {
    throw new Error(`Unexpected YAML-Snell-v4 outbound: ${JSON.stringify(ySnell)}`);
  }

  const yMieru = byTag("YAML-Mieru-Warn");
  if (yMieru?.username !== "muser" || yMieru?.password !== "mpass") {
    throw new Error(`Expected mieru credentials to emit cleanly: ${JSON.stringify(yMieru)}`);
  }

  // P0 + P2 JSON lossless round-trip: tls.enabled=false stays off; single object import;
  // Dial Fields, advanced TLS (min_version, cipher_suites, client_key, ECH), Tor, and extra protocol fields survive round-trip.
  workshop.api.importText(JSON.stringify({
    type: "vless",
    tag: "JSON-NoTls-Extra",
    server: "notls.example.com",
    server_port: 80,
    uuid: "77777777-7777-7777-7777-777777777777",
    packet_encoding: "",
    tcp_fast_open: true,
    connect_timeout: "5s",
    tls: { enabled: false },
  }), "single.json");

  workshop.api.importText(JSON.stringify([
    {
      type: "trojan",
      tag: "JSON-Adv-TLS",
      server: "adv.example.com",
      server_port: 443,
      password: "adv-pw",
      tcp_multi_path: true,
      tls: {
        enabled: true,
        server_name: "adv.example.com",
        min_version: "1.3",
        curve_preferences: ["X25519MLKEM768", "X25519"],
        fragment: true,
        record_fragment: true,
        client_key: "SECRET-CLIENT-KEY",
        ech: {
          enabled: true,
          config: ["-----BEGIN ECH CONFIGS-----", "AAAA", "-----END ECH CONFIGS-----"],
          query_server_name: "ech.example.com",
        },
      },
      transport: {
        type: "grpc",
        service_name: "svc",
        idle_timeout: "15s",
        ping_timeout: "15s",
        permit_without_stream: true,
      },
    },
    {
      type: "tor",
      tag: "JSON-Tor",
      executable_path: "/usr/bin/tor",
    },
  ]), "array.json");

  const jsonNoTls = byTag("JSON-NoTls-Extra");
  if (
    jsonNoTls?.tls ||
    "packet_encoding" in (jsonNoTls || {}) ||
    jsonNoTls?.tcp_fast_open !== true ||
    jsonNoTls?.connect_timeout !== "5s"
  ) {
    throw new Error(`Unexpected JSON-NoTls-Extra outbound: ${JSON.stringify(jsonNoTls)}`);
  }

  const jsonAdv = byTag("JSON-Adv-TLS");
  if (
    jsonAdv?.tcp_multi_path !== true ||
    jsonAdv?.tls?.min_version !== "1.3" ||
    JSON.stringify(jsonAdv?.tls?.curve_preferences) !== '["X25519MLKEM768","X25519"]' ||
    jsonAdv?.tls?.fragment !== true ||
    jsonAdv?.tls?.record_fragment !== true ||
    jsonAdv?.tls?.client_key !== "SECRET-CLIENT-KEY" ||
    jsonAdv?.tls?.ech?.enabled !== true ||
    jsonAdv?.tls?.ech?.query_server_name !== "ech.example.com" ||
    jsonAdv?.transport?.idle_timeout !== "15s" ||
    jsonAdv?.transport?.permit_without_stream !== true
  ) {
    throw new Error(`Unexpected JSON-Adv-TLS outbound: ${JSON.stringify(jsonAdv)}`);
  }

  const jsonTor = byTag("JSON-Tor");
  if (jsonTor?.type !== "tor" || "server" in (jsonTor || {}) || jsonTor?.executable_path !== "/usr/bin/tor") {
    throw new Error(`Unexpected JSON-Tor outbound: ${JSON.stringify(jsonTor)}`);
  }

  // Validation warnings for mieru and SS udp_over_tcp + multiplex conflict.
  workshop.api.saveItem("nodes", null, {
    tag: "SS-Conflict",
    type: "shadowsocks",
    server: "conflict.example.com",
    serverPort: 8388,
    method: "aes-128-gcm",
    password: "pw",
    udpOverTcp: true,
    multiplexEnabled: true,
    extraJson: "{not-json",
  });
  const compatWarnings = workshop.api.validateConfig(workshop.api.buildConfig()).join("\n");
  if (
    !compatWarnings.includes("YAML-Mieru-Warn") ||
    !compatWarnings.includes("不是官方 sing-box 原生支持的出站类型") ||
    !compatWarnings.includes("udp_over_tcp 与 multiplex 冲突") ||
    !compatWarnings.includes("高级透传 JSON")
  ) {
    throw new Error(`Expected compatibility validation warnings, got: ${compatWarnings}`);
  }

  // MCP redaction covers new secrets (psk, client_key inside extraJson).
  const tools = workshopMcp.createWorkshopTools();
  const describeSnell = tools.find((tool) => tool.name === "describe_item").run(workshop.api, {
    kind: "nodes",
    id: workshop.api.getState().nodes.find((node) => node.tag === "YAML-Snell-v4").id,
  });
  const describeAdv = tools.find((tool) => tool.name === "describe_item").run(workshop.api, {
    kind: "nodes",
    id: workshop.api.getState().nodes.find((node) => node.tag === "JSON-Adv-TLS").id,
  });
  if (
    describeSnell.fields.find((f) => f.path === "psk")?.value !== "<hidden>" ||
    String(describeAdv.fields.find((f) => f.path === "extraJson")?.value || "").includes("SECRET-CLIENT-KEY")
  ) {
    throw new Error("Expected MCP describe_item to redact snell psk and secrets inside extraJson");
  }

  // Create-node form completeness: Snell v6 mode, Hy2 bbr_profile, HTTP disable_version_fallback,
  // Tor fields, SSH host_key/client_version, Hysteria v1 auth/windows, UoT v1, TLS version/cert/pin,
  // Dial fields, and Multiplex max_streams mode (max_connections=0).
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-Snell-v6",
    type: "snell",
    server: "snell6.example.com",
    serverPort: 443,
    psk: "snell-v6-secret-key",
    snellVersion: 6,
    snellMode: "unshaped",
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-Snell-v6-ShortPsk",
    type: "snell",
    server: "snell6-bad.example.com",
    serverPort: 443,
    psk: "short",
    snellVersion: 6,
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-Hy2-BBR",
    type: "hysteria2",
    server: "hy2-bbr.example.com",
    serverPort: 443,
    password: "pw",
    bbrProfile: "aggressive",
    tlsCertSha256: "0bHCu60fa7aTSpNQRQ9k3GJfCauwEL8C50K5MvjyNR4=, 19BF2EA5E000A5DCAA46816795B796A7C8658608E4F9ED83203427CCC191C31D",
    tlsMinVersion: "1.3",
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-HTTP2-NoFallback",
    type: "http",
    server: "h2.example.com",
    serverPort: 443,
    tlsEnabled: true,
    httpVersion: "2",
    httpDisableVersionFallback: true,
    httpPath: "/ignored-for-h2",
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-Tor",
    type: "tor",
    torExecutablePath: "/usr/bin/tor",
    torDataDirectory: "/var/lib/tor",
    torExtraArgs: "--quiet --sandbox",
    torrc: "ClientOnly: 1\nExitNodes: {us}",
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-SSH",
    type: "ssh",
    server: "ssh2.example.com",
    serverPort: 22,
    username: "ops",
    sshHostKey: "ssh-ed25519 AAAA1\nssh-ed25519 AAAA2",
    sshHostKeyAlgorithms: "ssh-ed25519, rsa-sha2-512",
    sshClientVersion: "SSH-2.0-OpenSSH_9.0",
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-Hy1-Adv",
    type: "hysteria",
    server: "hy1-adv.example.com",
    serverPort: 443,
    hysteriaAuth: "YWJjZGVm",
    upMbps: 50,
    downMbps: 200,
    recvWindowConn: 15728640,
    recvWindow: 67108864,
    disableMtuDiscovery: true,
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-SS-UoTv1",
    type: "shadowsocks",
    server: "ss-uot.example.com",
    serverPort: 8388,
    method: "aes-256-gcm",
    password: "pw",
    udpOverTcp: true,
    udpOverTcpVersion: "1",
    connectTimeout: "8s",
    tcpFastOpen: true,
    tcpMultiPath: true,
    udpFragment: "false",
  });
  workshop.api.saveItem("nodes", null, {
    tag: "Manual-VLESS-MaxStreams",
    type: "vless",
    server: "mux.example.com",
    serverPort: 443,
    uuid: "88888888-8888-8888-8888-888888888888",
    tlsEnabled: true,
    tlsMinVersion: "1.3",
    tlsMaxVersion: "1.2",
    multiplexEnabled: true,
    multiplexProtocol: "h2mux",
    multiplexMaxConnections: 0,
    multiplexMaxStreams: 16,
  });

  const mSnell6 = byTag("Manual-Snell-v6");
  const mHy2Bbr = byTag("Manual-Hy2-BBR");
  const mHttp2 = byTag("Manual-HTTP2-NoFallback");
  const mTor = byTag("Manual-Tor");
  const mSsh = byTag("Manual-SSH");
  const mHy1 = byTag("Manual-Hy1-Adv");
  const mSsUot = byTag("Manual-SS-UoTv1");
  const mMuxStreams = byTag("Manual-VLESS-MaxStreams");

  if (
    mSnell6?.version !== 6 || mSnell6?.mode !== "unshaped" || "obfs_mode" in mSnell6 ||
    mHy2Bbr?.bbr_profile !== "aggressive" || JSON.stringify(mHy2Bbr?.tls?.certificate_public_key_sha256) !== '["0bHCu60fa7aTSpNQRQ9k3GJfCauwEL8C50K5MvjyNR4="]' ||
    "version" in (mHttp2 || {}) || "disable_version_fallback" in (mHttp2 || {}) ||
    mTor?.executable_path !== "/usr/bin/tor" || mTor?.data_directory !== "/var/lib/tor" || JSON.stringify(mTor?.extra_args) !== '["--quiet","--sandbox"]' || mTor?.torrc?.ClientOnly !== "1" ||
    JSON.stringify(mSsh?.host_key) !== '["ssh-ed25519 AAAA1","ssh-ed25519 AAAA2"]' || mSsh?.client_version !== "SSH-2.0-OpenSSH_9.0" ||
    mHy1?.auth !== "YWJjZGVm" || mHy1?.recv_window_conn !== 15728640 || mHy1?.recv_window !== 67108864 || mHy1?.disable_mtu_discovery !== true ||
    JSON.stringify(mSsUot?.udp_over_tcp) !== '{"enabled":true,"version":1}' || mSsUot?.connect_timeout !== "8s" || mSsUot?.tcp_fast_open !== true || mSsUot?.tcp_multi_path !== true || mSsUot?.udp_fragment !== false ||
    mMuxStreams?.multiplex?.max_streams !== 16 || "max_connections" in (mMuxStreams?.multiplex || {})
  ) {
    throw new Error("Unexpected manual node creation outbound output");
  }

  const manualWarnings = workshop.api.validateConfig(workshop.api.buildConfig()).join("\n");
  if (
    !manualWarnings.includes("12–255 字节") ||
    !manualWarnings.includes("TLS 最低版本") ||
    !manualWarnings.includes("disable_version_fallback 需要 sing-box 1.15+") ||
    !manualWarnings.includes("整张证书指纹") ||
    !manualWarnings.includes("64 位 Hex")
  ) {
    throw new Error(`Expected Snell v6 psk, TLS min>max, HTTP 1.15+ and pinSHA256 warnings, got: ${manualWarnings}`);
  }
  workshop.api.applyValues({ "meta.version": "1.15.x" });
  const mHttp2In115 = byTag("Manual-HTTP2-NoFallback");
  const hy2PinIn115 = byTag("Hy2-NoUtls-BW");
  const expectedHy2CertB64 = Buffer.from("19BF2EA5E000A5DCAA46816795B796A7C8658608E4F9ED83203427CCC191C31D", "hex").toString("base64");
  if (
    mHttp2In115?.version !== 2 || mHttp2In115?.disable_version_fallback !== true || "path" in mHttp2In115 ||
    JSON.stringify(hy2PinIn115?.tls?.certificate_sha256) !== JSON.stringify([expectedHy2CertB64]) ||
    hy2PinIn115?.tls?.certificate_public_key_sha256
  ) {
    throw new Error(`Expected HTTP 1.15+ fields and Hysteria2 pinSHA256->certificate_sha256 Base64 under 1.15.x: ${JSON.stringify({ mHttp2In115, hy2PinIn115 })}`);
  }
  const describeHy1 = tools.find((tool) => tool.name === "describe_item").run(workshop.api, {
    kind: "nodes",
    id: workshop.api.getState().nodes.find((node) => node.tag === "Manual-Hy1-Adv").id,
  });
  if (describeHy1.fields.find((f) => f.path === "hysteriaAuth")?.value !== "<hidden>") {
    throw new Error("Expected MCP describe_item to redact hysteriaAuth");
  }
}

// Share-link edge cases across protocols (obfs=none/xplus, colon passwords, SS encoding,
// SOCKS Base64, VMess TCP+HTTP / multi-host SNI / URI format, VLESS headerType/grpc path/xhttp/encryption,
// TUIC case/hyphen/colon normalization, ShadowTLS Base64 JSON).
{
  const workshop = await createHeadlessWorkshop();
  const byTag = (tag) => workshop.api.buildConfig().outbounds.find((item) => item.tag === tag);

  const ssRawPct = Buffer.from("aes-256-gcm:pw%20raw").toString("base64");
  const socksB64User = Buffer.from("suser:s:pass").toString("base64");
  const socksB64Whole = Buffer.from("wuser:wpass@socks-whole.example.com:1088").toString("base64");
  const stlsB64Json = Buffer.from(JSON.stringify({ version: 3, password: "stls-json-pw", host: "stls.apple.com" })).toString("base64");
  const vmessTcpHttp = Buffer.from(JSON.stringify({
    ps: "VMess-TCP-HTTP-MultiHost",
    add: "vm-http.example.com",
    port: 443,
    id: "cccccccc-cccc-cccc-cccc-cccccccccccc",
    net: "tcp",
    type: "http",
    host: "a.example.com,b.example.com",
    path: "/fake",
    tls: "tls",
  })).toString("base64");
  const vmessUriB64 = Buffer.from("auto:dddddddd-dddd-dddd-dddd-dddddddddddd@vm-uri.example.com:443").toString("base64");

  workshop.api.importText([
    // 1. Hysteria v1 obfs=none / obfs=xplus must NOT become obfs password
    "hysteria://hy1-clean.example.com:443?protocol=udp&auth=hy1-pw&obfs=none&upmbps=50&downmbps=100#Hy1-Obfs-None",
    "hysteria://hy1-xplus.example.com:443?protocol=wechat-video&auth=hy1-pw&obfs=xplus&upmbps=50&downmbps=100#Hy1-Obfs-XplusOnly",
    // 2. Trojan & AnyTLS passwords with literal colon
    "trojan://user:secretpass@tr-colon.example.com:443?sni=tr.example.com&type=grpc&path=my-tr-svc#Trojan-Colon-GrpcPath",
    "anytls://anyuser:anypass@any-colon.example.com:443?sni=any.example.com#AnyTLS-Colon",
    // 3. SS: Base64 raw password with %20 must not be double-decoded; %3A in plain userinfo must not trigger Base64
    `ss://${ssRawPct}@ss-b64.example.com:8388#SS-B64-NoDoubleDecode`,
    "ss://2022-blake3-aes-128-gcm%3AkeyA%3AkeyB@ss-pct.example.com:8388#SS-Pct3A",
    // 4. SOCKS Base64 formats
    `socks://${socksB64User}@socks-u.example.com:1080#SOCKS-B64-User`,
    `socks://${socksB64Whole}#SOCKS-B64-Whole`,
    // 5. VMess TCP+HTTP masquerade + multi-host SNI + Shadowrocket URI format
    `vmess://${vmessTcpHttp}`,
    `vmess://${vmessUriB64}?remarks=VMess-URI-Format&obfs=websocket&path=/sr&obfsParam=sr.example.com&tls=1`,
    // 6. VLESS: tcp+headerType=http, xtls security, unsupported xhttp & non-none encryption warnings
    "vless://11111111-1111-1111-1111-111111111111@v-http.example.com:80?type=tcp&headerType=http&host=h1.example.com&path=/v#VLESS-HeaderHttp",
    "vless://22222222-2222-2222-2222-222222222222@v-xtls.example.com:443?security=xtls&sni=xtls.example.com#VLESS-XTLS",
    "vless://33333333-3333-3333-3333-333333333333@v-unsup.example.com:443?security=tls&type=xhttp&encryption=mlkem768#VLESS-Unsupported",
    // 7. TUIC: uppercase/hyphen enums, encoded colon + password, heartbeat ms
    "tuic://44444444-4444-4444-4444-444444444444%3Ap1:p2@tuic-norm.example.com:443?sni=tuic.example.com&congestion_control=New-Reno&udp_relay_mode=QUIC&heartbeat=10000#TUIC-Norm",
    // 8. ShadowTLS Base64 JSON userinfo
    `shadowtls://${stlsB64Json}@stls-b64.example.com:443#STLS-B64`,
  ].join("\n"), "edge-links.txt");

  const hy1None = byTag("Hy1-Obfs-None");
  const hy1Xplus = byTag("Hy1-Obfs-XplusOnly");
  const trColon = byTag("Trojan-Colon-GrpcPath");
  const anyColon = byTag("AnyTLS-Colon");
  const ssB64 = byTag("SS-B64-NoDoubleDecode");
  const ssPct = byTag("SS-Pct3A");
  const socksU = byTag("SOCKS-B64-User");
  const socksW = byTag("SOCKS-B64-Whole");
  const vmTcpHttp = byTag("VMess-TCP-HTTP-MultiHost");
  const vmUri = byTag("VMess-URI-Format");
  const vlHttp = byTag("VLESS-HeaderHttp");
  const vlXtls = byTag("VLESS-XTLS");
  const tuicNorm = byTag("TUIC-Norm");
  const stlsB64 = byTag("STLS-B64");

  if (
    "obfs" in (hy1None || {}) || "obfs" in (hy1Xplus || {}) ||
    trColon?.password !== "user:secretpass" || trColon?.transport?.type !== "grpc" || trColon?.transport?.service_name !== "my-tr-svc" ||
    anyColon?.password !== "anyuser:anypass" ||
    ssB64?.password !== "pw%20raw" ||
    ssPct?.method !== "2022-blake3-aes-128-gcm" || ssPct?.password !== "keyA:keyB" ||
    socksU?.username !== "suser" || socksU?.password !== "s:pass" ||
    socksW?.server !== "socks-whole.example.com" || socksW?.server_port !== 1088 || socksW?.username !== "wuser" || socksW?.password !== "wpass" ||
    vmTcpHttp?.transport?.type !== "http" || vmTcpHttp?.tls?.server_name !== "a.example.com" ||
    vmUri?.server !== "vm-uri.example.com" || vmUri?.transport?.type !== "ws" || vmUri?.transport?.path !== "/sr" || vmUri?.tls?.server_name !== "sr.example.com" ||
    vlHttp?.transport?.type !== "http" || vlHttp?.transport?.path !== "/v" ||
    vlXtls?.tls?.enabled !== true ||
    tuicNorm?.uuid !== "44444444-4444-4444-4444-444444444444" || tuicNorm?.password !== "p1:p2" || tuicNorm?.congestion_control !== "new_reno" || tuicNorm?.udp_relay_mode !== "quic" || tuicNorm?.heartbeat !== "10s" ||
    stlsB64?.version !== 3 || stlsB64?.password !== "stls-json-pw" || stlsB64?.tls?.server_name !== "stls.apple.com"
  ) {
    throw new Error(`Unexpected share-link edge case result: ${JSON.stringify({ hy1None, hy1Xplus, trColon, anyColon, ssB64, ssPct, socksU, socksW, vmTcpHttp, vmUri, vlHttp, vlXtls, tuicNorm, stlsB64 })}`);
  }

  const edgeWarnings = workshop.api.validateConfig(workshop.api.buildConfig()).join("\n");
  if (
    !edgeWarnings.includes("wechat-video") ||
    !edgeWarnings.includes('传输协议 "xhttp"') ||
    !edgeWarnings.includes('VLESS encryption="mlkem768"')
  ) {
    throw new Error(`Expected unsupported share-link protocol warnings, got: ${edgeWarnings}`);
  }
}

// mihomo YAML parser & proxy mapping edge cases:
// proxy-groups before proxies, colon inside list items (20000:50000), block scalar (|),
// single-quote '' escape, SS shadow-tls preserving dialer-proxy + tfo, smux max-streams only,
// httpupgrade no duplicate Host header, TUIC case/hyphen + v4 token warning, Hysteria v1 fields,
// Snell v6 mode, SSH host-key/client-version/private-key, default ports for socks/ssh, unsupported xhttp/encryption warnings.
{
  const workshop = await createHeadlessWorkshop();
  const byTag = (tag) => workshop.api.buildConfig().outbounds.find((item) => item.tag === tag);

  workshop.api.importText(`
proxy-groups:
  - name: PROXY
    type: select
    proxies:
      - 'Bob''s Hy2'
      - SS-Chain

proxies:
  - name: 'Bob''s Hy2'
    type: hysteria2
    server: hy2-colon.example.com
    ports:
      - 20000:50000
      - 60000:61000
    password: hy2-pw
    bbr-profile: conservative
    tfo: true
    mptcp: true
    fingerprint: 19BF2EA5E000A5DCAA46816795B796A7C8658608E4F9ED83203427CCC191C31D
    certificate: |
      -----BEGIN CERTIFICATE-----
      MIIBTEST
      -----END CERTIFICATE-----
  - name: Landing-Socks
    type: socks5
    server: socks-default.example.com
    udp-over-tcp: true
    udp-over-tcp-version: 1
  - name: SS-Chain
    type: ss
    server: stls-chain.example.com
    port: 443
    cipher: 2022-blake3-aes-128-gcm
    password: ss-pw
    tfo: true
    dialer-proxy: Landing-Socks
    plugin: shadow-tls
    plugin-opts:
      host: www.apple.com
      password: stls-pw
      version: 3
  - name: VLESS-Smux-MaxStreams
    type: vless
    server: mux-y.example.com
    port: 443
    uuid: 11111111-1111-1111-1111-111111111111
    tls: true
    network: ws
    ws-opts:
      path: /u
      v2ray-http-upgrade: true
      headers:
        Host: up.example.com
        X-Tag: ok
    smux:
      enabled: true
      protocol: h2mux
      max-streams: 16
  - name: TUIC-Case-Norm
    type: tuic
    server: tuic-c.example.com
    port: 443
    uuid: 22222222-2222-2222-2222-222222222222
    password: tpw
    congestion-controller: New-Reno
    udp-relay-mode: QUIC
  - name: TUIC-v4-Warn
    type: tuic
    server: tuic-v4.example.com
    port: 443
    token: legacy-token
  - name: Hy1-YAML-Full
    type: hysteria
    server: hy1-y.example.com
    port: 443
    auth: YWJjZGVm
    obfs: none
    up: 50 Mbps
    down: 200 Mbps
    recv-window-conn: 15728640
    recv-window: 67108864
    disable-mtu-discovery: true
    protocol: faketcp
  - name: Snell-v6-YAML
    type: snell
    server: snell6-y.example.com
    port: 443
    psk: snell-v6-secret-key
    version: 6
    mode: unshaped
  - name: SSH-YAML-PEM
    type: ssh
    server: ssh-y.example.com
    username: ops
    client-version: SSH-2.0-OpenSSH_9.0
    host-key:
      - ssh-ed25519 AAAA1
    host-key-algorithms:
      - ssh-ed25519
    private-key: |
      -----BEGIN OPENSSH PRIVATE KEY-----
      TESTKEY
      -----END OPENSSH PRIVATE KEY-----
  - name: VLESS-YAML-Unsup
    type: vless
    server: unsup-y.example.com
    port: 443
    uuid: 33333333-3333-3333-3333-333333333333
    tls: true
    network: xhttp
    encryption: mlkem768
`, "advanced-mihomo.yaml");

  const hy2Colon = byTag("Bob-s-Hy2");
  const landing = byTag("Landing-Socks");
  const ssChain = byTag("SS-Chain");
  const stlsChain = byTag(ssChain?.detour);
  const muxStreams = byTag("VLESS-Smux-MaxStreams");
  const tuicCase = byTag("TUIC-Case-Norm");
  const hy1Full = byTag("Hy1-YAML-Full");
  const snell6 = byTag("Snell-v6-YAML");
  const sshPem = byTag("SSH-YAML-PEM");

  if (
    !hy2Colon ||
    JSON.stringify(hy2Colon.server_ports) !== '["20000:50000","60000:61000"]' ||
    hy2Colon.bbr_profile !== "conservative" ||
    hy2Colon.tcp_fast_open !== true ||
    hy2Colon.tcp_multi_path !== true ||
    !hy2Colon.tls?.certificate?.[0]?.includes("BEGIN CERTIFICATE") ||
    landing?.server_port !== 1080 ||
    JSON.stringify(landing?.udp_over_tcp) !== '{"enabled":true,"version":1}' ||
    stlsChain?.type !== "shadowtls" ||
    stlsChain?.detour !== "Landing-Socks" ||
    "tcp_fast_open" in (ssChain || {}) ||
    muxStreams?.transport?.type !== "httpupgrade" ||
    muxStreams?.transport?.host !== "up.example.com" ||
    "Host" in (muxStreams?.transport?.headers || {}) ||
    muxStreams?.transport?.headers?.["X-Tag"] !== "ok" ||
    muxStreams?.multiplex?.max_streams !== 16 ||
    "max_connections" in (muxStreams?.multiplex || {}) ||
    tuicCase?.congestion_control !== "new_reno" ||
    tuicCase?.udp_relay_mode !== "quic" ||
    hy1Full?.auth !== "YWJjZGVm" ||
    "obfs" in (hy1Full || {}) ||
    hy1Full?.recv_window_conn !== 15728640 ||
    hy1Full?.disable_mtu_discovery !== true ||
    snell6?.version !== 6 || snell6?.mode !== "unshaped" ||
    sshPem?.server_port !== 22 ||
    sshPem?.client_version !== "SSH-2.0-OpenSSH_9.0" ||
    sshPem?.host_key?.[0] !== "ssh-ed25519 AAAA1" ||
    !sshPem?.private_key?.includes("BEGIN OPENSSH PRIVATE KEY")
  ) {
    throw new Error(`Unexpected mihomo YAML edge case result: ${JSON.stringify({ hy2Colon, landing, ssChain, stlsChain, muxStreams, tuicCase, hy1Full, snell6, sshPem })}`);
  }

  const yamlWarnings = workshop.api.validateConfig(workshop.api.buildConfig()).join("\n");
  if (
    !yamlWarnings.includes("TUIC v4") ||
    !yamlWarnings.includes("faketcp") ||
    !yamlWarnings.includes('传输协议 "xhttp"') ||
    !yamlWarnings.includes('VLESS encryption="mlkem768"') ||
    !yamlWarnings.includes("整张证书指纹")
  ) {
    throw new Error(`Expected mihomo YAML edge case warnings, got: ${yamlWarnings}`);
  }
}

console.log("smoke test passed");
