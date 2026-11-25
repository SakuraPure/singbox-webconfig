(function () {
  "use strict";

  // Embedded in the desktop client (desktop/), the same-origin parent page
  // exposes a host object; each workshop profile keeps its own saved state.
  const embedHost = (() => {
    try {
      return window.parent && window.parent !== window ? window.parent.__SINGBOX_CLIENT_HOST__ || null : null;
    } catch (error) {
      return null;
    }
  })();
  const embedProfileId = embedHost ? new URLSearchParams(window.location?.search || "").get("profile") || "" : "";
  const STORAGE_KEY = `singbox-webconfig-state-v1${embedProfileId ? `:${embedProfileId}` : ""}`;
  // UI preference for the standalone page, kept apart from the config state.
  const THEME_KEY = "singbox-webconfig-theme";
  const THEME_LABELS = { system: "跟随系统", light: "浅色", dark: "深色" };
  const ALL_NODES_FOLDER = "all";
  const UNCATEGORIZED_FOLDER = "uncategorized";
  const RULESET_HUB_URL = "https://github.com/GUI-for-Cores/Ruleset-Hub/releases/download/latest/sing-full.json";
  const RULESET_HUB_FETCH_TIMEOUT = 10000;
  const RULESET_HUB_PAGE_SIZE = 12;
  const BUILTIN_RULESET_HUB = {
    geosite: "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@sing/geo/geosite/",
    geoip: "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@sing/geo/geoip/",
    list: [
      { name: "cn", type: "geosite", count: 112060 },
      { name: "geolocation-!cn", type: "geosite", count: 26937 },
      { name: "category-companies", type: "geosite", count: 8618 },
      { name: "category-porn", type: "geosite", count: 6654 },
      { name: "geolocation-cn", type: "geosite", count: 4867 },
      { name: "gfw", type: "geosite", count: 4325 },
      { name: "category-entertainment", type: "geosite", count: 2013 },
      { name: "apple", type: "geosite", count: 1787 },
      { name: "category-media", type: "geosite", count: 1581 },
      { name: "category-ecommerce", type: "geosite", count: 1299 },
      { name: "category-games", type: "geosite", count: 1092 },
      { name: "google", type: "geosite", count: 1071 },
      { name: "bytedance", type: "geosite", count: 929 },
      { name: "category-ads-all", type: "geosite", count: 901 },
      { name: "microsoft", type: "geosite", count: 749 },
      { name: "tencent", type: "geosite", count: 675 },
      { name: "category-dev", type: "geosite", count: 628 },
      { name: "category-social-media-!cn", type: "geosite", count: 626 },
      { name: "netflix", type: "geosite", count: 77 },
      { name: "github", type: "geosite", count: 63 },
      { name: "youtube", type: "geosite", count: 37 },
      { name: "openai", type: "geosite", count: 18 },
      { name: "telegram", type: "geosite", count: 15 },
      { name: "us", type: "geoip", count: 350454 },
      { name: "de", type: "geoip", count: 70209 },
      { name: "gb", type: "geoip", count: 49664 },
      { name: "fr", type: "geoip", count: 39334 },
      { name: "jp", type: "geoip", count: 18042 },
      { name: "hk", type: "geoip", count: 16132 },
      { name: "sg", type: "geoip", count: 13506 },
    ],
  };
  const DEFAULT_RULESET_HUB = window.__RULESET_HUB_DATA__ && Array.isArray(window.__RULESET_HUB_DATA__.list)
    ? window.__RULESET_HUB_DATA__
    : BUILTIN_RULESET_HUB;
  // Clash API mode names; "Rule" is sing-box's default_mode.
  const CLASH_MODE_DIRECT = "Direct";
  const CLASH_MODE_GLOBAL = "Global";
  const RULE_REORDER_LONG_PRESS_MS = 450;
  const RULE_REORDER_MOVE_THRESHOLD = 8;

  const views = [
    { id: "overview", label: "总览", icon: "overview", title: "工作台", eyebrow: "配置总览", section: "配置" },
    { id: "nodes", label: "节点", icon: "nodes", title: "节点管理", eyebrow: "导入与自定义", section: "配置" },
    { id: "subscriptions", label: "订阅", icon: "subscriptions", title: "订阅链接", eyebrow: "来源管理", section: "配置" },
    { id: "groups", label: "分流组", icon: "groups", title: "分流组", eyebrow: "selector 与 urltest", section: "配置" },
    { id: "rules", label: "规则", icon: "rules", title: "规则与规则集", eyebrow: "可视化路由", section: "配置" },
    { id: "dns", label: "DNS", icon: "dns", title: "DNS 架构", eyebrow: "服务器与解析规则", section: "配置" },
    { id: "settings", label: "设置", icon: "settings", title: "高级设置", eyebrow: "入站与实验功能", section: "配置" },
    { id: "wiki", label: "Wiki", icon: "wiki", title: "配置 Wiki", eyebrow: "概念、字段与排错", section: "参考" },
    { id: "mcp", label: "MCP", icon: "mcp", title: "MCP 接入", eyebrow: "让 AI 助手编辑配置", section: "参考" },
    { id: "labs", label: "实验室", icon: "labs", title: "实验室", eyebrow: "实验性功能", section: "参考" },
  ];

  // Lucide-style stroke icons, rendered inline so the page stays dependency-free.
  const ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    overview: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
    nodes: '<rect x="2" y="3" width="20" height="8" rx="2"/><rect x="2" y="13" width="20" height="8" rx="2"/><path d="M6 7h.01M6 17h.01"/>',
    subscriptions: '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/>',
    groups: '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    rules: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
    dns: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    wiki: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    mcp: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
    labs: '<path d="M9 3h6"/><path d="M10 3v6l-5.6 9.6A2 2 0 0 0 6.1 21h11.8a2 2 0 0 0 1.7-2.4L14 9V3"/><path d="M7 15h10"/>',
    edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    format: '<path d="M21 6H3M15 12H3M17 18H3"/>',
  };

  function icon(name) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
  }

  function iconButton(name, title, attrs, extraClass = "") {
    return `<button class="icon-button ${extraClass}" title="${escapeAttr(title)}" aria-label="${escapeAttr(title)}" ${attrs}>${icon(name)}</button>`;
  }

  const outboundTypes = [
    { value: "shadowsocks", label: "Shadowsocks" },
    { value: "vmess", label: "VMess" },
    { value: "vless", label: "VLESS" },
    { value: "trojan", label: "Trojan" },
    { value: "hysteria2", label: "Hysteria2" },
    { value: "tuic", label: "TUIC" },
    { value: "socks", label: "SOCKS" },
    { value: "http", label: "HTTP" },
    { value: "anytls", label: "AnyTLS" },
    { value: "mieru", label: "Mieru" },
    { value: "shadowtls", label: "ShadowTLS" },
  ];

  // 这些协议在 sing-box 中强制要求 TLS（缺 tls 会在启动时报 TLS required），
  // 定义在此处以保证初始 normalizeState() 时已初始化。
  const tlsRequiredProtocols = new Set(["trojan", "hysteria2", "tuic", "anytls", "shadowtls"]);

  // ShadowTLS only carries another node's traffic (that node chains to it via detour);
  // selecting it directly in a group would not proxy anything.
  function isTransportOnlyNode(node) {
    return node?.type === "shadowtls";
  }

  const strategyOptions = [
    { value: "prefer_ipv4", label: "prefer_ipv4" },
    { value: "prefer_ipv6", label: "prefer_ipv6" },
    { value: "ipv4_only", label: "ipv4_only" },
    { value: "ipv6_only", label: "ipv6_only" },
  ];

  const dnsIpv6ModeOptions = [
    ["allow", "正常解析"],
    ["reject", "拒绝（reject）"],
    ["predefined", "返回空记录（NOERROR）"],
  ];

  const DNS_PRESET_RULESETS = [
    { type: "geosite", name: "private" },
    { type: "geosite", name: "cn" },
    { type: "geosite", name: "category-ads-all" },
    { type: "geosite", name: "category-doh" },
    { type: "geosite", name: "category-httpdns-cn" },
  ];

  const DNS_PRESET_SCHEMA = "singbox-webconfig-dns-preset";
  const DNS_PRESET_VERSION = 1;
  const DNS_PRESET_SETTING_KEYS = [
    "enableDns", "dnsStrategy", "localDns", "remoteDns", "backupDns", "dnsFinal", "defaultDomainResolver",
    "dnsRemoteDetour", "dnsBackupDetour", "dnsRemoteDomainResolver", "dnsBackupDomainResolver", "dnsBackupEnabled",
    "dnsUseArchitectureRules", "enableDnsHosts", "dnsHosts",
    "dnsTimeout", "dnsCacheCapacity", "dnsOptimistic", "dnsOptimisticTimeout", "dnsIpv6Mode", "dnsRejectQueryTypes",
    "dnsRejectNonAddressQueries", "dnsLocalRuleSets", "dnsFakeIpRuleSets", "dnsRejectRuleSets", "dnsEvaluateRuleSets",
    "dnsResponseRejectPrivate", "dnsOfflineFakeIpFallback", "dnsFakeIpAddressOnly", "fakeIpRewriteTtl", "fakeIp", "fakeIpV4",
    "fakeIpV6", "dnsHijack", "blockQuic", "blockDnsPorts", "dnsBypassPorts", "blockKnownDnsBypass", "dnsBypassRuleSets",
    "stunMode", "stunDetour", "stunPorts", "privateDirect", "fakeIpRoute", "enableRouteOptions", "enableResolveAction",
    "dnsHijackMode", "ntpRouteMode", "ntpRouteOutbound", "enableNtp", "ntpServer", "ntpInterval", "ntpDetour", "ntpDomainResolver",
    "enableHighRiskFirewall", "firewallBlockBt", "firewallBlockBackdoor", "firewallBlockVpn", "firewallCustomTcpPorts",
    "firewallCustomUdpPorts", "firewallScope",
    "enableTun", "autoRoute", "strictRoute", "endpointIndependentNat", "tunUdpTimeout", "sniff", "enableCacheFile",
    "storeFakeIp", "storeDns",
    "failClosed", "dnsRemoveClientSubnet", "autoDetectInterface",
  ];
  const DNS_PRESET_RULESET_SETTING_KEYS = [
    "dnsLocalRuleSets",
    "dnsFakeIpRuleSets",
    "dnsRejectRuleSets",
    "dnsEvaluateRuleSets",
    "dnsBypassRuleSets",
  ];

  const DNS_PRESETS = {
    strict: {
      name: "严格防泄漏",
      badge: "STRICT",
      description: "国内 DoH 直连，其他地址查询默认 Fake-IP；阻断已知 DoH/HTTPDNS、DoT、mDNS、STUN/DTLS 和 QUIC。",
      points: ["未知国外域名不进行真实解析", "DNS 与规则集远程连接只走 DNS-PROXY", "牺牲部分游戏、语音和新记录类型兼容性"],
      settings: {
        enableDns: true,
        dnsStrategy: "ipv4_only",
        localDns: "https://dns.alidns.com/dns-query",
        remoteDns: "https://cloudflare-dns.com/dns-query",
        backupDns: "https://dns.google/dns-query",
        dnsFinal: "fakeip",
        defaultDomainResolver: "ggdns",
        dnsRemoteDetour: "DNS-PROXY",
        dnsBackupDetour: "DNS-PROXY",
        dnsRemoteDomainResolver: "hosts_fix",
        dnsBackupDomainResolver: "hosts_fix",
        dnsBackupEnabled: true,
        enableDnsHosts: true,
        dnsHosts: "dns.alidns.com=223.5.5.5,223.6.6.6; cloudflare-dns.com=1.1.1.1,1.0.0.1; dns.google=8.8.8.8,8.8.4.4",
        dnsTimeout: "5s",
        dnsIpv6Mode: "reject",
        dnsRejectQueryTypes: "SVCB, HTTPS, PTR",
        dnsRejectNonAddressQueries: true,
        dnsLocalRuleSets: "geosite-private, geosite-cn",
        dnsFakeIpRuleSets: "",
        dnsRejectRuleSets: "geosite-category-ads-all, geosite-category-doh, geosite-category-httpdns-cn",
        dnsEvaluateRuleSets: "",
        dnsResponseRejectPrivate: false,
        dnsOfflineFakeIpFallback: false,
        dnsFakeIpAddressOnly: true,
        fakeIp: true,
        fakeIpRoute: true,
        dnsHijack: true,
        dnsHijackMode: "both",
        blockDnsPorts: true,
        dnsBypassPorts: "853, 5353",
        blockKnownDnsBypass: true,
        dnsBypassRuleSets: "geosite-category-doh, geosite-category-httpdns-cn",
        stunMode: "reject",
        stunDetour: "DNS-PROXY",
        blockQuic: true,
        enableTun: true,
        autoRoute: true,
        strictRoute: true,
        enableCacheFile: true,
        storeDns: true,
        storeFakeIp: true,
        enableNtp: true,
        ntpRouteMode: "direct",
        ntpRouteOutbound: "DIRECT",
        ntpDetour: "DIRECT",
        ntpDomainResolver: "local-dns",
        enableHighRiskFirewall: true,
        firewallBlockBt: true,
        firewallBlockBackdoor: true,
        firewallBlockVpn: true,
        firewallCustomTcpPorts: "",
        firewallCustomUdpPorts: "",
        firewallScope: "after_user",
      },
    },
    gaming: {
      name: "游戏兼容",
      badge: "GAMING",
      description: "国内 DoH 直连，其他域名经代理 DoH 返回真实 IP；STUN/DTLS 强制走代理，不依赖游戏规则。",
      points: ["关闭 Fake-IP，兼容游戏平台、语音和真实 IP 校验", "保留 SVCB/HTTPS/TXT/SRV 等查询类型", "STUN 看到代理出口 IP，节点必须支持 UDP"],
      settings: {
        enableDns: true,
        dnsStrategy: "prefer_ipv4",
        localDns: "https://dns.alidns.com/dns-query",
        remoteDns: "https://cloudflare-dns.com/dns-query",
        backupDns: "https://dns.google/dns-query",
        dnsFinal: "ggdns",
        defaultDomainResolver: "ggdns",
        dnsRemoteDetour: "DNS-PROXY",
        dnsBackupDetour: "DNS-PROXY",
        dnsRemoteDomainResolver: "hosts_fix",
        dnsBackupDomainResolver: "hosts_fix",
        dnsBackupEnabled: true,
        enableDnsHosts: true,
        dnsHosts: "dns.alidns.com=223.5.5.5,223.6.6.6; cloudflare-dns.com=1.1.1.1,1.0.0.1; dns.google=8.8.8.8,8.8.4.4",
        dnsTimeout: "5s",
        dnsIpv6Mode: "allow",
        dnsRejectQueryTypes: "",
        dnsRejectNonAddressQueries: false,
        dnsLocalRuleSets: "geosite-private, geosite-cn",
        dnsFakeIpRuleSets: "",
        dnsRejectRuleSets: "geosite-category-ads-all, geosite-category-doh, geosite-category-httpdns-cn",
        dnsEvaluateRuleSets: "",
        dnsResponseRejectPrivate: false,
        dnsOfflineFakeIpFallback: false,
        dnsFakeIpAddressOnly: true,
        fakeIp: false,
        fakeIpRoute: false,
        dnsHijack: true,
        dnsHijackMode: "both",
        blockDnsPorts: true,
        dnsBypassPorts: "853, 5353",
        blockKnownDnsBypass: true,
        dnsBypassRuleSets: "geosite-category-doh, geosite-category-httpdns-cn",
        stunMode: "proxy",
        stunDetour: "DNS-PROXY",
        blockQuic: false,
        enableTun: true,
        autoRoute: true,
        strictRoute: true,
        endpointIndependentNat: true,
        enableCacheFile: true,
        storeDns: true,
        storeFakeIp: false,
        enableNtp: true,
        ntpRouteMode: "direct",
        ntpRouteOutbound: "DIRECT",
        ntpDetour: "DIRECT",
        ntpDomainResolver: "local-dns",
        enableHighRiskFirewall: true,
        firewallBlockBt: true,
        firewallBlockBackdoor: true,
        firewallBlockVpn: true,
        firewallCustomTcpPorts: "",
        firewallCustomUdpPorts: "",
        firewallScope: "after_user",
      },
    },
  };

  DNS_PRESETS.gaming_direct = {
    name: "游戏优化2.0",
    badge: "GAMING 2.0",
    description: "STUN/DTLS 优先强制代理，普通游戏流量遵循已有分流；保留高危端口拦截、真实 IP 解析与 QUIC。",
    points: ["STUN/DTLS 先走 DNS-PROXY，节点需要支持 UDP", "普通流量保留原有分流，无需填写游戏名单", "清除 DNS ECS，出口缺失不回退直连"],
    settings: {
      ...DNS_PRESETS.gaming.settings,
      stunMode: "proxy",
      stunPorts: "3478, 5349, 5350, 19302, 10000",
      sniff: true,
      autoDetectInterface: true,
      dnsUseArchitectureRules: true,
      dnsRemoveClientSubnet: true,
      failClosed: true,
      enableHighRiskFirewall: true,
      enableRouteOptions: false,
      ntpRouteMode: "follow",
    },
  };
  for (const preset of [DNS_PRESETS.strict, DNS_PRESETS.gaming]) {
    Object.assign(preset.settings, { failClosed: false, dnsRemoveClientSubnet: false });
  }

  const nodeDomainStrategyOptions = [
    ["", "跟随全局"],
    ["prefer_ipv4", "优先 IPv4"],
    ["prefer_ipv6", "优先 IPv6"],
    ["ipv4_only", "仅 IPv4"],
    ["ipv6_only", "仅 IPv6"],
  ];
  const validNodeDomainStrategies = new Set(nodeDomainStrategyOptions.map(([value]) => value).filter(Boolean));
  const mihomoIpVersionStrategies = {
    ipv4: "ipv4_only",
    ipv6: "ipv6_only",
    "ipv4-prefer": "prefer_ipv4",
    "ipv6-prefer": "prefer_ipv6",
  };

  const utlsFingerprintOptions = [
    ["", "关闭"],
    ["chrome", "chrome"],
    ["firefox", "firefox"],
    ["edge", "edge"],
    ["safari", "safari"],
    ["360", "360"],
    ["qq", "qq"],
    ["ios", "ios"],
    ["android", "android"],
    ["random", "random"],
    ["randomized", "randomized"],
  ];

  const validUtlsFingerprints = new Set(utlsFingerprintOptions.map(([value]) => value).filter(Boolean));

  const routeConditionTypes = [
    { value: "always", label: "总是匹配" },
    { value: "rule_set", label: "规则集" },
    { value: "domain_suffix", label: "域名后缀" },
    { value: "domain_keyword", label: "域名关键词" },
    { value: "domain", label: "完整域名" },
    { value: "domain_regex", label: "域名正则" },
    { value: "ip_cidr", label: "IP CIDR" },
    { value: "ip_is_private", label: "私有 IP" },
    { value: "ip_version", label: "IP 版本" },
    { value: "port", label: "端口" },
    { value: "default_interface_address", label: "默认接口地址" },
    { value: "process_name", label: "进程名" },
    { value: "protocol", label: "协议" },
    { value: "network", label: "网络类型" },
    { value: "clash_mode", label: "Clash 模式" },
    { value: "inbound", label: "入站标签" },
    { value: "raw", label: "原始 JSON" },
  ];

  const defaultRuleSets = [
    {
      id: uid("ruleset"),
      tag: "geosite-cn",
      type: "remote",
      format: "binary",
      url: "https://cdn.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-cn.srs",
      downloadDetour: "DIRECT",
      updateInterval: "1d",
      enabled: true,
    },
    {
      id: uid("ruleset"),
      tag: "geoip-cn",
      type: "remote",
      format: "binary",
      url: "https://cdn.jsdelivr.net/gh/SagerNet/sing-geoip@rule-set/geoip-cn.srs",
      downloadDetour: "DIRECT",
      updateInterval: "1d",
      enabled: true,
    },
    {
      id: uid("ruleset"),
      tag: "geosite-category-ads-all",
      type: "remote",
      format: "binary",
      url: "https://cdn.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-category-ads-all.srs",
      downloadDetour: "DIRECT",
      updateInterval: "1d",
      enabled: true,
    },
    {
      id: uid("ruleset"),
      tag: "geosite-geolocation-!cn",
      type: "remote",
      format: "binary",
      url: "https://cdn.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/geosite-geolocation-!cn.srs",
      downloadDetour: "DIRECT",
      updateInterval: "1d",
      enabled: true,
    },
  ];

  function createDefaultState() {
    return {
      meta: {
        name: "sing-box",
        remark: "桌面与移动端通用模板",
        version: "1.14+",
      },
      ui: {
        currentView: "overview",
        previewCollapsed: false,
        nodeFolderFilter: ALL_NODES_FOLDER,
        selectedNodeIds: [],
        rulesetHubKeyword: "",
        rulesetHubPage: 1,
        dnsPresetKeyword: "",
        dnsPresetSource: "all",
        dnsGraphFocus: "",
      },
      nodes: [],
      nodeFolders: [],
      subscriptions: [],
      subscriptionProxy: "",
      subStoreBackend: "",
      savedConfigs: [],
      savedTemplates: [],
      savedDnsPresets: [],
      rulesetHub: clone(DEFAULT_RULESET_HUB),
      groups: [
        {
          id: uid("group"),
          tag: "AUTO",
          type: "urltest",
          includeAllNodes: true,
          members: [],
          default: "",
          url: "https://www.gstatic.com/generate_204",
          interval: "10m",
          tolerance: 50,
          interruptExistConnections: false,
          allowDirectFallback: true,
          enabled: true,
        },
        {
          id: uid("group"),
          tag: "PROXY",
          type: "selector",
          includeAllNodes: true,
          members: ["AUTO", "DIRECT"],
          default: "AUTO",
          url: "",
          interval: "",
          tolerance: 50,
          interruptExistConnections: true,
          allowDirectFallback: true,
          enabled: true,
        },
        {
          id: uid("group"),
          tag: "AI",
          type: "selector",
          includeAllNodes: false,
          members: ["PROXY", "AUTO", "DIRECT"],
          default: "PROXY",
          url: "",
          interval: "",
          tolerance: 50,
          interruptExistConnections: true,
          allowDirectFallback: true,
          enabled: true,
        },
        {
          id: uid("group"),
          tag: "MEDIA",
          type: "selector",
          includeAllNodes: false,
          members: ["PROXY", "AUTO", "DIRECT"],
          default: "PROXY",
          url: "",
          interval: "",
          tolerance: 50,
          interruptExistConnections: true,
          allowDirectFallback: true,
          enabled: true,
        },
      ],
      ruleSets: clone(defaultRuleSets),
      rules: [
        {
          id: uid("rule"),
          name: "广告拦截",
          enabled: true,
          conditionType: "rule_set",
          conditionValue: "geosite-category-ads-all",
          action: "reject",
          outbound: "REJECT",
        },
        {
          id: uid("rule"),
          name: "国内直连",
          enabled: true,
          conditionType: "rule_set",
          conditionValue: "geosite-cn, geoip-cn",
          action: "route",
          outbound: "DIRECT",
        },
        {
          id: uid("rule"),
          name: "AI 服务",
          enabled: true,
          conditionType: "domain_suffix",
          conditionValue: "openai.com, chatgpt.com, anthropic.com, claude.ai, gemini.google.com",
          action: "route",
          outbound: "AI",
        },
        {
          id: uid("rule"),
          name: "流媒体",
          enabled: true,
          conditionType: "domain_keyword",
          conditionValue: "netflix, disney, hulu, hbo, spotify, youtube",
          action: "route",
          outbound: "MEDIA",
        },
        {
          id: uid("rule"),
          name: "非中国域名",
          enabled: true,
          conditionType: "rule_set",
          conditionValue: "geosite-geolocation-!cn",
          action: "route",
          outbound: "PROXY",
        },
      ],
      settings: {
        logLevel: "info",
        timestamp: true,
        finalOutbound: "PROXY",
        enableMixed: true,
        mixedListen: "127.0.0.1",
        mixedPort: 7890,
        mixedSystemProxy: false,
        enableTun: true,
        tunStack: "mixed",
        tunMultiQueue: false,
        tunMtu: 9000,
        strictRoute: true,
        autoRoute: true,
        tunUdpTimeout: "1m",
        endpointIndependentNat: true,
        tunAddress: "172.19.0.1/30, fdfe:dcba:9876::1/126",
        tunBypassDocker: false,
        tunDockerInterfaces: "docker0",
        tunDockerAddresses: "172.17.0.0/16, 172.18.0.0/16, 192.168.65.0/24",
        sniff: true,
        failClosed: false,
        dnsRemoveClientSubnet: false,
        enableDns: true,
        dnsStrategy: "prefer_ipv4",
        localDns: "local",
        remoteDns: "https://dns.google/dns-query",
        backupDns: "https://cloudflare-dns.com/dns-query",
        bootstrapDns: "223.5.5.5",
        dnsFinal: "ggdns",
        defaultDomainResolver: "local-dns",
        dnsRemoteDetour: "PROXY",
        dnsBackupDetour: "PROXY",
        dnsRemoteDomainResolver: "hosts_fix",
        dnsBackupDomainResolver: "hosts_fix",
        dnsBackupEnabled: true,
        dnsUseArchitectureRules: true,
        enableDnsHosts: true,
        dnsHosts: "dns.google=8.8.8.8,8.8.4.4; cloudflare-dns.com=1.1.1.1,1.0.0.1",
        dnsTimeout: "3s",
        dnsCacheCapacity: 16384,
        dnsOptimistic: true,
        dnsOptimisticTimeout: "5m",
        dnsIpv6Mode: "allow",
        dnsRejectQueryTypes: "SVCB, HTTPS, PTR",
        dnsRejectNonAddressQueries: false,
        dnsLocalRuleSets: "private, geosite-cn, geoip-cn, cn, microsoft-cn, apple-cn, games-cn",
        dnsFakeIpRuleSets: "geosite-geolocation-!cn, google, fcm, android, proxy, gfw, ai",
        dnsRejectRuleSets: "geosite-category-ads-all, httpDNS, DNSreject, ads",
        dnsEvaluateRuleSets: "games, networktest, fakeip-filter",
        dnsResponseRejectPrivate: true,
        dnsOfflineFakeIpFallback: true,
        dnsFakeIpAddressOnly: true,
        fakeIpRewriteTtl: 300,
        fakeIp: true,
        fakeIpV4: "198.18.0.0/15",
        fakeIpV6: "fc00::/18",
        dnsHijack: true,
        dnsHijackMode: "both",
        blockQuic: true,
        blockDnsPorts: true,
        dnsBypassPorts: "853, 5353",
        blockKnownDnsBypass: false,
        dnsBypassRuleSets: "geosite-category-doh, geosite-category-httpdns-cn",
        stunMode: "reject",
        stunDetour: "PROXY",
        stunPorts: "3478, 5349, 5350, 19302, 10000",
        blockWebRtc: true,
        privateDirect: true,
        fakeIpRoute: true,
        enableRouteOptions: true,
        enableResolveAction: true,
        enableClashApi: true,
        clashModeRules: true,
        apiMode: "services",
        clashController: "127.0.0.1:9090",
        apiCorsOrigin: "http://127.0.0.1:9090",
        apiAllowPrivateNetwork: true,
        apiDashboard: true,
        clashUi: "ui",
        clashSecret: "",
        enableCacheFile: true,
        storeFakeIp: true,
        storeDns: true,
        cacheBufferSize: "",
        cacheFlushInterval: "",
        enableNtp: true,
        ntpServer: "time.apple.com",
        ntpInterval: "30m",
        ntpDetour: "DIRECT",
        ntpDomainResolver: "local-dns",
        ntpRouteMode: "direct",
        ntpRouteOutbound: "DIRECT",
        enableHighRiskFirewall: true,
        firewallBlockBt: true,
        firewallBlockBackdoor: true,
        firewallBlockVpn: true,
        firewallCustomTcpPorts: "",
        firewallCustomUdpPorts: "",
        firewallScope: "after_user",
        autoDetectInterface: true,
      },
    };
  }

  let state = normalizeState(loadState() || createDefaultState());
  let currentNodeId = null;
  let currentGroupId = null;
  let currentRuleId = null;
  let currentRuleSetId = null;
  const JSON_TOKENS = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  const PREVIEW_HIGHLIGHT_MAX_TOKENS = 2500;
  const PREVIEW_DEBOUNCE_THRESHOLD = 24000;
  const PREVIEW_DEBOUNCE_MS = 120;
  const PERSIST_DEBOUNCE_MS = 250;
  let previewJson = "{}";
  // What the preview pane currently shows; unchanged configs skip the DOM work.
  let renderedPreviewJson = null;
  let renderedWarnings = null;
  let previewRenderTimer = null;
  let persistStateTimer = null;
  let lastSyncReport = null;
  let subStoreCatalog = null;
  let fieldSink = null;
  const NODE_LOCAL_FIELDS = ["detour", "domainStrategy", "domainResolver"];
  const ruleReorderState = {
    pointerId: null,
    ruleId: "",
    row: null,
    startX: 0,
    startY: 0,
    timer: null,
    active: false,
    dropIndex: null,
    dropRow: null,
    dropPosition: "after",
    suppressClick: false,
  };

  const els = {
    navList: document.getElementById("navList"),
    sectionEyebrow: document.getElementById("sectionEyebrow"),
    sectionTitle: document.getElementById("sectionTitle"),
    nodeCount: document.getElementById("nodeCount"),
    ruleCount: document.getElementById("ruleCount"),
    warningCount: document.getElementById("warningCount"),
    profileSummary: document.getElementById("profileSummary"),
    configPreview: document.getElementById("configPreview"),
    warningList: document.getElementById("warningList"),
    copyButton: document.getElementById("copyButton"),
    formatButton: document.getElementById("formatButton"),
    downloadButton: document.getElementById("downloadButton"),
    downloadAndroidButton: document.getElementById("downloadAndroidButton"),
    downloadIosButton: document.getElementById("downloadIosButton"),
    resetButton: document.getElementById("resetButton"),
    fileInput: document.getElementById("fileInput"),
    stateInput: document.getElementById("stateInput"),
    dnsPresetInput: document.getElementById("dnsPresetInput"),
    rulesetHubInput: document.getElementById("rulesetHubInput"),
    importStateButton: document.getElementById("importStateButton"),
    themeButton: document.getElementById("themeButton"),
    exportStateButton: document.getElementById("exportStateButton"),
    collapsePreviewButton: document.getElementById("collapsePreviewButton"),
    contentGrid: document.querySelector(".content-grid"),
    nodeDialog: document.getElementById("nodeDialog"),
    nodeForm: document.getElementById("nodeForm"),
    nodeFormFields: document.getElementById("nodeFormFields"),
    nodeDialogTitle: document.getElementById("nodeDialogTitle"),
    groupDialog: document.getElementById("groupDialog"),
    groupForm: document.getElementById("groupForm"),
    groupFormFields: document.getElementById("groupFormFields"),
    groupDialogTitle: document.getElementById("groupDialogTitle"),
    ruleDialog: document.getElementById("ruleDialog"),
    ruleForm: document.getElementById("ruleForm"),
    ruleFormFields: document.getElementById("ruleFormFields"),
    ruleDialogTitle: document.getElementById("ruleDialogTitle"),
    ruleSetDialog: document.getElementById("ruleSetDialog"),
    ruleSetForm: document.getElementById("ruleSetForm"),
    ruleSetFormFields: document.getElementById("ruleSetFormFields"),
    ruleSetDialogTitle: document.getElementById("ruleSetDialogTitle"),
  };

  init();

  function init() {
    applyTheme();
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme);
    if (embedHost) {
      document.documentElement.classList.add("embedded");
      syncTargetWithCore();
      // The client calls this when its core version or follow setting
      // changes, and runs its MCP tools against `editing`.
      window.__SINGBOX_WORKSHOP__ = {
        coreChanged() {
          syncTargetWithCore();
          render();
        },
        themeChanged: applyTheme,
        editing: editingApi(),
      };
    }
    renderStaticIcons();
    render();
    bindGlobalEvents();
  }

  function render() {
    cancelRuleReorder();
    renderNavigation();
    renderCurrentView();
    refreshPreview();
    refreshCounts();
    persistState();
  }

  function renderNavigation() {
    els.navList.innerHTML = views
      .map((view, index) => {
        const count = getViewCount(view.id);
        const heading = view.section !== views[index - 1]?.section ? `<span class="nav-section">${escapeHtml(view.section)}</span>` : "";
        return `${heading}
          <button class="nav-button ${state.ui.currentView === view.id ? "active" : ""}" data-view="${view.id}">
            <span class="nav-icon">${icon(view.icon)}</span>
            <span class="nav-label">${escapeHtml(view.label)}</span>
            <span class="nav-meta">${count}</span>
          </button>
        `;
      })
      .join("");
  }

  function themePreference() {
    try {
      const value = localStorage.getItem(THEME_KEY);
      return THEME_LABELS[value] ? value : "system";
    } catch (error) {
      return "system";
    }
  }

  // Embedded, the client's 外观 setting decides; standalone, the topbar toggle.
  function applyTheme() {
    const preference = themePreference();
    const dark = embedHost?.theme
      ? embedHost.theme() === "dark"
      : preference === "dark" || (preference === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    els.themeButton.innerHTML = icon({ system: "monitor", light: "sun", dark: "moon" }[preference]);
    els.themeButton.title = `外观：${THEME_LABELS[preference]}（点击切换）`;
  }

  function cycleTheme() {
    const next = { system: "light", light: "dark", dark: "system" }[themePreference()];
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch (error) {
      // Applies for this page only.
    }
    applyTheme();
    showToast(`外观：${THEME_LABELS[next]}`);
  }

  function renderStaticIcons() {
    document.querySelectorAll("[data-icon]").forEach((element) => {
      element.innerHTML = icon(element.dataset.icon);
    });
  }

  function renderCurrentView() {
    const active = views.find((view) => view.id === state.ui.currentView) || views[0];
    els.sectionEyebrow.textContent = active.eyebrow;
    els.sectionTitle.textContent = active.title;

    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.dataset.panel === active.id);
      if (panel.dataset.panel === active.id) {
        panel.innerHTML = getPanelHtml(active.id);
      }
    });

    bindPanelEvents(active.id);
    syncPreviewCollapseState();
    els.contentGrid.classList.toggle("wiki-view", ["wiki", "mcp", "labs"].includes(active.id));
  }

  function isPreviewHidden() {
    return Boolean(state.ui.previewCollapsed) || ["wiki", "mcp", "labs"].includes(state.ui.currentView);
  }

  function syncPreviewCollapseState() {
    els.contentGrid.classList.toggle("preview-collapsed", state.ui.previewCollapsed);
    const collapseLabel = state.ui.previewCollapsed ? "展开预览" : "折叠预览";
    els.collapsePreviewButton.title = collapseLabel;
    els.collapsePreviewButton.setAttribute?.("aria-label", collapseLabel);
  }

  function getPanelHtml(panelId) {
    if (panelId === "overview") return renderOverview();
    if (panelId === "nodes") return renderNodes();
    if (panelId === "subscriptions") return renderSubscriptions();
    if (panelId === "groups") return renderGroups();
    if (panelId === "rules") return renderRules();
    if (panelId === "dns") return renderDns();
    if (panelId === "wiki") return renderWiki();
    if (panelId === "mcp") return renderMcp();
    if (panelId === "labs") return renderLabs();
    if (panelId === "settings") return renderSettings();
    return "";
  }

  function renderOverview() {
    const config = buildConfig();
    const nodeTags = state.nodes.map((node) => node.tag);
    const enabledGroups = state.groups.filter((group) => group.enabled).map((group) => group.tag);

    return `
      <div class="section-stack">
        <section>
          <div class="section-heading">
            <div>
              <h3>一键模板</h3>
              <p>适合从零开始，默认生成 mixed + TUN + DNS 分流 + selector/urltest 分组。</p>
            </div>
            <div class="button-row">
              <button class="ghost-button" data-action="apply-template" data-template="balanced">推荐模板</button>
              <button class="ghost-button" data-action="apply-template" data-template="minimal">轻量代理</button>
              <button class="ghost-button" data-action="apply-template" data-template="tun">TUN 优先</button>
            </div>
          </div>
          <div class="field-grid">
            ${textField("配置名称", "meta.name", state.meta.name)}
            ${textField("备注", "meta.remark", state.meta.remark)}
            ${selectField("目标版本", "meta.version", state.meta.version, [
              ["1.15.x", "1.15.x（alpha）"],
              ["1.14+", "1.14+ 推荐"],
              ["1.13+", "1.13+"],
              ["1.12+", "1.12+"],
            ], "", "1.15.x 会省略已弃用的 TUN stack，并开放 multi_queue、cache file 写缓冲等 1.15 字段。")}
            ${selectField("默认出站", "settings.finalOutbound", state.settings.finalOutbound, outboundTargetOptions())}
          </div>
        </section>

        <section class="split-layout">
          <div class="subpanel">
            <h4>生成概况</h4>
            <div class="data-list">
              ${summaryRow("入站", describeInbounds())}
              ${summaryRow("DNS", state.settings.enableDns ? `${state.settings.dnsFinal}，${state.settings.fakeIp ? "Fake-IP" : "真实 IP"}` : "未启用")}
              ${summaryRow("出站", `${config.outbounds.length} 个出站对象`)}
              ${summaryRow("路由", `${config.route.rules.length} 条规则，${config.route.rule_set?.length || 0} 个规则集`)}
              ${summaryRow("实验", describeExperimental())}
            </div>
          </div>
          <div class="subpanel">
            <h4>快速操作</h4>
            <div class="button-row">
              <button class="primary-button" data-action="open-node-dialog">新增节点</button>
              <button class="ghost-button" data-action="open-import-file">导入文件</button>
              <button class="ghost-button" data-action="open-view" data-view-target="rules">编辑规则</button>
              <button class="ghost-button" data-action="open-view" data-view-target="groups">编辑分组</button>
            </div>
            <p class="inline-help" style="margin-top: 12px;">
              已按 sing-box 的 <code>route.rule_set</code>、<code>action: route/reject</code>、<code>selector/urltest</code> 生成配置。订阅 URL 会保存在工坊状态中，真正节点请通过订阅文本、文件或分享链接导入。
            </p>
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>保存库</h3>
              <p>保存当前生成配置，或把当前规则、分组和高级设置保存为可复用模板。</p>
            </div>
          </div>
          <div class="split-layout saved-library">
            <div class="subpanel">
              <h4>保存配置</h4>
              <div class="field">
                <label for="savedConfigNameInput">配置名称</label>
                <input id="savedConfigNameInput" type="text" placeholder="${escapeAttr(state.meta.name || "sing-box 配置")}" />
              </div>
              <div class="button-row" style="margin-top: 12px;">
                <button class="primary-button" data-action="save-current-config">保存配置</button>
              </div>
              <div class="data-list saved-list">
                ${
                  state.savedConfigs.length
                    ? state.savedConfigs.map((item) => renderSavedConfigRow(item)).join("")
                    : emptyState("还没有保存的配置。")
                }
              </div>
            </div>
            <div class="subpanel">
              <h4>保存模板</h4>
              <div class="field">
                <label for="savedTemplateNameInput">模板名称</label>
                <input id="savedTemplateNameInput" type="text" placeholder="${escapeAttr(`${state.meta.name || "sing-box"} 模板`)}" />
              </div>
              <div class="button-row" style="margin-top: 12px;">
                <button class="primary-button" data-action="save-current-template">保存模板</button>
              </div>
              <div class="data-list saved-list">
                ${
                  state.savedTemplates.length
                    ? state.savedTemplates.map((item) => renderSavedTemplateRow(item)).join("")
                    : emptyState("还没有保存的模板。")
                }
              </div>
            </div>
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>当前标签</h3>
              <p>节点与分流组标签会用于 route action 的 outbound 字段。</p>
            </div>
          </div>
          <div class="data-list">
            ${nodeTags.length ? tagsRow("节点", nodeTags) : emptyState("还没有节点。可以导入 ss/vmess/vless/trojan/hysteria2/tuic/anytls 分享链接。")}
            ${enabledGroups.length ? tagsRow("分流组", enabledGroups) : emptyState("还没有启用的分流组。")}
          </div>
        </section>
      </div>
    `;
  }

  function renderSavedConfigRow(item) {
    const config = item.config || {};
    const meta = [
      `${config.outbounds?.length || 0} 个出站`,
      `${config.route?.rules?.length || 0} 条规则`,
      formatDateTime(item.createdAt),
    ].filter(Boolean);

    return `
      <article class="data-row saved-row" data-id="${escapeAttr(item.id)}">
        <div>
          <div class="row-title">
            <span class="badge green">配置</span>
            <strong>${escapeHtml(item.name)}</strong>
          </div>
          <div class="row-meta">${meta.map((value) => `<span>${escapeHtml(value)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          <button class="ghost-button" data-action="apply-saved-config" data-id="${escapeAttr(item.id)}">载入</button>
          ${iconButton("copy", "复制 JSON", `data-action="copy-saved-config" data-id="${escapeAttr(item.id)}"`)}
          ${iconButton("download", "下载 JSON", `data-action="download-saved-config" data-id="${escapeAttr(item.id)}"`)}
          ${iconButton("trash", "删除", `data-action="delete-saved-config" data-id="${escapeAttr(item.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function renderSavedTemplateRow(item) {
    const snapshot = item.snapshot || {};
    const meta = [
      `${snapshot.groups?.length || 0} 分组`,
      `${snapshot.rules?.length || 0} 规则`,
      `${snapshot.ruleSets?.length || 0} 规则集`,
      formatDateTime(item.createdAt),
    ].filter(Boolean);

    return `
      <article class="data-row saved-row" data-id="${escapeAttr(item.id)}">
        <div>
          <div class="row-title">
            <span class="badge blue">模板</span>
            <strong>${escapeHtml(item.name)}</strong>
          </div>
          <div class="row-meta">${meta.map((value) => `<span>${escapeHtml(value)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          <button class="ghost-button" data-action="apply-saved-template" data-id="${escapeAttr(item.id)}">应用</button>
          ${iconButton("trash", "删除", `data-action="delete-saved-template" data-id="${escapeAttr(item.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function renderNodes() {
    const visibleNodes = getVisibleNodes();
    const selectedIds = getSelectedNodeIds();
    const selectedSet = new Set(selectedIds);
    const selectedCount = selectedIds.length;
    const hasSelection = selectedCount > 0;
    const folderCounts = nodeFolderCountMap();
    const folderNames = new Map(state.nodeFolders.map((folder) => [folder.id, folder.name]));
    const currentFolder = state.nodeFolders.find((folder) => folder.id === state.ui.nodeFolderFilter);

    return `
      <div class="section-stack">
        <section>
          <div class="section-heading">
            <div>
              <h3>节点列表</h3>
              <p>支持手动节点和常见分享链接导入，生成时会转成 sing-box outbound。</p>
            </div>
            <div class="button-row">
              <button class="primary-button" data-action="open-node-dialog">新增节点</button>
              <button class="ghost-button" data-action="open-import-file">导入文件</button>
              <button class="ghost-button" data-action="dedupe-nodes">去重标签</button>
            </div>
          </div>
          <div class="split-layout node-tools">
            <div class="subpanel">
              <h4>文件夹分类</h4>
              <div class="field-grid">
                ${selectField("当前文件夹", "ui.nodeFolderFilter", state.ui.nodeFolderFilter, nodeFolderFilterOptions(folderCounts), "nodeFolderFilter")}
                <div class="field">
                  <label for="nodeFolderNameInput">新建文件夹</label>
                  <input id="nodeFolderNameInput" type="text" placeholder="例如 香港节点、备用线路" />
                </div>
              </div>
              <div class="button-row" style="margin-top: 12px;">
                <button class="primary-button" data-action="create-node-folder">新建文件夹</button>
                ${
                  currentFolder
                    ? `<button class="danger-button" data-action="delete-node-folder" data-id="${escapeAttr(currentFolder.id)}">删除当前文件夹</button>`
                    : ""
                }
              </div>
              <div class="data-list folder-list">
                ${
                  state.nodeFolders.length
                    ? state.nodeFolders.map((folder) => renderNodeFolderRow(folder, folderCounts)).join("")
                    : emptyState("还没有文件夹。节点会先放在未分类。")
                }
              </div>
            </div>
            <div class="subpanel">
              <h4>批量操作</h4>
              <div class="data-list compact-list">
                <div class="data-row">
                  <div>
                    <div class="row-title">
                      <span class="badge" id="selectedNodeCountBadge">${selectedCount}</span>
                      <strong>已选节点</strong>
                    </div>
                    <div class="row-meta">
                      <span>当前筛选 ${visibleNodes.length} 个节点</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="field" style="margin-top: 12px;">
                <label for="batchNodeFolderSelect">迁移到</label>
                <select id="batchNodeFolderSelect">
                  ${nodeFolderMoveOptions().map(([value, label]) => `<option value="${escapeAttr(value)}">${escapeHtml(label)}</option>`).join("")}
                </select>
              </div>
              <div class="button-row" style="margin-top: 12px;">
                <button class="ghost-button" data-action="select-visible-nodes" ${visibleNodes.length ? "" : "disabled"}>全选当前</button>
                <button class="ghost-button" data-action="clear-node-selection" ${hasSelection ? "" : "disabled"}>清除选择</button>
                <button class="ghost-button" data-action="move-selected-nodes" ${hasSelection ? "" : "disabled"}>迁移</button>
                <button class="danger-button" data-action="delete-selected-nodes" ${hasSelection ? "" : "disabled"}>批量删除</button>
              </div>
            </div>
          </div>
          <div class="split-layout">
            <div>
              <div class="data-list">
                ${
                  visibleNodes.length
                    ? visibleNodes.map((node) => renderNodeRow(node, selectedSet, folderNames)).join("")
                    : emptyState(state.nodes.length ? "当前文件夹没有节点。" : "没有节点。添加节点后 PROXY/AUTO 会自动包含它们。")
                }
              </div>
            </div>
            <div class="subpanel">
              <h4>粘贴分享链接或订阅内容</h4>
              <div class="field">
                <label for="importText">导入文本</label>
                <textarea id="importText" placeholder="支持分享链接、base64 订阅、sing-box JSON、mihomo/Clash YAML"></textarea>
                <small>可粘贴 ss/vmess/vless/trojan/hysteria2/tuic/anytls 链接，或包含 proxies: 的 mihomo YAML（anytls 会自动补上 TLS）。浏览器无法跨域抓取的订阅，可以先复制订阅内容再粘贴。</small>
              </div>
              <div class="button-row" style="margin-top: 12px;">
                <button class="primary-button" data-action="import-text">导入文本</button>
                <button class="ghost-button" data-action="clear-import-text">清空</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;
  }

  function renderNodeFolderRow(folder, folderCounts = null) {
    const count = folderCounts ? folderCounts.get(folder.id) || 0 : nodeFolderCount(folder.id);
    return `
      <article class="data-row compact-row" data-id="${escapeAttr(folder.id)}">
        <div>
          <div class="row-title">
            <span class="badge amber">${count}</span>
            <strong>${escapeHtml(folder.name)}</strong>
          </div>
        </div>
        <div class="row-actions">
          <button class="ghost-button" data-action="filter-node-folder" data-id="${escapeAttr(folder.id)}">查看</button>
          ${iconButton("trash", "删除", `data-action="delete-node-folder" data-id="${escapeAttr(folder.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function renderSubscriptions() {
    return `
      <div class="section-stack">
        <section>
          <div class="section-heading">
            <div>
              <h3>订阅来源</h3>
              <p>抓取后存入订阅同名文件夹。再次抓取时，名称不变的节点更新连接信息，并保留分流组归属和链式代理等设置；订阅里消失的节点会删除；新节点标记为待分配。抓取失败或内容无法识别时保留原节点。</p>
            </div>
            <div class="button-row">
              <button class="primary-button" data-action="update-all-subscriptions">全部更新</button>
              <button class="ghost-button" data-action="add-subscription">新增订阅</button>
            </div>
          </div>
          <div class="field-grid">
            ${textField("订阅名称", "temp.subscriptionName", "", "例如 Airport A", "subscriptionNameInput")}
            ${textField("订阅 URL", "temp.subscriptionUrl", "", "https://...", "subscriptionUrlInput")}
          </div>
          <div class="button-row" style="margin-top: 12px;">
            <button class="primary-button" data-action="save-subscription">保存订阅</button>
            <button class="ghost-button" data-action="fetch-subscription">抓取并导入</button>
          </div>
        </section>

        ${renderSyncReport()}
        ${renderPendingNodes()}

        <section>
          <div class="data-list">
            ${
              state.subscriptions.length
                ? state.subscriptions.map((sub) => renderSubscriptionRow(sub)).join("")
                : emptyState("还没有订阅。保存 URL 后可以随时复制、抓取或导出工坊状态。")
            }
          </div>
        </section>

        ${renderSubStoreSection()}

        <section>
          <div class="section-heading">
            <div>
              <h3>订阅代理（可选）</h3>
              <p>浏览器直接抓取常被订阅服务器的 CORS 拦截（Failed to fetch）。可部署仓库中的 cors-proxy/worker.mjs 到自己的 Cloudflare Workers，再把地址填在这里。代理能看到完整订阅链接和节点内容，请只填写自己部署的代理。Sub-Store 订阅不经过此代理。</p>
            </div>
          </div>
          <div class="field-grid">
            ${textField("代理地址", "subscriptionProxy", state.subscriptionProxy, "https://sub-proxy.xxx.workers.dev/?key=你的密钥", "", "留空则直接抓取。订阅地址会编码后追加为 url 参数；地址中含 {url} 时替换该占位符。")}
          </div>
        </section>
      </div>
    `;
  }

  function renderSubStoreSection() {
    const added = new Set(state.subscriptions.map((sub) => sub.url));
    return `
      <section>
        <div class="section-heading">
          <div>
            <h3>Sub-Store</h3>
            <p>由本机 Sub-Store 抓取和处理各机场订阅，工坊按 sing-box 格式拉取节点，每个订阅对应一个节点文件夹。</p>
          </div>
        </div>
        <div class="field-grid">
          ${textField("后端地址", "subStoreBackend", state.subStoreBackend, "http://127.0.0.1:3002/你的后端路径", "", "Sub-Store「我的」→ 后端管理里，点当前后端的复制按钮得到的链接可直接粘贴；也可填 http://127.0.0.1:端口/路径前缀（SUB_STORE_FRONTEND_BACKEND_PATH）。Sub-Store 需在 SUB_STORE_CORS_ALLOWED_ORIGINS 中允许当前页面来源，直接打开 index.html 时为 null。")}
        </div>
        <div class="button-row" style="margin-top: 12px;">
          <button class="ghost-button" data-action="load-substore">读取订阅列表</button>
          ${subStoreCatalog?.some((item) => item.kind === "sub") ? `<button class="primary-button" data-action="add-substore-subs">添加全部单条订阅</button>` : ""}
        </div>
        ${subStoreCatalog ? `
          <div class="data-list" style="margin-top: 12px;">
            ${subStoreCatalog.length ? subStoreCatalog.map((item, index) => `
              <div class="data-row">
                <div>
                  <div class="row-title">
                    <span class="badge ${item.kind === "collection" ? "blue" : "green"}">${item.kind === "collection" ? "组合订阅" : "单条订阅"}</span>
                    <strong>${escapeHtml(item.displayName)}</strong>
                  </div>
                  ${item.displayName !== item.name ? `<div class="row-meta"><span>${escapeHtml(item.name)}</span></div>` : ""}
                </div>
                <div class="row-actions">
                  ${added.has(subStoreDownloadUrl(item))
                    ? `<span class="badge">已添加</span>`
                    : `<button class="ghost-button" data-action="add-substore-item" data-id="${index}">添加</button>`}
                </div>
              </div>
            `).join("") : emptyState("Sub-Store 中还没有订阅。")}
          </div>
        ` : ""}
      </section>
    `;
  }

  function renderSyncReport() {
    if (!lastSyncReport) return "";
    const list = (label, tags) => tags.length
      ? `<details><summary>${label} ${tags.length} 个</summary><div class="row-meta">${tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</div></details>`
      : "";
    return `
      <section>
        <div class="section-heading">
          <div>
            <h3>同步结果</h3>
            <p>${escapeHtml(new Date(lastSyncReport.at).toLocaleString())}：${escapeHtml(syncSummary(lastSyncReport.results))}</p>
          </div>
        </div>
        <div class="data-list">
          ${lastSyncReport.results.map((result) => result.ok ? `
            <div class="data-row">
              <div>
                <div class="row-title"><strong>${escapeHtml(result.name)}</strong></div>
                <div class="row-meta"><span>共 ${result.total} 个节点</span><span>新增 ${result.diff.added.length}</span><span>更新 ${result.diff.changed.length}</span><span>删除 ${result.diff.removed.length}</span></div>
                ${list("连接信息已更新：", result.diff.changed)}
                ${list("已删除（并已从分流组移除）：", result.diff.removed)}
              </div>
            </div>
            ${result.diff.affectedRules.length ? `<div class="warning-item">${escapeHtml(result.name)}：规则 ${escapeHtml(result.diff.affectedRules.join("、"))} 指向了已删除的节点，请改选出站。</div>` : ""}
          ` : `<div class="warning-item">${escapeHtml(result.name)} 更新失败：${escapeHtml(result.error)}，已保留原节点。</div>`).join("")}
        </div>
      </section>
    `;
  }

  function renderPendingNodes() {
    const nodes = pendingAssignNodes();
    if (!nodes.length) return "";
    const groups = state.groups.filter((group) => group.enabled);
    return `
      <section>
        <div class="section-heading">
          <div>
            <h3>待分配的新节点（${nodes.length}）</h3>
            <p>订阅中新出现的节点。勾选后加入分流组，或忽略。勾选了「包含全部节点」的分流组已自动包含它们。</p>
          </div>
        </div>
        <div class="button-row">
          <button class="ghost-button" data-action="toggle-pending-nodes">全选 / 取消</button>
          ${selectField("", "temp.pendingGroup", "", groups.map((group) => [group.id, `${group.tag}${group.includeAllNodes ? "（已含全部节点）" : ""}`]), "pendingGroupSelect")}
          <button class="primary-button" data-action="assign-pending-nodes">加入分流组</button>
          <button class="ghost-button" data-action="dismiss-pending-nodes">忽略所选</button>
          <button class="ghost-button" data-action="new-group-for-pending" title="切到分流组页新建，已勾选的节点会预填为成员">新建分流组</button>
        </div>
        <div class="data-list" style="margin-top: 12px;">
          ${nodes.map((node) => `
            <label class="data-row">
              <div class="row-title">
                <input type="checkbox" data-pending-node="${escapeAttr(node.id)}" />
                <span class="badge blue">${escapeHtml(labelFor(outboundTypes, node.type))}</span>
                <strong>${escapeHtml(node.tag)}</strong>
                <span class="row-meta"><span>${escapeHtml(node.folderId ? nodeFolderName(node.folderId) : "未分类")}</span></span>
              </div>
            </label>
          `).join("")}
        </div>
      </section>
    `;
  }

  function renderGroups() {
    return `
      <div class="section-stack">
        <section>
          <div class="section-heading">
            <div>
              <h3>分流组</h3>
              <p>selector 用于手动选择，urltest 用于自动测速；节点变化后可选择包含全部节点。</p>
            </div>
            <button class="primary-button" data-action="open-group-dialog">新增分流组</button>
          </div>
          <div class="data-list">
            ${state.groups.length ? state.groups.map((group) => renderGroupRow(group)).join("") : emptyState("还没有分流组。")}
          </div>
        </section>
      </div>
    `;
  }

  function renderRules() {
    return `
      <div class="section-stack">
        <section>
          <div class="section-heading">
            <div>
              <h3>规则集</h3>
              <p>远程 SRS 规则集适合复用 geosite/geoip，内联规则集适合少量自定义规则。</p>
            </div>
            <button class="primary-button" data-action="open-ruleset-dialog">新增规则集</button>
          </div>
          <div class="data-list">
            ${state.ruleSets.length ? state.ruleSets.map((ruleSet) => renderRuleSetRow(ruleSet)).join("") : emptyState("还没有规则集。")}
          </div>
          <div class="subpanel ruleset-hub-panel">
            <div class="section-heading compact-heading">
              <div>
                <h4>规则集中心</h4>
                <p>来自 GUI-for-Cores Ruleset-Hub，可搜索 geosite/geoip 并添加为远程规则集。</p>
              </div>
              <div class="button-row ruleset-hub-actions">
                <button class="ghost-button" data-action="update-ruleset-hub">更新中心</button>
                <button class="ghost-button" data-action="open-ruleset-hub-file">导入 JSON</button>
                <div class="button-row" id="rulesetHubPager">
                  ${renderRulesetHubPager()}
                </div>
              </div>
            </div>
            <div class="field-grid">
              <div class="field">
                <label for="rulesetHubKeyword">搜索规则集</label>
                <input id="rulesetHubKeyword" type="text" value="${escapeAttr(state.ui.rulesetHubKeyword || "")}" placeholder="例如 google、cn、geoip" data-bind="ui.rulesetHubKeyword" />
                <small id="rulesetHubSummary">${rulesetHubSummaryText()}</small>
              </div>
              <div class="inline-help">
                SRS 使用 binary 格式，JSON 使用 source 格式；“建规则”会同时添加 SRS 规则集并生成一条 route 规则。
              </div>
            </div>
            <div class="ruleset-hub-grid" id="rulesetHubGrid">
              ${getFilteredRulesetHubEntries().map((entry) => renderRulesetHubCard(entry)).join("")}
            </div>
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>路由规则</h3>
              <p>规则按顺序匹配，可用箭头或长按规则行拖动排序。sing-box 1.11+ 会使用 action 字段。</p>
            </div>
            <button class="primary-button" data-action="open-rule-dialog">新增规则</button>
          </div>
          <div class="data-list">
            ${state.rules.length ? state.rules.map((rule, index) => renderRuleRow(rule, index)).join("") : emptyState("还没有路由规则。")}
          </div>
        </section>
      </div>
    `;
  }

  function renderRulesetHubCard(entry) {
    const binaryAdded = findHubRuleset(entry, "binary");
    const sourceAdded = findHubRuleset(entry, "source");
    const binaryTag = binaryAdded?.tag || hubRulesetTag(entry, "binary");
    const ruleExists = state.rules.some((rule) => rule.conditionType === "rule_set" && splitList(rule.conditionValue).includes(binaryTag));

    return `
      <article class="ruleset-hub-card">
        <div class="row-title">
          <span class="badge ${entry.type === "geoip" ? "amber" : "blue"}">${escapeHtml(entry.type)}</span>
          <strong>${escapeHtml(entry.name)}</strong>
        </div>
        <div class="row-meta">
          <span>${entry.count || 0} 条规则</span>
          <span>${escapeHtml(binaryTag)}</span>
        </div>
        <div class="button-row">
          <button class="ghost-button" data-action="add-hub-ruleset" data-ruleset-type="${escapeAttr(entry.type)}" data-ruleset-name="${escapeAttr(entry.name)}" data-format="binary" ${binaryAdded ? "disabled" : ""}>
            ${binaryAdded ? "SRS 已添加" : "添加 SRS"}
          </button>
          <button class="ghost-button" data-action="add-hub-ruleset" data-ruleset-type="${escapeAttr(entry.type)}" data-ruleset-name="${escapeAttr(entry.name)}" data-format="source" ${sourceAdded ? "disabled" : ""}>
            ${sourceAdded ? "JSON 已添加" : "添加 JSON"}
          </button>
          <button class="primary-button" data-action="add-hub-ruleset-rule" data-ruleset-type="${escapeAttr(entry.type)}" data-ruleset-name="${escapeAttr(entry.name)}" data-format="binary" ${ruleExists ? "disabled" : ""}>
            ${ruleExists ? "规则已建" : "建规则"}
          </button>
        </div>
      </article>
    `;
  }

  function renderDns() {
    const dns = state.settings.enableDns ? buildDns() : { servers: [], rules: [] };
    const activeTags = activeRuleSetTags();
    const architectureEnabled = state.settings.dnsUseArchitectureRules !== false;
    return `
      <div class="section-stack">
        <section>
          <div class="section-heading">
            <div>
              <h3>DNS 预设库</h3>
              <p>浏览内置方案或保存当前 DNS 配置；预设只覆盖 DNS/TUN 联动，不包含节点凭据和普通路由规则。</p>
            </div>
            <div class="button-row">
              <button class="ghost-button" data-action="open-dns-preset-import">导入预设</button>
              <button class="ghost-button" data-action="export-all-dns-presets" ${state.savedDnsPresets.length ? "" : "disabled"}>导出全部自定义</button>
            </div>
          </div>
          <div class="dns-preset-save-panel">
            <div class="field">
              <label for="dnsPresetNameInput">预设名称</label>
              <input id="dnsPresetNameInput" type="text" placeholder="例如 家庭网络 / 公司网络" maxlength="80" />
            </div>
            <div class="field dns-preset-description-field">
              <label for="dnsPresetDescriptionInput">说明</label>
              <input id="dnsPresetDescriptionInput" type="text" placeholder="记录适用网络、取舍或节点要求" maxlength="500" />
            </div>
            <button class="primary-button" data-action="save-current-dns-preset">保存当前 DNS</button>
          </div>
          <div class="dns-preset-browser">
            <div class="field">
              <label for="dnsPresetKeyword">搜索预设</label>
              <input id="dnsPresetKeyword" type="search" value="${escapeAttr(state.ui.dnsPresetKeyword || "")}" placeholder="名称、说明、Fake-IP、STUN…" data-bind="ui.dnsPresetKeyword" />
            </div>
            ${selectField("来源", "ui.dnsPresetSource", state.ui.dnsPresetSource || "all", [
              ["all", "全部来源"],
              ["builtin", "内置预设"],
              ["custom", "我的预设"],
            ])}
            <div class="dns-preset-browser-summary">
              <span id="dnsPresetLibrarySummary">${escapeHtml(dnsPresetLibrarySummary())}</span>
              <button class="ghost-button" data-action="clear-dns-preset-search">清除筛选</button>
            </div>
          </div>
          <div class="dns-preset-grid" id="dnsPresetGrid">
            ${renderDnsPresetLibrary()}
          </div>
          <div class="inline-help" style="margin-top: 12px;">
            内置预设会在规则页补入所需 remote 规则集，并通过 DNS-PROXY 下载。所有规则集始终按规则页中选择的 remote、local 或 inline 类型原样生成。
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>运行策略</h3>
              <p>这里控制 DNS 是否启用、默认服务器、缓存和远程规则集下载出站。</p>
            </div>
          </div>
          <div class="field-grid three">
            ${checkboxField("启用 DNS", "settings.enableDns", state.settings.enableDns, "", "使用 sing-box 内置 DNS 处理解析。")}
            ${selectField("解析策略", "settings.dnsStrategy", state.settings.dnsStrategy, strategyOptions.map((item) => [item.value, item.label]), "", "控制默认返回 IPv4、IPv6 或二者的优先级。")}
            ${selectField("默认 DNS", "settings.dnsFinal", state.settings.dnsFinal, dnsServerTargetOptions(), "", "所有 DNS 规则未命中时使用的服务器 tag。")}
            ${selectField("域名解析器", "settings.defaultDomainResolver", state.settings.defaultDomainResolver, dnsServerTargetOptions(true), "", "路由规则需要解析域名时使用的 DNS 服务器。")}
            ${textField("DNS 超时", "settings.dnsTimeout", state.settings.dnsTimeout, "", "", "1.14 的 dns.timeout，单次 DNS 查询等待上限。")}
            ${numberField("DNS 缓存容量", "settings.dnsCacheCapacity", state.settings.dnsCacheCapacity, "", "1.11+ 的 LRU 缓存容量，低于 1024 会被忽略。")}
            ${checkboxField("乐观 DNS 缓存", "settings.dnsOptimistic", state.settings.dnsOptimistic, "", "1.14+ 功能，过期缓存先返回旧值并后台刷新。")}
            ${textField("乐观缓存时长", "settings.dnsOptimisticTimeout", state.settings.dnsOptimisticTimeout, "", "", "过期记录允许被乐观返回的最长时间。")}
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>服务器架构</h3>
              <p>生成 hosts_fix、local-dns、fakeip、ggdns 与 backup-dns，避免旧版 address/fakeip 字段。</p>
            </div>
          </div>
          ${renderDnsServerCards(dns.servers)}
          <div class="field-grid three" style="margin-top: 14px;">
            ${checkboxField("启用 hosts 自举", "settings.enableDnsHosts", state.settings.enableDnsHosts, "", "预置 DoH 域名到 IP，避免解析 DNS 服务器自身时循环。")}
            ${textareaField("hosts 映射", "settings.dnsHosts", state.settings.dnsHosts, "dns.google=8.8.8.8,8.8.4.4", "", "每行或分号一条，格式为 domain=ip1,ip2。")}
            ${textField("本地 DNS", "settings.localDns", state.settings.localDns, "", "", "local 表示系统 DNS，也可填 https/tls/udp 地址。")}
            ${textField("主远程 DNS", "settings.remoteDns", state.settings.remoteDns, "", "", "通常填 DoH/DoT，用于被污染或代理域名。")}
            ${selectField("主远程 detour", "settings.dnsRemoteDetour", state.settings.dnsRemoteDetour, dnsDetourOptions(), "", "连接主远程 DNS 时使用的出站；DIRECT 会自动不写 detour。")}
            ${selectField("主远程解析器", "settings.dnsRemoteDomainResolver", state.settings.dnsRemoteDomainResolver, dnsServerTargetOptions(true), "", "解析主远程 DNS 域名本身的服务器，常用 hosts_fix。")}
            ${checkboxField("启用备用 DNS", "settings.dnsBackupEnabled", state.settings.dnsBackupEnabled, "", "额外生成 backup-dns，方便 final 或手动规则切换。")}
            ${textField("备用 DNS", "settings.backupDns", state.settings.backupDns, "", "", "默认 Cloudflare DoH，可填其他 1.14 支持的 DNS 地址。")}
            ${selectField("备用 detour", "settings.dnsBackupDetour", state.settings.dnsBackupDetour, dnsDetourOptions(), "", "连接备用 DNS 时使用的出站。")}
            ${selectField("备用解析器", "settings.dnsBackupDomainResolver", state.settings.dnsBackupDomainResolver, dnsServerTargetOptions(true), "", "解析备用 DNS 域名本身的服务器。")}
            ${checkboxField("启用 Fake-IP", "settings.fakeIp", state.settings.fakeIp, "", "生成 type=fakeip DNS server，用假 IP 让路由层接管连接。")}
            ${textField("Fake-IP IPv4", "settings.fakeIpV4", state.settings.fakeIpV4, "", "", "Fake-IP IPv4 地址池，常用 198.18.0.0/15。")}
            ${textField("Fake-IP IPv6", "settings.fakeIpV6", state.settings.fakeIpV6, "", "", "Fake-IP IPv6 地址池；不需要 IPv6 时可保留默认。")}
            ${numberField("Fake-IP TTL", "settings.fakeIpRewriteTtl", state.settings.fakeIpRewriteTtl, "", "写入 DNS route/evaluate action 的 rewrite_ttl 秒数。")}
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>解析规则模板</h3>
              <p>按 1.14 rule action 生成 route、evaluate、reject 和 match_response 规则。</p>
            </div>
          </div>
          <div class="dns-rule-list">
            ${dnsRuleTemplateRow("本地域名", state.settings.dnsLocalRuleSets, "route local-dns", "国内、私有和游戏国区域名走本地 DNS。", activeTags)}
            ${dnsRuleTemplateRow("代理域名", state.settings.dnsFakeIpRuleSets, "route fakeip", "需要代理的域名返回 Fake-IP，并由路由规则接管。", activeTags)}
            ${dnsRuleTemplateRow("拒绝域名", state.settings.dnsRejectRuleSets, "reject", "广告、httpDNS 和显式拒绝列表直接拒绝。", activeTags)}
            ${dnsRuleTemplateRow("真实解析检查", state.settings.dnsEvaluateRuleSets, "evaluate ggdns", "先用 ggdns 真实解析，再用 match_response 过滤污染结果。", activeTags)}
          </div>
          <div class="field-grid three" style="margin-top: 14px;">
            ${checkboxField("启用规则模板", "settings.dnsUseArchitectureRules", architectureEnabled, "", "关闭后只保留基础 DNS 服务器和通用拒绝规则。")}
            ${selectField("IPv6 DNS 查询", "settings.dnsIpv6Mode", state.settings.dnsIpv6Mode, dnsIpv6ModeOptions, "", "处理 AAAA/IPv6 查询，适合没有稳定 IPv6 的网络。reject 回 REFUSED；返回空记录用 predefined 回 NOERROR 空应答，应用会直接改用 IPv4，不会当作解析失败重试。")}
            ${textField("拒绝查询类型", "settings.dnsRejectQueryTypes", state.settings.dnsRejectQueryTypes, "", "", "拒绝 SVCB/HTTPS/PTR 等容易泄露或影响兼容的类型。")}
            ${checkboxField("拒绝非 A/AAAA", "settings.dnsRejectNonAddressQueries", state.settings.dnsRejectNonAddressQueries, "", "只允许地址查询，TXT/MX/NS 等会被拒绝。")}
            ${checkboxField("响应私有 IP 拒绝", "settings.dnsResponseRejectPrivate", state.settings.dnsResponseRejectPrivate, "", "evaluate 后如果返回私有 IP，用 match_response 拒绝污染结果。")}
            ${checkboxField("无规则集 Fake-IP 兜底", "settings.dnsOfflineFakeIpFallback", state.settings.dnsOfflineFakeIpFallback, "", "规则页没有任何已启用规则集时，让 A/AAAA 走 fakeip。")}
            ${checkboxField("Fake-IP 仅处理地址查询", "settings.dnsFakeIpAddressOnly", state.settings.dnsFakeIpAddressOnly !== false, "", "为 Fake-IP 规则附加 A/AAAA 条件，避免 TXT/SRV/HTTPS 等记录被错误交给 Fake-IP。")}
            ${dnsRuleSetPicker("本地解析规则集", "settings.dnsLocalRuleSets", state.settings.dnsLocalRuleSets, "命中后 route 到 local-dns；规则集自身可以是 remote、local 或 inline。")}
            ${dnsRuleSetPicker("Fake-IP 规则集", "settings.dnsFakeIpRuleSets", state.settings.dnsFakeIpRuleSets, "命中后 route 到 fakeip，仅启用 Fake-IP 时生效。")}
            ${dnsRuleSetPicker("拒绝规则集", "settings.dnsRejectRuleSets", state.settings.dnsRejectRuleSets, "命中后直接 reject。")}
            ${dnsRuleSetPicker("真实解析检查规则集", "settings.dnsEvaluateRuleSets", state.settings.dnsEvaluateRuleSets, "命中后使用 ggdns evaluate，再执行响应检查。")}
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>入口与路由联动</h3>
              <p>这些开关写入 route 规则，用来配合 DNS hijack、Fake-IP 和防泄漏。</p>
            </div>
          </div>
          <div class="field-grid three">
            ${checkboxField("DNS hijack", "settings.dnsHijack", state.settings.dnsHijack, "", "劫持客户端 DNS 请求到 sing-box DNS。")}
            ${selectField("DNS 劫持范围", "settings.dnsHijackMode", state.settings.dnsHijackMode || "both", [
              ["both", "端口 53 或 DNS 协议（推荐）"],
              ["protocol", "仅 DNS 协议识别"],
              ["port", "仅目标端口 53"],
            ], "", "推荐同时覆盖端口 53 与协议识别，避免未被嗅探为 DNS 的传统查询绕过。")}
            ${checkboxField("阻断 QUIC", "settings.blockQuic", state.settings.blockQuic, "", "阻止 QUIC，让浏览器回退到 HTTPS/TCP。")}
            ${checkboxField("阻断 DNS 特殊端口", "settings.blockDnsPorts", state.settings.blockDnsPorts, "", "拦截 DoT/mDNS 等绕过内置 DNS 的流量。")}
            ${textField("DNS 绕过端口", "settings.dnsBypassPorts", state.settings.dnsBypassPorts, "853, 5353", "", "启用特殊端口阻断时拒绝这些端口；53 由 DNS hijack 处理。")}
            ${checkboxField("阻断已知 DoH/HTTPDNS", "settings.blockKnownDnsBypass", state.settings.blockKnownDnsBypass, "", "在路由层拒绝已启用规则集中的公共 DoH 与 HTTPDNS 服务。")}
            ${dnsRuleSetPicker("DNS 绕过规则集", "settings.dnsBypassRuleSets", state.settings.dnsBypassRuleSets, "用于路由层 reject，常选 DoH/HTTPDNS 规则集。")}
            ${selectField("STUN/DTLS 处理", "settings.stunMode", state.settings.stunMode || (state.settings.blockWebRtc ? "reject" : "allow"), [
              ["reject", "拒绝（严格）"],
              ["proxy", "强制代理（需 UDP 节点）"],
              ["allow", "跟随普通路由"],
            ], "", "强制代理会优先于普通分流处理 STUN/DTLS，需要代理节点支持 UDP；跟随普通路由则由分流决定出口。")}
            ${selectField("STUN 代理出站", "settings.stunDetour", state.settings.stunDetour, dnsDetourOptions(), "", "STUN/DTLS 选择强制代理时使用的出站，不应选择 DIRECT。")}
            ${textField("STUN/语音端口", "settings.stunPorts", state.settings.stunPorts, "例如 3478, 5349", "", "可选端口兜底；留空仅使用协议识别和域名规则，减少误伤其他 UDP 服务。")}
            ${checkboxField("移除 DNS ECS", "settings.dnsRemoveClientSubnet", state.settings.dnsRemoveClientSubnet, "", "清除交给内置 DNS 的查询中携带的客户端子网。")}
            ${checkboxField("出口缺失时禁止回退直连", "settings.failClosed", state.settings.failClosed, "", "缺失的路由出口生成拒绝动作，空分组不自动加入 DIRECT；显式 DIRECT 规则仍生效。这不是系统级断网保护。")}
            ${checkboxField("私有 IP 直连", "settings.privateDirect", state.settings.privateDirect, "", "局域网和内网地址直接连接。")}
            ${checkboxField("Fake-IP 网段代理", "settings.fakeIpRoute", state.settings.fakeIpRoute, "", "把 Fake-IP 地址段转发到默认代理。")}
            ${checkboxField("UDP route-options", "settings.enableRouteOptions", state.settings.enableRouteOptions, "", "给 UDP 启用连接优化和禁用域名反解。")}
            ${checkboxField("显式 resolve 动作", "settings.enableResolveAction", state.settings.enableResolveAction, "", "在路由链后段显式触发 DNS 解析。")}
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>NTP 与高危端口防火墙</h3>
              <p>NTP 例外位于 STUN 防护之后；端口防火墙默认位于普通用户规则之后。</p>
            </div>
          </div>
          <div class="field-grid three">
            ${selectField("NTP 路由", "settings.ntpRouteMode", state.settings.ntpRouteMode || "direct", [
              ["direct", "强制 DIRECT"],
              ["outbound", "指定出站"],
              ["follow", "跟随普通路由"],
            ], "", "同时匹配识别到的 NTP 协议和 UDP/123。")}
            ${selectField("NTP 路由出站", "settings.ntpRouteOutbound", state.settings.ntpRouteOutbound || "DIRECT", dnsDetourOptions(), "", "仅在 NTP 路由选择“指定出站”时使用。")}
            ${checkboxField("高危端口防火墙", "settings.enableHighRiskFirewall", state.settings.enableHighRiskFirewall, "", "启用分类端口拒绝规则；不会默认阻断网页、DNS、NTP、QUIC、STUN 或游戏端口。")}
            ${checkboxField("阻断 BT/PT", "settings.firewallBlockBt", state.settings.firewallBlockBt, "", "拒绝 TCP/UDP 6881-6889。")}
            ${checkboxField("阻断木马/后门", "settings.firewallBlockBackdoor", state.settings.firewallBlockBackdoor, "", "拒绝一组常见后门监听端口。")}
            ${checkboxField("阻断 VPN 端口", "settings.firewallBlockVpn", state.settings.firewallBlockVpn, "", "拒绝 OpenVPN、PPTP、L2TP/IPsec、WireGuard 常用端口；会影响合法 VPN 客户端。")}
            ${textField("自定义 TCP 端口", "settings.firewallCustomTcpPorts", state.settings.firewallCustomTcpPorts, "例如 9000, 10000-10100", "", "支持单端口和 start-end / start:end 范围；留空不追加。")}
            ${textField("自定义 UDP 端口", "settings.firewallCustomUdpPorts", state.settings.firewallCustomUdpPorts, "例如 9000, 10000-10100", "", "支持单端口和范围；与内置分类自动去重。")}
            ${selectField("防火墙优先级", "settings.firewallScope", state.settings.firewallScope || "after_user", [
              ["after_user", "用户规则之后（推荐）"],
              ["global", "用户规则之前（全局拦截）"],
            ], "", "推荐模式允许明确的用户规则先放行；全局模式会在私有 IP 和用户规则之前拒绝。")}
          </div>
          <div class="inline-help" style="margin-top: 12px;">
            系统顺序：嗅探 → DNS 劫持 → STUN 防护 → NTP → DNS/QUIC 防护 → 私有 IP/模式/Fake-IP → 用户规则 → 高危端口防火墙 → route-options → resolve → final。全局端口防火墙会提前到私有 IP 和用户规则之前。
          </div>
        </section>
      </div>
    `;
  }

  function renderDnsPresetLibrary() {
    const presets = filteredDnsPresets();
    return presets.length ? presets.map(renderDnsPresetCard).join("") : emptyState("没有匹配的 DNS 预设。可以清除筛选或保存当前配置。");
  }

  function refreshDnsPresetLibraryPanel() {
    const summary = document.getElementById("dnsPresetLibrarySummary");
    const grid = document.getElementById("dnsPresetGrid");
    if (summary) summary.textContent = dnsPresetLibrarySummary();
    if (grid) grid.innerHTML = renderDnsPresetLibrary();
  }

  function renderDnsPresetCard(preset) {
    const active = dnsPresetMatches(preset);
    const traits = dnsPresetTraits(preset.settings);
    const points = preset.points?.length ? preset.points : dnsPresetGeneratedPoints(preset.settings);
    const updated = preset.source === "custom" && preset.updatedAt ? new Date(preset.updatedAt).toLocaleString() : "";
    return `
      <article class="dns-preset-card ${active ? "active" : ""}">
        <div class="dns-preset-head">
          <span class="badge ${preset.id === "strict" ? "amber" : preset.source === "custom" ? "green" : "blue"}">${escapeHtml(preset.source === "custom" ? "CUSTOM" : preset.badge || "BUILTIN")}</span>
          <strong>${escapeHtml(preset.name)}</strong>
          ${active ? '<span class="badge green">当前</span>' : ""}
        </div>
        <p>${escapeHtml(preset.description)}</p>
        <div class="dns-preset-traits">${traits.map((trait) => `<span>${escapeHtml(trait)}</span>`).join("")}</div>
        <ul>${points.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>
        ${updated ? `<small>更新：${escapeHtml(updated)}</small>` : ""}
        <div class="button-row dns-preset-actions">
          <button class="${active ? "ghost-button" : "primary-button"}" data-action="apply-dns-preset" data-preset="${escapeAttr(preset.id)}" ${active ? "disabled" : ""}>${active ? "已应用" : "应用"}</button>
          <button class="ghost-button" data-action="export-dns-preset" data-id="${escapeAttr(preset.id)}">导出</button>
          ${preset.source === "custom" ? iconButton("trash", "删除", `data-action="delete-dns-preset" data-id="${escapeAttr(preset.id)}"`, "danger") : ""}
        </div>
      </article>
    `;
  }

  // Experimental: the DNS diagram is derived from the generated config rather
  // than from state, so it always matches what the preview will download.
  function renderLabs() {
    const graph = buildDnsGraph(buildConfig());
    const focus = state.ui.dnsGraphFocus || "";
    return `
      <section>
        <div class="section-heading">
          <div>
            <h3>DNS 代理架构图 <span class="badge amber">实验性</span></h3>
            <p>按当前生成的 config.json 绘制：DNS 查询经入口劫持后按顺序匹配 DNS 规则，交给 DNS 服务器，再经 detour 出站。点击任一节点可高亮它的上下游路径。</p>
          </div>
          ${focus && graph ? `<div class="button-row"><button class="ghost-button" data-action="focus-dns-graph" data-id="${escapeAttr(focus)}">取消高亮</button></div>` : ""}
        </div>
        ${graph ? renderDnsGraphSvg(graph, focus) + renderDnsGraphLegend() : emptyState("DNS 未启用，当前配置不包含 dns 段。可在 DNS 页开启后再查看架构图。")}
      </section>
    `;
  }

  function buildDnsGraph(config) {
    const dns = config.dns;
    if (!dns) return null;

    const nodes = [];
    const edges = [];
    const add = (column, id, title, detail, tone = "") => nodes.push({ column, id, title, detail, tone });
    const link = (from, to, kind, label = "") => edges.push({ from, to, kind, label });

    const hijack = (config.route?.rules || []).find((rule) => rule.action === "hijack-dns");
    for (const inbound of config.inbounds || []) {
      const id = `in:${inbound.tag || inbound.type}`;
      add("entry", id, inbound.tag || inbound.type, inbound.type === "tun" ? "tun · 接管系统流量" : `${inbound.type} · 代理入站`);
      link(id, "entry:hijack", "query");
    }
    if (hijack) {
      add("entry", "entry:hijack", "hijack-dns", describeDnsGraphMatch(hijack), "blue");
    } else {
      add("entry", "entry:hijack", "未配置 hijack-dns", "DNS 流量不会进入 sing-box DNS 模块", "red");
    }
    if (config.route?.default_domain_resolver) {
      add("entry", "entry:resolver", "出站域名解析", "route.default_domain_resolver");
      link("entry:resolver", `server:${config.route.default_domain_resolver}`, "resolver");
    }
    if (config.ntp?.domain_resolver) {
      add("entry", "entry:ntp", "NTP 域名解析", `ntp · ${config.ntp.server || ""}`);
      link("entry:ntp", `server:${config.ntp.domain_resolver}`, "resolver");
    }

    const rules = dns.rules || [];
    link("entry:hijack", rules.length ? "rule:0" : "rule:final", "query");
    rules.forEach((rule, index) => {
      const action = rule.action || "route";
      const tone = { reject: "red", predefined: "red", evaluate: "amber", route: "blue" }[action] || "";
      add("rule", `rule:${index}`, `#${index + 1} ${action}${rule.rcode ? ` ${rule.rcode}` : ""}${rule.server ? ` → ${rule.server}` : ""}`, describeDnsGraphMatch(rule), tone);
      if (rule.server) link(`rule:${index}`, `server:${rule.server}`, action === "evaluate" ? "evaluate" : "route");
      link(`rule:${index}`, index + 1 < rules.length ? `rule:${index + 1}` : "rule:final", "next");
    });
    const finalServer = dns.final || dns.servers?.[0]?.tag || "";
    add("rule", "rule:final", `final → ${finalServer || "未设置"}`, "所有 DNS 规则均未命中时使用", "blue");
    link("rule:final", `server:${finalServer}`, "route");

    const outboundTags = [];
    const useOutbound = (tag) => {
      if (!outboundTags.includes(tag)) outboundTags.push(tag);
      return `out:${tag}`;
    };
    for (const server of dns.servers || []) {
      const id = `server:${server.tag}`;
      let detail = server.type;
      if (server.server) detail = `${server.type} · ${server.server}`;
      if (server.type === "fakeip") detail = `fakeip · ${[server.inet4_range, server.inet6_range].filter(Boolean).join(" ")}`;
      if (server.type === "hosts") detail = `hosts · ${Object.keys(server.predefined || {}).length} 个预定义域名`;
      const leaks = Boolean(server.detour && outboundMayUseDirect(server.detour));
      add("server", id, server.tag, detail, leaks ? "amber" : "");

      const resolver = typeof server.domain_resolver === "string" ? server.domain_resolver : server.domain_resolver?.server;
      if (resolver) link(id, `server:${resolver}`, "bootstrap");
      if (server.server) link(id, useOutbound(server.detour || "DIRECT"), "detour");
      if (server.type === "fakeip") {
        const ranges = [server.inet4_range, server.inet6_range].filter(Boolean);
        const connectRule = (config.route?.rules || []).find((rule) => rule.action === "route" && (rule.ip_cidr || []).some((cidr) => ranges.includes(cidr)));
        if (connectRule) link(id, useOutbound(connectRule.outbound), "fakeip", "连接");
      }
    }

    for (const tag of outboundTags) {
      const outbound = (config.outbounds || []).find((item) => item.tag === tag);
      let detail = outbound ? outbound.type : "未找到该出站";
      if (tag === "DIRECT") detail = "direct · 本机网络直连";
      else if (outbound?.outbounds) detail = `${outbound.type} · ${outbound.outbounds.length} 个成员`;
      const tone = !outbound && tag !== "DIRECT" ? "red" : tag !== "DIRECT" && outboundMayUseDirect(tag) ? "amber" : "green";
      add("outbound", `out:${tag}`, tag, detail, tone);
    }

    const ids = new Set(nodes.map((node) => node.id));
    return { nodes, edges: edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to)) };
  }

  function describeDnsGraphMatch(rule) {
    if (rule.type === "logical") {
      return (rule.rules || []).map(describeDnsGraphMatch).join(rule.mode === "and" ? " 且 " : " 或 ");
    }
    const skip = new Set(["type", "action", "server", "outbound", "rewrite_ttl", "disable_cache", "client_subnet", "strategy", "timeout", "method", "no_drop", "rcode", "answer", "ns", "extra"]);
    const parts = Object.entries(rule)
      .filter(([key]) => !skip.has(key))
      .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(", ") : typeof value === "object" ? JSON.stringify(value) : value}`);
    return parts.join("；") || "任意查询";
  }

  function renderDnsGraphSvg(graph, focus) {
    const columns = {
      entry: { x: 16, width: 200, title: "入口" },
      rule: { x: 272, width: 280, title: "DNS 规则（按顺序）" },
      server: { x: 620, width: 230, title: "DNS 服务器" },
      outbound: { x: 930, width: 180, title: "出站 detour" },
    };
    const nodeHeight = 48;
    const gap = 16;
    const top = 44;
    const width = 1126;
    const positions = new Map();
    const rows = {};
    for (const node of graph.nodes) {
      const row = rows[node.column] || 0;
      rows[node.column] = row + 1;
      const column = columns[node.column];
      positions.set(node.id, { x: column.x, y: top + row * (nodeHeight + gap), width: column.width });
    }
    const height = top + Math.max(...Object.values(rows)) * (nodeHeight + gap) + 8;

    const related = dnsGraphRelated(graph, focus);
    const dim = (active) => (focus && !active ? " dimmed" : "");

    const edgeSvg = graph.edges
      .map((edge) => {
        const from = positions.get(edge.from);
        const to = positions.get(edge.to);
        const active = related.has(edge.from) && related.has(edge.to) && (edge.kind !== "next" || edge.from === focus || edge.to === focus);
        let path;
        let labelX = 0;
        let labelY = 0;
        if (edge.kind === "next") {
          const x = from.x + 22;
          path = `M${x},${from.y + nodeHeight} L${x},${to.y - 2}`;
        } else if (from.x === to.x) {
          // Same-column links (domain_resolver bootstrap) bulge out to the right.
          const x = from.x + from.width;
          const y1 = from.y + nodeHeight / 2;
          const y2 = to.y + nodeHeight / 2;
          path = `M${x},${y1} C${x + 44},${y1} ${x + 44},${y2} ${x + 4},${y2}`;
          labelX = x + 38;
          labelY = (y1 + y2) / 2;
        } else {
          const x1 = from.x + from.width;
          const y1 = from.y + nodeHeight / 2;
          const x2 = to.x - 4;
          const y2 = to.y + nodeHeight / 2;
          const dx = Math.max(40, (x2 - x1) / 2);
          path = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
          labelX = (x1 + x2) / 2;
          labelY = (y1 + y2) / 2 - 6;
        }
        const label = edge.label ? `<text class="dns-graph-edge-label" x="${labelX}" y="${labelY}" text-anchor="middle">${escapeHtml(edge.label)}</text>` : "";
        return `<g class="dns-graph-edge kind-${edge.kind}${dim(active)}"><path d="${path}" marker-end="url(#dns-graph-arrow-${edge.kind})" />${label}</g>`;
      })
      .join("");

    const nodeSvg = graph.nodes
      .map((node) => {
        const { x, y, width: nodeWidth } = positions.get(node.id);
        const maxUnits = Math.floor((nodeWidth - 20) / 6.4);
        return `
          <g class="dns-graph-node tone-${node.tone || "plain"}${node.id === focus ? " focused" : ""}${dim(related.has(node.id))}" data-action="focus-dns-graph" data-id="${escapeAttr(node.id)}">
            <title>${escapeHtml(`${node.title}\n${node.detail}`)}</title>
            <rect x="${x}" y="${y}" width="${nodeWidth}" height="${nodeHeight}" rx="7" />
            <text class="dns-graph-title" x="${x + 10}" y="${y + 19}">${escapeHtml(clipDnsGraphText(node.title, maxUnits - 2))}</text>
            <text class="dns-graph-detail" x="${x + 10}" y="${y + 37}">${escapeHtml(clipDnsGraphText(node.detail, maxUnits))}</text>
          </g>
        `;
      })
      .join("");

    const headers = Object.values(columns)
      .map((column) => `<text class="dns-graph-column" x="${column.x}" y="24">${escapeHtml(column.title)}</text>`)
      .join("");
    const markers = ["query", "route", "evaluate", "next", "bootstrap", "resolver", "detour", "fakeip"]
      .map((kind) => `<marker id="dns-graph-arrow-${kind}" class="kind-${kind}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" /></marker>`)
      .join("");

    return `
      <div class="dns-graph-scroll">
        <svg class="dns-graph" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="DNS 代理架构图">
          <defs>${markers}</defs>
          ${headers}
          ${edgeSvg}
          ${nodeSvg}
        </svg>
      </div>
    `;
  }

  // Walks the non-sequential edges both ways so a focused rule shows its
  // server and outbound, and a focused outbound shows who resolves through it.
  function dnsGraphRelated(graph, focus) {
    const related = new Set();
    if (!focus) return related;
    related.add(focus);
    const flowEdges = graph.edges.filter((edge) => edge.kind !== "next");
    for (const [near, far] of [["from", "to"], ["to", "from"]]) {
      const queue = [focus];
      const seen = new Set(queue);
      while (queue.length) {
        const current = queue.shift();
        for (const edge of flowEdges) {
          if (edge[near] === current && !seen.has(edge[far])) {
            seen.add(edge[far]);
            related.add(edge[far]);
            queue.push(edge[far]);
          }
        }
      }
    }
    for (const edge of graph.edges) {
      if (edge.kind === "next" && (edge.from === focus || edge.to === focus)) {
        related.add(edge.from);
        related.add(edge.to);
      }
    }
    return related;
  }

  function clipDnsGraphText(text, maxUnits) {
    let units = 0;
    let result = "";
    for (const char of String(text || "")) {
      units += char.charCodeAt(0) > 0x2e80 ? 2 : 1;
      if (units > maxUnits) return `${result}…`;
      result += char;
    }
    return result;
  }

  function renderDnsGraphLegend() {
    return `
      <div class="dns-graph-legend">
        <span><i class="kind-route"></i>route 解析</span>
        <span><i class="kind-evaluate"></i>evaluate 预解析</span>
        <span><i class="kind-next"></i>未命中 → 下一条</span>
        <span><i class="kind-bootstrap"></i>domain_resolver 自举</span>
        <span><i class="kind-detour"></i>DNS 服务器 detour</span>
        <span><i class="kind-fakeip"></i>Fake-IP 连接路由</span>
        <span><span class="badge amber">琥珀</span>detour 含 DIRECT 路径</span>
        <span><span class="badge red">红色</span>拒绝或缺失</span>
      </div>
      <p class="dns-graph-note">实验性功能：仅展示 DNS 段、hijack-dns、default_domain_resolver、NTP 解析器与 Fake-IP 路由之间的关系，不代表完整的路由匹配结果。</p>
    `;
  }

  function renderWiki() {
    const wiki = window.__DNS_WIKI_DATA__;
    if (!wiki || !Array.isArray(wiki.sections)) {
      return emptyState("DNS Wiki 内容未加载，请确认 dns-wiki.js 与 index.html 位于同一目录。");
    }

    const toc = wiki.sections
      .map((section, index) => '<a href="#wiki-' + escapeAttr(section.id) + '"><span>' + String(index + 1).padStart(2, "0") + '</span>' + escapeHtml(section.title) + '</a>')
      .join("");
    const sections = wiki.sections
      .map((section, index) => {
        const lead = section.lead ? '<p>' + escapeHtml(section.lead) + '</p>' : "";
        return '<section class="wiki-section" id="wiki-' + escapeAttr(section.id) + '">' +
          '<div class="wiki-section-heading"><span>' + String(index + 1).padStart(2, "0") + '</span><div>' +
          '<h3>' + escapeHtml(section.title) + '</h3>' + lead +
          '</div></div><div class="wiki-body">' + (section.html || "") + '</div></section>';
      })
      .join("");

    return '<div class="wiki-shell">' +
      '<nav class="wiki-toc" aria-label="DNS Wiki 目录"><strong>DNS 配置</strong><span>' + escapeHtml(wiki.version || "") + '</span>' + toc + '</nav>' +
      '<article class="wiki-document"><header class="wiki-hero">' +
      '<p class="eyebrow">sing-box 配置知识库</p><h3>' + escapeHtml(wiki.title) + '</h3>' +
      '<p>' + escapeHtml(wiki.description || "") + '</p>' +
      '<div class="wiki-meta"><span>' + escapeHtml(wiki.version || "") + '</span><span>更新：' + escapeHtml(wiki.updated || "") + '</span></div>' +
      '</header>' + sections + '</article></div>';
  }

  // How to connect AI assistants over MCP, as a Wiki-style page. The tool
  // table comes from mcp/workshop-tools.js, the definitions the servers use.
  function renderMcp() {
    const lib = window.SingboxWorkshopMcp;
    const serverPath = window.location?.protocol === "file:"
      ? `${decodeURIComponent(window.location.pathname).replace(/\/[^/]*$/, "").replace(/^\/([A-Za-z]:)/, "$1")}/mcp/server.mjs`
      : "/path/to/singbox-webconfig/mcp/server.mjs";
    const nodeConfig = JSON.stringify({ mcpServers: { "singbox-workshop": { command: "node", args: [serverPath] } } }, null, 2);
    const toolTable = (rows) => `
      <div class="wiki-table-wrap"><table>
        <thead><tr><th>工具</th><th>作用</th><th>说明</th></tr></thead>
        <tbody>${rows.map(([name, title, description]) => `<tr><td><code>${escapeHtml(name)}</code></td><td>${escapeHtml(title)}</td><td>${escapeHtml(description)}</td></tr>`).join("")}</tbody>
      </table></div>`;
    const workshopRows = lib ? lib.createWorkshopTools({ files: {} }).map((tool) => [tool.name, tool.title, tool.description]) : [];
    const clientRows = [
      ["client_status", "客户端状态", "内核是否运行、版本与模式、正在使用的配置文件、是否有未应用到内核的修改。"],
      ["list_profiles", "列出配置文件", "全部配置文件及类型（工坊 / 本地 / 远程），工坊工具只能编辑工坊配置。"],
      ["create_workshop_profile", "新建工坊配置", "新建工坊配置文件，不切换正在使用的配置。"],
      ["get_profile_config", "查看配置文件内容", "读取任一配置文件保存的 sing-box 配置，凭据隐藏。"],
    ];
    const runtimeRows = [
      ["use_profile", "切换配置文件", "内核运行中时用新配置重启内核。"],
      ["connect / disconnect", "连接 / 断开", "启动或停止内核，系统代理与 TUN 随之变化。"],
      ["apply_config", "应用到内核", "sing-box check 通过后用最新配置重启内核。"],
      ["set_mode", "切换模式", "Rule / Global / Direct 等 Clash 模式。"],
      ["list_proxy_groups / select_proxy", "分组与节点", "查看分组、为 selector 分组选择成员。"],
      ["test_latency", "测延迟", "逐个测试分组成员延迟，不切换节点。"],
    ];

    const sections = [
      {
        id: "mcp-about",
        title: "MCP 是什么",
        lead: "MCP（Model Context Protocol）让 Claude 等 AI 助手通过工具读写工坊。",
        html: `
          <p>接入后可以直接对 AI 说「把 DNS 解析策略改成仅 IPv4」「导入这几条分享链接，建一个 Netflix 分流组」「生成配置写到 D:\\sing-box\\config.json」。AI 做的每一处修改都经过与本页面相同的校验和规范化：下拉项只能选可选值，tag 自动去重，节点和规则集改名或删除时同步更新引用，规则集类型不被转换，1.15 字段按目标版本输出。</p>
          <p>有两种运行方式：</p>
          <ul>
            <li><strong>命令行版</strong>：用 Node.js 运行 <code>mcp/server.mjs</code>，编辑一份独立的工坊状态文件。</li>
            <li><strong>Sarrange 客户端内置</strong>：编辑客户端里的「工坊」配置文件；控制内核的工具默认关闭，可按需开启。</li>
          </ul>`,
      },
      {
        id: "mcp-node",
        title: "命令行版（Node.js）",
        lead: "无需安装依赖，需要 Node.js 18+ 和本项目的文件。",
        html: `
          <p>下载或克隆<a href="https://github.com/SakuraPure/singbox-webconfig" target="_blank" rel="noopener noreferrer">项目仓库</a>，然后在 Claude Code 中添加：</p>
          <pre><code>claude mcp add singbox-workshop -- node ${escapeHtml(serverPath)}</code></pre>
          <p>其他客户端（如 Claude Desktop）在配置文件中加入：</p>
          <pre><code>${escapeHtml(nodeConfig)}</code></pre>
          <ul>
            <li>状态文件默认是 <code>~/.singbox-webconfig/workshop-state.json</code>，可用 <code>--state &lt;文件&gt;</code> 或环境变量 <code>SINGBOX_WORKSHOP_STATE</code> 指定，每次修改后立即保存。</li>
            <li>状态文件的格式与本页「导出工坊状态」相同：用顶栏「导入工坊状态」打开它就能接着编辑；本页导出的状态也可以让 AI 用 <code>import_state</code> 载入。两边不会实时同步。</li>
            <li>订阅由 Node 直接抓取，没有浏览器的跨域限制。</li>
            <li><code>generate_config</code> 的 <code>output_path</code> 把完整 config.json 写到指定的绝对路径。</li>
          </ul>`,
      },
      {
        id: "mcp-sarrange",
        title: "Sarrange 客户端",
        lead: "Sarrange 内置 MCP，默认关闭。",
        html: `
          <ol>
            <li>在 Sarrange「设置 → MCP」中打开「开启 MCP」。</li>
            <li>复制设置页给出的接入命令。推荐让 MCP 客户端启动 <code>sarrange.exe --mcp</code>：它连接正在运行的 Sarrange，并自动读取访问令牌。例如 Claude Code：
              <pre><code>claude mcp add sarrange -- "&lt;Sarrange 安装目录&gt;\\sarrange.exe" --mcp</code></pre>
            </li>
            <li>也可以用 HTTP 直接连接 <code>http://127.0.0.1:47821/mcp</code>，请求头带 <code>Authorization: Bearer &lt;访问令牌&gt;</code>；设置页可以复制包含令牌的完整命令。</li>
          </ol>
          <ul>
            <li>工坊工具编辑「工坊」配置文件，用 <code>profile</code> 参数选择要编辑的配置；修改实时保存到配置文件，工坊页会同步显示。</li>
            <li>修改正在使用的配置后，内核仍运行修改前的配置，直到你在工坊页点「应用到内核」。</li>
            <li>连接、断开、切换配置文件、模式和节点、测延迟属于「运行时控制」，默认关闭，避免 AI 的操作导致断网。需要时在「设置 → MCP」中打开「允许 AI 控制内核」。</li>
            <li>端点只监听本机 127.0.0.1，拒绝浏览器网页发起的请求，并校验访问令牌。</li>
          </ul>`,
      },
      {
        id: "mcp-tools",
        title: "工具一览",
        lead: "两种方式共用工坊工具；Sarrange 另有客户端工具。",
        html: `
          <p>在 Sarrange 中，每个工坊工具多一个 <code>profile</code> 参数；<code>export_state</code>、<code>import_state</code> 和 <code>generate_config</code> 的 <code>output_path</code> 只有命令行版提供。</p>
          ${workshopRows.length ? toolTable(workshopRows) : "<p>工具列表没有加载（需要 mcp/workshop-tools.js）。</p>"}
          <h4>Sarrange 客户端工具</h4>
          ${toolTable(clientRows)}
          <h4>运行时控制（需在 Sarrange 中允许）</h4>
          ${toolTable(runtimeRows)}`,
      },
      {
        id: "mcp-security",
        title: "凭据与安全",
        lead: "AI 看不到节点凭据，完整内容只写入你指定的文件。",
        html: `
          <ul>
            <li>工具结果中，节点密码、UUID、用户名、订阅地址、Clash API 密钥等显示为 <code>&lt;hidden&gt;</code>；AI 把 <code>&lt;hidden&gt;</code> 原样写回表示保持原值。</li>
            <li>完整配置和状态只会写入你指定的文件（命令行版的 <code>generate_config</code> output_path 和 <code>export_state</code>），以及 Sarrange 自己的配置文件。</li>
            <li>你直接发给 AI 的内容（例如粘贴的分享链接）会发送到 AI 服务；不想让 AI 看到的节点或订阅，可以在本页手动导入。</li>
            <li><code>delete_items</code>、<code>apply_template</code>、<code>reset_state</code> 等会覆盖或删除数据，它们标记为 destructive，多数 MCP 客户端会在调用前请你确认。</li>
          </ul>`,
      },
      {
        id: "mcp-examples",
        title: "示例",
        lead: "直接用自然语言描述想要的配置。",
        html: `
          <ul>
            <li>「看看当前配置有哪些警告，逐条修复」</li>
            <li>「导入下面这些分享链接，新建一个 MEDIA 分流组，只包含香港节点」</li>
            <li>「添加 geosite netflix 规则集走 MEDIA 分组，放到规则最前面」</li>
            <li>「套用游戏兼容 DNS 预设，再把目标版本改成 1.15.x」</li>
            <li>「生成 Android 版配置，写到 D:\\sing-box\\config.android.json」</li>
          </ul>`,
      },
    ];

    const toc = sections
      .map((section, index) => `<a href="#${section.id}"><span>${String(index + 1).padStart(2, "0")}</span>${escapeHtml(section.title)}</a>`)
      .join("");
    const body = sections
      .map((section, index) => `
        <section class="wiki-section" id="${section.id}">
          <div class="wiki-section-heading"><span>${String(index + 1).padStart(2, "0")}</span><div>
            <h3>${escapeHtml(section.title)}</h3><p>${escapeHtml(section.lead)}</p>
          </div></div>
          <div class="wiki-body">${section.html}</div>
        </section>`)
      .join("");
    return `
      <div class="wiki-shell">
        <nav class="wiki-toc" aria-label="MCP 目录"><strong>MCP 接入</strong><span>AI 助手</span>${toc}</nav>
        <article class="wiki-document">
          <header class="wiki-hero">
            <p class="eyebrow">让 AI 助手编辑配置</p>
            <h3>用 MCP 接入 Claude 等 AI 助手</h3>
            <p>${embedHost
              ? "你正在 Sarrange 中使用工坊：在客户端「设置 → MCP」中开启后，AI 助手就能编辑这里的工坊配置。"
              : "AI 助手通过 MCP 工具读写工坊：查看和修改全部设置、节点、分组、规则与规则集，并生成 config.json。"}</p>
          </header>
          ${body}
        </article>
      </div>`;
  }

  function renderSettings() {
    return `
      <div class="section-stack">
        <section>
          <div class="section-heading">
            <div>
              <h3>基础与入站</h3>
              <p>mixed 代理适合桌面客户端，TUN 适合全局接管流量。</p>
            </div>
          </div>
          <div class="field-grid three">
            ${selectField("日志等级", "settings.logLevel", state.settings.logLevel, [
              ["trace", "trace"],
              ["debug", "debug"],
              ["info", "info"],
              ["warn", "warn"],
              ["error", "error"],
            ], "", "控制 sing-box 输出日志的详细程度。")}
            ${checkboxField("启用时间戳", "settings.timestamp", state.settings.timestamp, "", "在日志前显示时间，方便定位问题。")}
            ${selectField("最终出站", "settings.finalOutbound", state.settings.finalOutbound, outboundTargetOptions(), "", "所有规则未命中时使用的出站。")}
          </div>
          <div class="field-grid three" style="margin-top: 14px;">
            ${checkboxField("启用 mixed 入站", "settings.enableMixed", state.settings.enableMixed, "", "提供 HTTP/SOCKS 混合代理端口。")}
            ${textField("mixed 监听", "settings.mixedListen", state.settings.mixedListen, "", "", "mixed 入站绑定的本机地址。")}
            ${numberField("mixed 端口", "settings.mixedPort", state.settings.mixedPort, "", "mixed 代理监听端口。")}
            ${checkboxField("设为系统代理", "settings.mixedSystemProxy", state.settings.mixedSystemProxy, "", "mixed 入站 set_system_proxy：启动时设置、退出时还原系统代理（Windows/macOS/Linux 桌面）。")}
            ${checkboxField("启用 TUN", "settings.enableTun", state.settings.enableTun, "", "创建虚拟网卡接管系统流量。")}
            ${targetsSingBox115()
              ? checkboxField("multi_queue", "settings.tunMultiQueue", state.settings.tunMultiQueue, "", "1.15+ 仅 Linux：基于 IFF_MULTI_QUEUE 让吞吐随 CPU 核数扩展。1.15 已弃用 stack，改用 sing-tun 自有网络栈。")
              : selectField("TUN stack", "settings.tunStack", state.settings.tunStack, [
                ["mixed", "mixed"],
                ["system", "system"],
                ["gvisor", "gvisor"],
              ], "", "选择 TUN 使用的网络栈。目标版本为 1.15.x 时不再输出。")}
            ${numberField("TUN MTU", "settings.tunMtu", state.settings.tunMtu, "", "虚拟网卡最大包大小，异常时可降到 1500。")}
            ${textField("TUN 地址", "settings.tunAddress", state.settings.tunAddress, "", "", "分配给 TUN 虚拟网卡的地址段。")}
            ${textField("UDP 超时", "settings.tunUdpTimeout", state.settings.tunUdpTimeout, "", "", "UDP 会话无数据后的清理时间。")}
            ${checkboxField("auto_route", "settings.autoRoute", state.settings.autoRoute, "", "自动把系统流量路由进 TUN。")}
            ${checkboxField("strict_route", "settings.strictRoute", state.settings.strictRoute, "", "启用严格路由；Windows 下防止其他网卡的普通 DNS 泄漏，不是系统级断网保护。")}
            ${checkboxField("TUN 不接管 Docker", "settings.tunBypassDocker", state.settings.tunBypassDocker, "", "让 Docker 网桥和容器网段绕过 TUN：输出 route_exclude_address 与 exclude_interface（1.10+ 字段，1.14/1.15 通用），需要 auto_route。")}
            ${textField("Docker 网卡", "settings.tunDockerInterfaces", state.settings.tunDockerInterfaces, "docker0, br-xxxx", "", "exclude_interface：仅 Linux 生效（其他平台忽略），容器经这些网卡转发的流量不进 TUN。compose 网桥名为 br-<网络ID>，可用 ip link 查看。留空不输出。")}
            ${textField("Docker 网段", "settings.tunDockerAddresses", state.settings.tunDockerAddresses, "172.17.0.0/16", "", "route_exclude_address：访问这些网段的流量不进 TUN。默认覆盖 docker0、首个 compose 网络和 Docker Desktop；不要包含 TUN 自身地址段。")}
            ${checkboxField("UDP 端点独立映射与过滤", "settings.endpointIndependentNat", state.settings.endpointIndependentNat, "", "显式设置 udp_mapping / udp_filtering 为 endpoint_independent；关闭时使用内核默认值，不能保证代理服务器的 NAT 类型。")}
            ${checkboxField("流量嗅探", "settings.sniff", state.settings.sniff, "", "从 TLS/HTTP 中识别真实域名用于分流。")}
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>实验功能</h3>
              <p>Clash API 方便外部面板切换分组，cache file 用于缓存规则集与 Fake-IP。</p>
            </div>
          </div>
          <div class="field-grid three">
            ${checkboxField("启用 Clash API", "settings.enableClashApi", state.settings.enableClashApi, "", "开启面板/API 控制接口。")}
            ${checkboxField("Clash 模式规则", "settings.clashModeRules", state.settings.clashModeRules, "", "生成 clash_mode = Direct / Global 的路由与 DNS 规则，客户端、面板可在规则 / 全局 / 直连间即时切换，无需重启。")}
            ${selectField("API 输出", "settings.apiMode", state.settings.apiMode, [
              ["services", "services.api"],
              ["legacy", "experimental.clash_api"],
            ], "", "1.14 推荐 services.api，旧面板可用 legacy。")}
            ${textField("控制器地址", "settings.clashController", state.settings.clashController, "", "", "API 监听地址和端口。")}
            ${textField("CORS Origin", "settings.apiCorsOrigin", state.settings.apiCorsOrigin, "", "", "允许访问 API 的浏览器来源。")}
            ${checkboxField("允许私有网络", "settings.apiAllowPrivateNetwork", state.settings.apiAllowPrivateNetwork, "", "允许来自私有网络的面板请求。")}
            ${checkboxField("内置面板", "settings.apiDashboard", state.settings.apiDashboard, "", "启用 sing-box 自带管理面板。")}
            ${textField("external_ui", "settings.clashUi", state.settings.clashUi, "", "", "legacy Clash API 的外部面板目录。")}
            ${textField("secret", "settings.clashSecret", state.settings.clashSecret, "", "", "legacy Clash API 的访问密钥。")}
            ${checkboxField("启用 cache file", "settings.enableCacheFile", state.settings.enableCacheFile, "", "把缓存持久化到磁盘，重启后保留。")}
            ${checkboxField("保存 Fake-IP", "settings.storeFakeIp", state.settings.storeFakeIp, "", "保存 Fake-IP 与域名映射。")}
            ${checkboxField("保存 DNS 缓存", "settings.storeDns", state.settings.storeDns, "", "保存 DNS 缓存，减少重启后的查询。")}
            ${targetsSingBox115() ? textField("cache 写缓冲", "settings.cacheBufferSize", state.settings.cacheBufferSize, "1MB", "", "1.15+ cache_file.buffer_size，留空使用默认 1MB。") : ""}
            ${targetsSingBox115() ? textField("cache 刷新间隔", "settings.cacheFlushInterval", state.settings.cacheFlushInterval, "例如 5m", "", "1.15+ cache_file.flush_interval，留空则不自动定时刷新写缓冲。") : ""}
            ${checkboxField("启用 NTP", "settings.enableNtp", state.settings.enableNtp, "", "让 sing-box 定时同步时间。")}
            ${textField("NTP 服务器", "settings.ntpServer", state.settings.ntpServer, "", "", "用于校准时间的服务器。")}
            ${textField("NTP 间隔", "settings.ntpInterval", state.settings.ntpInterval, "", "", "两次时间同步之间的间隔。")}
            ${selectField("NTP 连接 detour", "settings.ntpDetour", state.settings.ntpDetour || "DIRECT", dnsDetourOptions(), "", "sing-box 自身连接 NTP 服务器使用的出站；与流量路由规则相互独立。")}
            ${selectField("NTP 域名解析器", "settings.ntpDomainResolver", state.settings.ntpDomainResolver || "local-dns", dnsServerTargetOptions(true), "", "解析 NTP 服务器域名，建议选择可自举且不会形成回环的 DNS server。")}
            ${checkboxField("自动检测网卡", "settings.autoDetectInterface", state.settings.autoDetectInterface, "", "自动选择当前可用的出口网卡。")}
          </div>
        </section>
      </div>
    `;
  }

  function renderDnsServerCards(servers) {
    if (!servers.length) return emptyState("DNS 未启用，预览中不会生成 dns 字段。");
    return `
      <div class="dns-flow">
        ${servers
          .map((server) => {
            const detail = describeDnsServer(server);
            return `
              <div class="dns-card">
                <div class="dns-card-head">
                  <span class="badge ${dnsBadgeClass(server.type)}">${escapeHtml(server.type || "legacy")}</span>
                  <strong>${escapeHtml(server.tag || "untagged")}</strong>
                </div>
                <div class="row-meta">
                  ${detail.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function describeDnsServer(server) {
    const detail = [];
    if (server.server) detail.push(`server: ${server.server}${server.server_port ? `:${server.server_port}` : ""}`);
    if (server.path) detail.push(`path: ${server.path}`);
    if (server.detour) detail.push(`detour: ${server.detour}`);
    if (server.domain_resolver) detail.push(`resolver: ${server.domain_resolver}`);
    if (server.inet4_range) detail.push(`IPv4: ${server.inet4_range}`);
    if (server.predefined) detail.push(`${Object.keys(server.predefined).length} hosts`);
    return detail.length ? detail : ["system/default"];
  }

  function dnsBadgeClass(type) {
    if (type === "fakeip") return "blue";
    if (type === "hosts" || type === "local") return "green";
    if (["https", "tls", "h3", "quic"].includes(type)) return "amber";
    return "";
  }

  function dnsRuleTemplateRow(title, tagsText, action, note, activeTags) {
    const tags = splitList(tagsText);
    const active = tags.filter((tag) => activeTags.has(tag));
    const inactive = tags.filter((tag) => !activeTags.has(tag));
    return `
      <div class="data-row dns-rule-row">
        <div>
          <div class="row-title">
            <span class="badge">${escapeHtml(action)}</span>
            <strong>${escapeHtml(title)}</strong>
          </div>
          <div class="row-meta">
            <span>已启用 ${active.length}/${tags.length || 0}</span>
            ${active.slice(0, 8).map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}
            ${inactive.length ? `<span>未启用: ${escapeHtml(inactive.slice(0, 5).join(", "))}${inactive.length > 5 ? "..." : ""}</span>` : ""}
          </div>
          <small>${escapeHtml(note)}</small>
        </div>
      </div>
    `;
  }

  function dnsRuleSetPicker(label, bind, value, help = "") {
    recordField("ruleSets", label, bind, help, state.ruleSets.map((ruleSet) => ({ value: ruleSet.tag, label: `${ruleSet.type || "remote"}${ruleSet.enabled ? "" : "，已停用"}` })));
    const selected = splitList(value);
    const selectedSet = new Set(selected);
    const knownTags = new Set(state.ruleSets.map((ruleSet) => ruleSet.tag));
    const ruleSets = [...state.ruleSets].sort((a, b) => {
      if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
      const typeOrder = { remote: 0, local: 1, inline: 2 };
      return (typeOrder[a.type] ?? 9) - (typeOrder[b.type] ?? 9) || a.tag.localeCompare(b.tag);
    });
    const missing = selected.filter((tag) => !knownTags.has(tag));
    const options = [
      ...ruleSets.map((ruleSet) => `
        <label class="dns-ruleset-option ${ruleSet.enabled ? "" : "disabled"}">
          <input type="checkbox" value="${escapeAttr(ruleSet.tag)}" data-dns-ruleset-bind="${escapeAttr(bind)}" ${selectedSet.has(ruleSet.tag) ? "checked" : ""} />
          <span class="badge ${ruleSet.type === "remote" ? "green" : ruleSet.type === "inline" ? "amber" : "blue"}">${escapeHtml(ruleSet.type || "remote")}</span>
          <strong>${escapeHtml(ruleSet.tag)}</strong>
          <small>${ruleSet.enabled ? "已启用" : "已停用，不会生成"}</small>
        </label>
      `),
      ...missing.map((tag) => `
        <label class="dns-ruleset-option missing">
          <input type="checkbox" value="${escapeAttr(tag)}" data-dns-ruleset-bind="${escapeAttr(bind)}" checked />
          <span class="badge red">missing</span>
          <strong>${escapeHtml(tag)}</strong>
          <small>规则页中不存在</small>
        </label>
      `),
    ];
    return `
      <div class="field full dns-ruleset-picker-field">
        <label>${fieldLabel(label, help)}</label>
        <details class="dns-ruleset-picker" data-picker-bind="${escapeAttr(bind)}">
          <summary>
            <span data-picker-summary>${escapeHtml(dnsRuleSetPickerSummary(selected))}</span>
            <span aria-hidden="true">⌄</span>
          </summary>
          <div class="dns-ruleset-picker-menu">
            ${options.length ? options.join("") : `<div class="empty-state">规则页还没有规则集。请先添加 remote、local 或 inline 规则集。</div>`}
          </div>
        </details>
      </div>
    `;
  }

  function dnsRuleSetPickerSummary(selected) {
    if (!selected.length) return "未选择规则集";
    const preview = selected.slice(0, 2).join(", ");
    return selected.length > 2 ? `已选 ${selected.length} 个：${preview}…` : `已选 ${selected.length} 个：${preview}`;
  }

  function refreshDnsRuleSetPickerSummary(picker, selected) {
    const summary = picker?.querySelector("[data-picker-summary]");
    if (summary) summary.textContent = dnsRuleSetPickerSummary(selected);
  }

  function renderNodeRow(node, selectedSet = null, folderNames = null) {
    const folderLabel = node.folderId
      ? `文件夹: ${(folderNames ? folderNames.get(node.folderId) : nodeFolderName(node.folderId)) || "未分类"}`
      : "未分类";
    const detail = [
      folderLabel,
      node.server ? `${node.server}:${node.serverPort || ""}` : "",
      node.transportType && node.transportType !== "tcp" ? node.transportType : "",
      node.detour ? `链: ${node.detour}` : "",
      node.tlsEnabled ? "TLS" : "",
      node.source ? `来源: ${node.source}` : "",
    ].filter(Boolean);
    const checked = selectedSet ? selectedSet.has(node.id) : getSelectedNodeIds().includes(node.id);

    return `
      <article class="data-row" data-id="${escapeAttr(node.id)}">
        <div>
          <div class="row-title">
            <input class="node-select" type="checkbox" data-node-select="${escapeAttr(node.id)}" aria-label="选择 ${escapeAttr(node.tag)}" ${checked ? "checked" : ""} />
            <span class="badge blue">${escapeHtml(labelFor(outboundTypes, node.type))}</span>
            <strong>${escapeHtml(node.tag)}</strong>
            ${node.pendingAssign ? `<span class="badge amber">待分配</span>` : ""}
          </div>
          <div class="row-meta">${detail.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          ${iconButton("edit", "编辑", `data-action="edit-node" data-id="${escapeAttr(node.id)}"`)}
          ${iconButton("copy", "复制", `data-action="clone-node" data-id="${escapeAttr(node.id)}"`)}
          ${iconButton("trash", "删除", `data-action="delete-node" data-id="${escapeAttr(node.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function renderSubscriptionRow(sub) {
    const created = sub.createdAt ? new Date(sub.createdAt).toLocaleString() : "";
    return `
      <article class="data-row" data-id="${escapeAttr(sub.id)}">
        <div>
          <div class="row-title">
            <span class="badge green">${sub.source === "substore" ? "Sub-Store" : "URL"}</span>
            <strong>${escapeHtml(sub.name || "未命名订阅")}</strong>
          </div>
          <div class="row-meta">
            <span>${escapeHtml(sub.source === "substore" ? "通过本机 Sub-Store 拉取（sing-box 格式）" : shorten(sub.url, 84))}</span>
            ${created ? `<span>${escapeHtml(created)}</span>` : ""}
          </div>
        </div>
        <div class="row-actions">
          <button class="ghost-button" data-action="fetch-subscription-id" data-id="${escapeAttr(sub.id)}">抓取</button>
          ${iconButton("copy", "复制 URL", `data-action="copy-subscription" data-id="${escapeAttr(sub.id)}"`)}
          ${iconButton("trash", "删除", `data-action="delete-subscription" data-id="${escapeAttr(sub.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function renderGroupRow(group) {
    const members = resolveGroupMembers(group);
    const usedRules = rulesUsingOutbound(group.tag);
    const associations = [
      state.settings.finalOutbound === group.tag ? "默认出站" : "",
      usedRules.length ? `关联规则: ${usedRules.map((rule) => rule.name || rule.id).join(", ")}` : "未被规则直接使用",
    ].filter(Boolean);
    const meta = [
      group.enabled ? "已启用" : "已停用",
      group.includeAllNodes ? "包含全部节点" : "",
      `${members.length} 个成员`,
      ...associations.map((item) => shorten(item, 64)),
      group.type === "urltest" ? `${group.interval || "10m"} / ${group.tolerance || 50}ms` : "",
    ].filter(Boolean);

    return `
      <article class="data-row" data-id="${escapeAttr(group.id)}">
        <div>
          <div class="row-title">
            <span class="badge ${group.type === "urltest" ? "amber" : "blue"}">${escapeHtml(group.type)}</span>
            <strong>${escapeHtml(group.tag)}</strong>
          </div>
          <div class="row-meta">${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          ${iconButton("up", "上移", `data-action="move-group" data-id="${escapeAttr(group.id)}" data-direction="-1"`)}
          ${iconButton("down", "下移", `data-action="move-group" data-id="${escapeAttr(group.id)}" data-direction="1"`)}
          ${iconButton("edit", "编辑", `data-action="edit-group" data-id="${escapeAttr(group.id)}"`)}
          ${iconButton("trash", "删除", `data-action="delete-group" data-id="${escapeAttr(group.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function renderRuleSetRow(ruleSet) {
    const outputType = ruleSet.type || "remote";
    const effectiveLocation = outputType === "remote"
      ? normalizeRuleSetUrl(ruleSet.url)
      : outputType === "local"
        ? ruleSet.path || "未设置 path"
        : outputType === "inline"
          ? "inline"
          : "";
    const meta = [
      ruleSet.enabled ? "已启用" : "已停用",
      ruleSet.format || "source",
      `按 ${outputType} 类型原样输出`,
      outputType === "remote" ? `下载: ${ruleSetDownloadOutbound(ruleSet)}` : "",
      shorten(effectiveLocation, 72),
    ].filter(Boolean);

    return `
      <article class="data-row" data-id="${escapeAttr(ruleSet.id)}">
        <div>
          <div class="row-title">
            <span class="badge ${outputType === "remote" ? "green" : outputType === "inline" ? "amber" : "blue"}">${escapeHtml(outputType)}</span>
            <strong>${escapeHtml(ruleSet.tag)}</strong>
          </div>
          <div class="row-meta">${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          ${iconButton("edit", "编辑", `data-action="edit-ruleset" data-id="${escapeAttr(ruleSet.id)}"`)}
          ${iconButton("copy", "复制", `data-action="clone-ruleset" data-id="${escapeAttr(ruleSet.id)}"`)}
          ${iconButton("trash", "删除", `data-action="delete-ruleset" data-id="${escapeAttr(ruleSet.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function renderRuleRow(rule, index) {
    const target = rule.action === "route" ? rule.outbound : rule.action;
    const meta = [
      rule.enabled ? "已启用" : "已停用",
      labelFor(routeConditionTypes, rule.conditionType),
      shorten(rule.conditionValue, 70),
      target,
    ].filter(Boolean);

    return `
      <article class="data-row rule-row" data-id="${escapeAttr(rule.id)}" data-sortable-rule="true" title="长按后拖动排序">
        <div>
          <div class="row-title">
            <span class="badge ${rule.action === "reject" ? "red" : "blue"}">${escapeHtml(rule.action)}</span>
            <strong>${escapeHtml(rule.name || `规则 ${index + 1}`)}</strong>
          </div>
          <div class="row-meta">${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          ${iconButton("up", "上移", `data-action="move-rule" data-id="${escapeAttr(rule.id)}" data-direction="-1"`)}
          ${iconButton("down", "下移", `data-action="move-rule" data-id="${escapeAttr(rule.id)}" data-direction="1"`)}
          ${iconButton("edit", "编辑", `data-action="edit-rule" data-id="${escapeAttr(rule.id)}"`)}
          ${iconButton("trash", "删除", `data-action="delete-rule" data-id="${escapeAttr(rule.id)}"`, "danger")}
        </div>
      </article>
    `;
  }

  function bindGlobalEvents() {
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("input", handleBoundInput);
    document.addEventListener("change", handleBoundInput);
    document.addEventListener("pointerdown", handleRuleReorderPointerDown);
    document.addEventListener("pointermove", handleRuleReorderPointerMove, { passive: false });
    document.addEventListener("pointerup", handleRuleReorderPointerUp);
    document.addEventListener("pointercancel", cancelRuleReorder);
    document.addEventListener("contextmenu", handleRuleReorderContextMenu);
    if (typeof window.addEventListener === "function") {
      window.addEventListener("blur", cancelRuleReorder);
    }

    els.copyButton.addEventListener("click", copyConfig);
    els.formatButton.addEventListener("click", () => refreshPreview(true));
    els.downloadButton.addEventListener("click", downloadConfig);
    els.downloadAndroidButton.addEventListener("click", downloadAndroidConfig);
    els.downloadIosButton.addEventListener("click", downloadIosConfig);
    els.resetButton.addEventListener("click", resetState);
    els.themeButton.addEventListener("click", cycleTheme);
    els.importStateButton.addEventListener("click", () => els.stateInput.click());
    els.exportStateButton.addEventListener("click", exportState);
    els.collapsePreviewButton.addEventListener("click", () => {
      state.ui.previewCollapsed = !state.ui.previewCollapsed;
      syncPreviewCollapseState();
      if (!isPreviewHidden()) syncPreviewDom(true);
      persistState();
    });
    window.addEventListener?.("pagehide", writePersistedState);

    els.fileInput.addEventListener("change", handleImportFile);
    els.stateInput.addEventListener("change", handleStateFile);
    els.dnsPresetInput.addEventListener("change", handleDnsPresetFile);
    els.rulesetHubInput.addEventListener("change", handleRulesetHubFile);

    els.nodeForm.addEventListener("submit", saveNodeFromDialog);
    els.groupForm.addEventListener("submit", saveGroupFromDialog);
    els.ruleForm.addEventListener("submit", saveRuleFromDialog);
    els.ruleSetForm.addEventListener("submit", saveRuleSetFromDialog);
  }

  function bindPanelEvents() {
    // The document-level handlers read data-action/data-bind from freshly rendered panels.
  }

  function handleDocumentClick(event) {
    if (ruleReorderState.suppressClick) {
      ruleReorderState.suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    const button = event.target.closest("[data-action], .nav-button");
    if (!button) return;

    if (button.classList.contains("nav-button")) {
      const changed = state.ui.currentView !== button.dataset.view;
      state.ui.currentView = button.dataset.view;
      render();
      if (changed && typeof window.scrollTo === "function") window.scrollTo(0, 0);
      return;
    }

    const action = button.dataset.action;
    const id = button.dataset.id;

    const actions = {
      "focus-dns-graph": () => {
        state.ui.dnsGraphFocus = state.ui.dnsGraphFocus === id ? "" : id;
        render();
      },
      "open-node-dialog": () => openNodeDialog(),
      "edit-node": () => openNodeDialog(id),
      "clone-node": () => cloneNode(id),
      "delete-node": () => deleteById("nodes", id),
      "dedupe-nodes": dedupeNodeTags,
      "create-node-folder": createNodeFolder,
      "filter-node-folder": () => filterNodeFolder(id),
      "delete-node-folder": () => deleteNodeFolder(id),
      "select-visible-nodes": selectVisibleNodes,
      "clear-node-selection": clearNodeSelection,
      "move-selected-nodes": moveSelectedNodes,
      "delete-selected-nodes": deleteSelectedNodes,
      "open-import-file": () => els.fileInput.click(),
      "import-text": importTextarea,
      "clear-import-text": clearImportTextarea,
      "save-subscription": saveSubscriptionFromInputs,
      "add-subscription": focusSubscriptionInputs,
      "fetch-subscription": fetchSubscriptionFromInputs,
      "fetch-subscription-id": () => fetchSubscriptionById(id),
      "copy-subscription": () => copySubscriptionUrl(id),
      "update-all-subscriptions": updateAllSubscriptions,
      "load-substore": loadSubStoreCatalog,
      "add-substore-item": () => subStoreCatalog?.[Number(id)] && addSubStoreSubscriptions([subStoreCatalog[Number(id)]]),
      "add-substore-subs": () => addSubStoreSubscriptions((subStoreCatalog || []).filter((item) => item.kind === "sub")),
      "assign-pending-nodes": assignPendingNodes,
      "dismiss-pending-nodes": dismissPendingNodes,
      "toggle-pending-nodes": togglePendingNodes,
      "new-group-for-pending": newGroupForPendingNodes,
      "delete-subscription": () => deleteById("subscriptions", id),
      "open-group-dialog": () => openGroupDialog(),
      "edit-group": () => openGroupDialog(id),
      "move-group": () => moveItem("groups", id, Number(button.dataset.direction)),
      "delete-group": () => deleteById("groups", id),
      "check-member-section": () => setMemberSectionChecked(button.dataset.memberTags, true),
      "uncheck-member-section": () => setMemberSectionChecked(button.dataset.memberTags, false),
      "open-ruleset-dialog": () => openRuleSetDialog(),
      "edit-ruleset": () => openRuleSetDialog(id),
      "clone-ruleset": () => cloneRuleSet(id),
      "delete-ruleset": () => deleteById("ruleSets", id),
      "update-ruleset-hub": updateRulesetHub,
      "open-ruleset-hub-file": () => els.rulesetHubInput.click(),
      "prev-ruleset-hub-page": () => setRulesetHubPage(state.ui.rulesetHubPage - 1),
      "next-ruleset-hub-page": () => setRulesetHubPage(state.ui.rulesetHubPage + 1),
      "add-hub-ruleset": () => addHubRulesetFromButton(button, false),
      "add-hub-ruleset-rule": () => addHubRulesetFromButton(button, true),
      "open-rule-dialog": () => openRuleDialog(),
      "edit-rule": () => openRuleDialog(id),
      "move-rule": () => moveItem("rules", id, Number(button.dataset.direction)),
      "delete-rule": () => deleteById("rules", id),
      "close-dialog": () => button.closest("dialog")?.close(),
      "apply-template": () => applyTemplate(button.dataset.template),
      "apply-dns-preset": () => applyDnsPreset(button.dataset.preset, true),
      "save-current-dns-preset": saveCurrentDnsPresetFromInputs,
      "open-dns-preset-import": () => els.dnsPresetInput.click(),
      "export-dns-preset": () => exportDnsPreset(id),
      "export-all-dns-presets": exportAllDnsPresets,
      "delete-dns-preset": () => deleteDnsPreset(id),
      "clear-dns-preset-search": clearDnsPresetSearch,
      "save-current-config": saveCurrentConfig,
      "apply-saved-config": () => applySavedConfig(id),
      "copy-saved-config": () => copySavedConfig(id),
      "download-saved-config": () => downloadSavedConfig(id),
      "delete-saved-config": () => deleteSavedItem("savedConfigs", id, "配置"),
      "save-current-template": saveCurrentTemplate,
      "apply-saved-template": () => applySavedTemplate(id),
      "delete-saved-template": () => deleteSavedItem("savedTemplates", id, "模板"),
      "open-view": () => {
        state.ui.currentView = button.dataset.viewTarget;
        render();
        if (typeof window.scrollTo === "function") window.scrollTo(0, 0);
      },
    };

    if (actions[action]) {
      actions[action]();
    }
  }

  function handleRuleReorderPointerDown(event) {
    const target = event.target && typeof event.target.closest === "function" ? event.target : null;
    const row = target?.closest("[data-sortable-rule]");
    if (!row || event.isPrimary === false) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (target.closest("button, input, select, textarea, a, [data-action]")) return;

    cancelRuleReorder();
    ruleReorderState.pointerId = event.pointerId;
    ruleReorderState.ruleId = row.dataset.id;
    ruleReorderState.row = row;
    ruleReorderState.startX = event.clientX;
    ruleReorderState.startY = event.clientY;
    ruleReorderState.timer = setTimeout(() => beginRuleReorder(), RULE_REORDER_LONG_PRESS_MS);
    row.classList.toggle("pressing", true);
  }

  function handleRuleReorderPointerMove(event) {
    if (event.pointerId !== ruleReorderState.pointerId) return;

    if (!ruleReorderState.active) {
      const distance = Math.hypot(
        event.clientX - ruleReorderState.startX,
        event.clientY - ruleReorderState.startY,
      );
      if (distance > RULE_REORDER_MOVE_THRESHOLD) cancelRuleReorder();
      return;
    }

    event.preventDefault();
    updateRuleDragPosition(event.clientX, event.clientY);
    updateRuleDropTarget(event.clientY);
  }

  function handleRuleReorderPointerUp(event) {
    if (event.pointerId !== ruleReorderState.pointerId) return;

    if (!ruleReorderState.active) {
      cancelRuleReorder();
      return;
    }

    event.preventDefault();
    const row = ruleReorderState.row;
    const ruleId = ruleReorderState.ruleId;
    const dropIndex = ruleReorderState.dropIndex;
    if (row && typeof row.releasePointerCapture === "function") {
      try {
        row.releasePointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture may already have been released by the browser.
      }
    }

    cancelRuleReorder();
    ruleReorderState.suppressClick = true;
    setTimeout(() => {
      ruleReorderState.suppressClick = false;
    }, 0);

    if (Number.isInteger(dropIndex)) moveItemToIndex("rules", ruleId, dropIndex);
  }

  function handleRuleReorderContextMenu(event) {
    if (!ruleReorderState.active) return;
    event.preventDefault();
  }

  function beginRuleReorder() {
    const { row, pointerId } = ruleReorderState;
    if (!row || pointerId === null) return;

    ruleReorderState.active = true;
    row.classList.toggle("pressing", false);
    row.classList.toggle("dragging", true);
    if (typeof row.setAttribute === "function") row.setAttribute("aria-grabbed", "true");
    document.body.classList.toggle("rule-reordering", true);
    if (typeof row.setPointerCapture === "function") {
      try {
        row.setPointerCapture(pointerId);
      } catch (error) {
        // Pointer capture is not available in every embedded browser.
      }
    }
    updateRuleDragPosition(ruleReorderState.startX, ruleReorderState.startY);
    updateRuleDropTarget(ruleReorderState.startY);
  }

  function updateRuleDragPosition(clientX, clientY) {
    const row = ruleReorderState.row;
    if (!row || !row.style || typeof row.style.setProperty !== "function") return;

    const offsetX = Number(clientX) - ruleReorderState.startX;
    const offsetY = Number(clientY) - ruleReorderState.startY;
    row.style.setProperty("--rule-drag-x", `${Number.isFinite(offsetX) ? offsetX : 0}px`);
    row.style.setProperty("--rule-drag-y", `${Number.isFinite(offsetY) ? offsetY : 0}px`);
  }

  function updateRuleDropTarget(clientY) {
    const rows = Array.from(document.querySelectorAll("[data-sortable-rule]") || [])
      .filter((row) => row !== ruleReorderState.row);
    let dropIndex = rows.length;
    let dropRow = rows[rows.length - 1] || null;
    let dropPosition = "after";

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const rect = row.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) {
        dropIndex = index;
        dropRow = row;
        dropPosition = "before";
        break;
      }
    }

    ruleReorderState.dropIndex = dropIndex;
    ruleReorderState.dropRow = dropRow;
    ruleReorderState.dropPosition = dropPosition;

    document.querySelectorAll("[data-sortable-rule]").forEach((row) => {
      row.classList.toggle("drop-before", row === dropRow && dropPosition === "before");
      row.classList.toggle("drop-after", row === dropRow && dropPosition === "after");
    });
  }

  function cancelRuleReorder() {
    if (ruleReorderState.timer !== null && typeof clearTimeout === "function") {
      clearTimeout(ruleReorderState.timer);
    }

    if (ruleReorderState.row) {
      ruleReorderState.row.classList.toggle("pressing", false);
      ruleReorderState.row.classList.toggle("dragging", false);
      if (ruleReorderState.row.style && typeof ruleReorderState.row.style.removeProperty === "function") {
        ruleReorderState.row.style.removeProperty("--rule-drag-x");
        ruleReorderState.row.style.removeProperty("--rule-drag-y");
      }
      if (typeof ruleReorderState.row.setAttribute === "function") {
        ruleReorderState.row.setAttribute("aria-grabbed", "false");
      }
    }

    document.querySelectorAll("[data-sortable-rule]").forEach((row) => {
      row.classList.toggle("drop-before", false);
      row.classList.toggle("drop-after", false);
    });
    document.body.classList.toggle("rule-reordering", false);

    ruleReorderState.pointerId = null;
    ruleReorderState.ruleId = "";
    ruleReorderState.row = null;
    ruleReorderState.startX = 0;
    ruleReorderState.startY = 0;
    ruleReorderState.timer = null;
    ruleReorderState.active = false;
    ruleReorderState.dropIndex = null;
    ruleReorderState.dropRow = null;
    ruleReorderState.dropPosition = "after";
  }

  function handleBoundInput(event) {
    const nodeSelect = event.target.closest("[data-node-select]");
    if (nodeSelect) {
      setNodeSelected(nodeSelect.dataset.nodeSelect, nodeSelect.checked);
      return;
    }

    const dnsRuleSetInput = event.target.closest("[data-dns-ruleset-bind]");
    if (dnsRuleSetInput) {
      const picker = dnsRuleSetInput.closest(".dns-ruleset-picker");
      const bind = dnsRuleSetInput.dataset.dnsRulesetBind;
      const selected = Array.from(picker?.querySelectorAll("[data-dns-ruleset-bind]:checked") || []).map((input) => input.value);
      setPath(state, bind, selected.join(", "));
      refreshDnsRuleSetPickerSummary(picker, selected);
      refreshPreview();
      persistState();
      return;
    }

    const field = event.target.closest("[data-bind]");
    if (!field) return;

    const path = field.dataset.bind;
    if (path.startsWith("temp.") || path.startsWith("dialog.")) return;

    let value;
    if (field.type === "checkbox") {
      value = field.checked;
    } else if (field.dataset.valueType === "number") {
      value = Number(field.value);
    } else {
      value = field.value;
    }

    setPath(state, path, value);

    if (path === "ui.nodeFolderFilter") {
      state.ui.selectedNodeIds = [];
    }

    if (path === "ui.rulesetHubKeyword") {
      state.ui.rulesetHubPage = 1;
      refreshRulesetHubPanel();
      persistState();
      return;
    }

    if (path === "ui.dnsPresetKeyword" || path === "ui.dnsPresetSource") {
      refreshDnsPresetLibraryPanel();
      persistState();
      return;
    }

    // The target version switches which fields the panels render.
    if (path.startsWith("ui.") || path === "meta.version") {
      render();
      return;
    }

    refreshPreview();
    refreshCounts();
    persistState();
  }

  function refreshPreview(immediate = false) {
    const config = buildConfig();
    previewJson = JSON.stringify(config, null, 2);
    const warnings = validateConfig(config, previewJson);
    // Rebuilding the preview is the most expensive DOM change in the app,
    // and much more so once a screen reader / UI Automation client (IME,
    // screenshot and OCR tools) has switched the browser's accessibility
    // mode on: skip hidden panels and coalesce large DOM repaints.
    if (isPreviewHidden()) {
      if (previewRenderTimer !== null && typeof clearTimeout === "function") clearTimeout(previewRenderTimer);
      previewRenderTimer = null;
    } else if (previewJson !== renderedPreviewJson) {
      syncPreviewDom(immediate);
    }
    const warningKey = warnings.join("\n");
    if (warningKey !== renderedWarnings) {
      renderedWarnings = warningKey;
      els.warningList.innerHTML = warnings.length
        ? warnings.map((warning) => `<div class="warning-item">${escapeHtml(warning)}</div>`).join("")
        : `<div class="warning-item ok">基础校验通过，JSON 可解析。</div>`;
    }
    els.warningList.dataset.count = String(warnings.length);
    els.warningCount.textContent = String(warnings.length);
    els.profileSummary.textContent = `${state.meta.name} · ${state.nodes.length} 节点 · ${state.groups.filter((group) => group.enabled).length} 分组 · ${state.rules.filter((rule) => rule.enabled).length} 规则`;
    if (embedHost) embedHost.workshopConfigChanged(embedProfileId, previewJson);
  }

  function syncPreviewDom(immediate = false) {
    if (isPreviewHidden() || previewJson === renderedPreviewJson) return;
    if (
      !immediate &&
      typeof globalThis.requestAnimationFrame === "function" &&
      renderedPreviewJson &&
      previewJson.length > PREVIEW_DEBOUNCE_THRESHOLD
    ) {
      if (previewRenderTimer !== null && typeof clearTimeout === "function") clearTimeout(previewRenderTimer);
      previewRenderTimer = setTimeout(() => {
        previewRenderTimer = null;
        syncPreviewDom(true);
      }, PREVIEW_DEBOUNCE_MS);
      return;
    }
    if (previewRenderTimer !== null && typeof clearTimeout === "function") clearTimeout(previewRenderTimer);
    previewRenderTimer = null;
    renderedPreviewJson = previewJson;
    renderPreviewJson(els.configPreview, previewJson);
  }

  // Prefer the CSS Custom Highlight API: one text node with highlight
  // ranges instead of thousands of <span>s, which keeps the DOM (and the
  // accessibility tree mirrored to UI Automation clients) small. Cap token
  // highlighting so large node lists stay responsive.
  function renderPreviewJson(element, json) {
    const highlights = globalThis.CSS?.highlights;
    if (!highlights || typeof Highlight !== "function") {
      element.innerHTML = highlightJson(json);
      return;
    }
    element.textContent = json;
    const text = element.firstChild;
    const groups = { "json-key": [], "json-string": [], "json-number": [], "json-literal": [] };
    if (text) {
      let count = 0;
      for (const match of json.matchAll(JSON_TOKENS)) {
        if (count >= PREVIEW_HIGHLIGHT_MAX_TOKENS) break;
        count += 1;
        const [token, string, colon, literal] = match;
        const length = string ? string.length : token.length;
        const range = new Range();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + length);
        groups[string ? (colon ? "json-key" : "json-string") : literal ? "json-literal" : "json-number"].push(range);
      }
    }
    for (const [name, ranges] of Object.entries(groups)) highlights.set(name, new Highlight(...ranges));
  }

  function highlightJson(json) {
    let html = "";
    let last = 0;
    let count = 0;
    for (const match of json.matchAll(JSON_TOKENS)) {
      if (count >= PREVIEW_HIGHLIGHT_MAX_TOKENS) break;
      count += 1;
      const [token, string, colon, literal] = match;
      html += escapeHtml(json.slice(last, match.index));
      if (string) html += `<span class="${colon ? "json-key" : "json-string"}">${escapeHtml(string)}</span>${colon || ""}`;
      else html += `<span class="${literal ? "json-literal" : "json-number"}">${token}</span>`;
      last = match.index + token.length;
    }
    return html + escapeHtml(json.slice(last));
  }

  function refreshCounts() {
    els.nodeCount.textContent = String(state.nodes.length);
    els.ruleCount.textContent = String(state.rules.filter((rule) => rule.enabled).length);
    renderNavigation();
  }

  // 1.15 replaces the TUN stack choice with sing-tun's own stack and adds a
  // few new fields; older targets keep the 1.14 schema unchanged.
  function targetsSingBox115() {
    return state.meta.version === "1.15.x";
  }

  // Maps a sing-box core version ("1.15.0-alpha.13", "1.14.4") to the
  // closest target this workshop can generate; null when unknown.
  function targetForCoreVersion(version) {
    const match = /^(\d+)\.(\d+)/.exec(String(version || ""));
    if (!match || Number(match[1]) !== 1) return null;
    const minor = Number(match[2]);
    if (minor >= 15) return "1.15.x";
    if (minor >= 12) return `1.${minor}+`;
    return null;
  }

  // Embedded in the desktop client: follow the running core's version so
  // an alpha core gets the 1.15 schema (no deprecated TUN stack) and a
  // stable core gets 1.14. Returns true when the target changed.
  function syncTargetWithCore() {
    const core = embedHost?.coreInfo?.();
    const target = core?.followTarget ? targetForCoreVersion(core.version) : null;
    if (!target || target === state.meta.version) return false;
    state.meta.version = target;
    persistState();
    return true;
  }

  function buildConfig() {
    const outbounds = buildOutbounds();
    const config = {
      log: {
        level: state.settings.logLevel || "info",
        timestamp: Boolean(state.settings.timestamp),
      },
      http_clients: buildHttpClients(),
      inbounds: buildInbounds(),
      outbounds,
      route: buildRoute(new Set(outbounds.map((outbound) => outbound.tag))),
      services: buildServices(),
    };

    if (state.settings.enableDns) {
      config.dns = buildDns();
    }

    const experimental = buildExperimental();
    if (Object.keys(experimental).length) {
      config.experimental = experimental;
    }

    if (state.settings.enableNtp) {
      config.ntp = {
        enabled: true,
        server: state.settings.ntpServer || "time.apple.com",
        server_port: 123,
        interval: state.settings.ntpInterval || "30m",
      };
      const ntpDetour = String(state.settings.ntpDetour || "DIRECT").trim();
      if (ntpDetour && ntpDetour !== "DIRECT") config.ntp.detour = ntpDetour;
      if (state.settings.enableDns && state.settings.ntpDomainResolver) config.ntp.domain_resolver = state.settings.ntpDomainResolver;
    }

    removeEmpty(config);
    return config;
  }

  function buildInbounds() {
    const inbounds = [];

    if (state.settings.enableMixed) {
      inbounds.push({
        type: "mixed",
        tag: "mixed-in",
        listen: state.settings.mixedListen || "127.0.0.1",
        listen_port: numberOr(state.settings.mixedPort, 7890),
      });
      if (state.settings.mixedSystemProxy) inbounds[inbounds.length - 1].set_system_proxy = true;
    }

    if (state.settings.enableTun) {
      const tunAddress = splitList(state.settings.tunAddress);
      inbounds.push({
        type: "tun",
        tag: "tun-in",
        address: tunAddress.length ? tunAddress : ["172.19.0.1/30", "fdfe:dcba:9876::1/126"],
        mtu: numberOr(state.settings.tunMtu, 9000),
        auto_route: Boolean(state.settings.autoRoute),
        strict_route: Boolean(state.settings.strictRoute),
      });
      const tun = inbounds[inbounds.length - 1];
      if (targetsSingBox115()) {
        if (state.settings.tunMultiQueue) tun.multi_queue = true;
      } else {
        tun.stack = state.settings.tunStack || "mixed";
      }
      if (state.settings.tunUdpTimeout) {
        inbounds[inbounds.length - 1].udp_timeout = state.settings.tunUdpTimeout;
      }
      if (state.settings.endpointIndependentNat) {
        tun.udp_mapping = "endpoint_independent";
        tun.udp_filtering = "endpoint_independent";
      }
      if (state.settings.tunBypassDocker && tun.auto_route) {
        const excludeInterfaces = splitList(state.settings.tunDockerInterfaces);
        const excludeAddresses = splitList(state.settings.tunDockerAddresses)
          .map((address) => (address.includes("/") ? address : `${address}/${address.includes(":") ? 128 : 32}`));
        if (excludeInterfaces.length) tun.exclude_interface = excludeInterfaces;
        if (excludeAddresses.length) tun.route_exclude_address = excludeAddresses;
      }
    }

    return inbounds;
  }

  function buildOutbounds() {
    const resolverContext = nodeDomainResolverContext();
    const nodeOutbounds = state.nodes.map((node) => nodeToOutbound(node, resolverContext)).filter(Boolean);
    const fixedOutbounds = [
      { type: "direct", tag: "DIRECT" },
    ];

    // A group with no usable member is skipped, which can leave groups that
    // list it empty as well. Settle which groups exist first, so no member
    // points at a skipped group: sing-box would refuse to start
    // ("dependency not found"), and `sing-box check` does not catch it.
    const groups = state.groups.filter((group) => group.enabled);
    const emitted = new Set([...nodeOutbounds, ...fixedOutbounds].map((outbound) => outbound.tag));
    for (let changed = true; changed;) {
      changed = false;
      for (const group of groups) {
        if (!emitted.has(group.tag) && resolveGroupMembers(group).some((tag) => tag !== group.tag && emitted.has(tag))) {
          emitted.add(group.tag);
          changed = true;
        }
      }
    }
    const groupOutbounds = groups.map((group) => groupToOutbound(group, emitted)).filter(Boolean);

    return [...nodeOutbounds, ...fixedOutbounds, ...groupOutbounds];
  }

  function buildHttpClients() {
    const clients = new Map();
    for (const ruleSet of activeRuleSets().filter((item) => item.type === "remote")) {
      const detour = ruleSetDownloadOutbound(ruleSet);
      const tag = ruleSetHttpClientTag(ruleSet);
      if (clients.has(tag)) continue;
      const client = { tag, version: 2 };
      if (detour !== "DIRECT") client.detour = detour;
      clients.set(tag, client);
    }
    return [...clients.values()];
  }

  function buildRoute(availableOutbounds) {
    const rules = [];
    const inbounds = enabledInboundTags();

    if (state.settings.sniff && inbounds.length) {
      rules.push({
        inbound: inbounds,
        action: "sniff",
      });
    } else if (inbounds.length && (state.settings.stunMode || (state.settings.blockWebRtc ? "reject" : "allow")) !== "allow") {
      rules.push({ inbound: inbounds, action: "sniff", sniffer: ["stun", "dtls"] });
    }

    if (state.settings.dnsHijack && state.settings.enableDns) rules.push(buildDnsHijackRouteRule());

    rules.push(...buildStunRouteRules());

    const ntpRule = buildNtpRouteRule();
    if (ntpRule) rules.push(ntpRule);

    if (state.settings.blockKnownDnsBypass) {
      const bypassRuleSets = activeDnsRuleSetTags(state.settings.dnsBypassRuleSets, activeRuleSetTags());
      if (bypassRuleSets.length) {
        rules.push({
          rule_set: bypassRuleSets,
          action: "reject",
        });
      }
    }

    if (state.settings.blockDnsPorts) {
      const ports = parsePortList(state.settings.dnsBypassPorts, [853, 5353]);
      if (ports.length) {
        rules.push({
          port: ports,
          action: "reject",
        });
      }
    }

    if (state.settings.blockQuic) {
      rules.push({
        protocol: "quic",
        action: "reject",
      });
    }

    if (state.settings.firewallScope === "global") rules.push(...buildHighRiskFirewallRules());

    if (state.settings.privateDirect) {
      rules.push({
        ip_is_private: true,
        action: "route",
        outbound: "DIRECT",
      });
    }

    // Placed after the reject/private rules so they still apply in every
    // mode, and before user rules so Direct/Global override them.
    if (state.settings.clashModeRules) {
      rules.push(
        { clash_mode: CLASH_MODE_DIRECT, action: "route", outbound: "DIRECT" },
        { clash_mode: CLASH_MODE_GLOBAL, action: "route", outbound: routeOutboundOrFallback(secureProxyOutbound("")) },
      );
    }

    if (state.settings.fakeIpRoute && state.settings.fakeIp) {
      rules.push({
        ip_cidr: [state.settings.fakeIpV4 || "198.18.0.0/15"],
        action: "route",
        outbound: routeOutboundOrFallback(state.settings.finalOutbound || "PROXY"),
      });
    }

    for (const rule of state.rules.filter((item) => item.enabled)) {
      const built = routeRuleToConfig(rule);
      if (built) rules.push(built);
    }

    if (state.settings.firewallScope !== "global") rules.push(...buildHighRiskFirewallRules());

    if (state.settings.enableRouteOptions) {
      rules.push({
        action: "route-options",
        udp_disable_domain_unmapping: true,
        udp_connect: true,
      });
    }

    if (state.settings.enableResolveAction) {
      rules.push({
        action: "resolve",
      });
    }

    const route = {
      rules,
      rule_set: activeRuleSets().map(ruleSetToConfig).filter(Boolean),
      final: routeOutboundOrFallback(state.settings.finalOutbound || "PROXY"),
      auto_detect_interface: Boolean(state.settings.autoDetectInterface),
    };

    if (state.settings.failClosed) {
      for (const rule of rules) {
        if (rule.action === "route" && !availableOutbounds.has(rule.outbound)) {
          rule.action = "reject";
          delete rule.outbound;
        }
      }
      if (!availableOutbounds.has(route.final)) {
        delete route.final;
        rules.push({ action: "reject" });
      }
    }

    if (state.settings.enableDns && state.settings.defaultDomainResolver) {
      route.default_domain_resolver = dnsAvailableTagOrFallback(state.settings.defaultDomainResolver, "local-dns", state.settings);
    }

    if (route.rule_set.some((ruleSet) => ruleSet.type === "remote")) {
      route.default_http_client = defaultRuleSetHttpClientTag();
    }

    return route;
  }

  function buildDnsHijackRouteRule() {
    const mode = state.settings.dnsHijackMode || "both";
    if (mode === "protocol") return { protocol: "dns", action: "hijack-dns" };
    if (mode === "port") return { port: 53, action: "hijack-dns" };
    return {
      type: "logical",
      mode: "or",
      rules: [{ port: 53 }, { protocol: "dns" }],
      action: "hijack-dns",
    };
  }

  function buildNtpRouteRule() {
    if (state.settings.ntpRouteMode === "follow") return null;
    const outbound = state.settings.ntpRouteMode === "outbound"
      ? routeOutboundOrFallback(state.settings.ntpRouteOutbound || "DIRECT")
      : "DIRECT";
    return {
      type: "logical",
      mode: "or",
      rules: [{ protocol: "ntp" }, { network: "udp", port: 123 }],
      action: "route",
      outbound,
    };
  }

  function buildHighRiskFirewallRules() {
    if (!state.settings.enableHighRiskFirewall) return [];
    const tcp = [];
    const udp = [];
    if (state.settings.firewallBlockBt) {
      tcp.push("6881-6889");
      udp.push("6881-6889");
    }
    if (state.settings.firewallBlockBackdoor) {
      tcp.push("1243", "3127", "4444", "12345", "27374", "31337");
      udp.push("4444", "12345", "31337");
    }
    if (state.settings.firewallBlockVpn) {
      tcp.push("1194", "1723");
      udp.push("500", "1194", "1701", "4500", "51820");
    }
    tcp.push(...splitPortTokens(state.settings.firewallCustomTcpPorts));
    udp.push(...splitPortTokens(state.settings.firewallCustomUdpPorts));
    return [
      ...portFirewallRules("tcp", parsePortExpression(tcp.join(","))),
      ...portFirewallRules("udp", parsePortExpression(udp.join(","))),
    ];
  }

  function portFirewallRules(network, parsed) {
    const rules = [];
    if (parsed.ports.length) rules.push({ network, port: parsed.ports, action: "reject" });
    if (parsed.ranges.length) rules.push({ network, port_range: parsed.ranges, action: "reject" });
    return rules;
  }

  function buildStunRouteRules() {
    const mode = state.settings.stunMode || (state.settings.blockWebRtc ? "reject" : "allow");
    if (mode === "allow") return [];

    const action = mode === "proxy"
      ? { action: "route", outbound: secureProxyOutbound(state.settings.stunDetour) }
      : { action: "reject" };
    const ports = parsePortList(state.settings.stunPorts ?? "3478, 5349, 5350, 19302, 10000");
    const logicalRules = [
      ...(ports.length ? [{ network: "udp", port: ports }] : []),
      { domain_regex: "(^|\\.)(stun|turn)[.-].+" },
    ];

    return [
      {
        protocol: ["stun", "dtls"],
        ...action,
      },
      {
        type: "logical",
        mode: "or",
        rules: logicalRules,
        ...action,
      },
    ];
  }

  function buildDns() {
    const enabledRuleSetTags = activeRuleSetTags();
    const hosts = parseDnsHosts(state.settings.dnsHosts);
    const dnsServers = [];
    const hasHostsFix = Boolean(state.settings.enableDnsHosts && Object.keys(hosts).length);
    if (hasHostsFix) {
      dnsServers.push({
        tag: "hosts_fix",
        type: "hosts",
        predefined: hosts,
      });
    }

    dnsServers.push(dnsServerFromAddress("local-dns", state.settings.localDns || "local", "DIRECT", hasHostsFix ? "hosts_fix" : "local-dns"));

    if (state.settings.fakeIp) {
      dnsServers.push({
        tag: "fakeip",
        type: "fakeip",
        inet4_range: state.settings.fakeIpV4 || "198.18.0.0/15",
        inet6_range: state.settings.fakeIpV6 || "fc00::/18",
      });
    }

    dnsServers.push(
      dnsServerFromAddress(
        "ggdns",
        state.settings.remoteDns || "https://dns.google/dns-query",
        dnsDetourOrDirect(state.settings.dnsRemoteDetour || "PROXY"),
        dnsDomainResolverOrFallback(state.settings.dnsRemoteDomainResolver, hasHostsFix),
      ),
    );

    if (state.settings.dnsBackupEnabled) {
      dnsServers.push(
        dnsServerFromAddress(
          "backup-dns",
          state.settings.backupDns || "https://cloudflare-dns.com/dns-query",
          dnsDetourOrDirect(state.settings.dnsBackupDetour || "PROXY"),
          dnsDomainResolverOrFallback(state.settings.dnsBackupDomainResolver, hasHostsFix),
        ),
      );
    }

    const dns = {
      servers: dnsServers,
      rules: [],
      final: dnsExistingServerTag(state.settings.dnsFinal, dnsServers, "ggdns"),
      strategy: state.settings.dnsStrategy || "prefer_ipv4",
    };

    if (state.settings.dnsTimeout) {
      dns.timeout = state.settings.dnsTimeout;
    }

    if (numberOr(state.settings.dnsCacheCapacity, 0) > 0) {
      dns.cache_capacity = numberOr(state.settings.dnsCacheCapacity, 16384);
    }

    if (state.settings.dnsOptimistic) {
      dns.optimistic = {
        enabled: true,
        timeout: state.settings.dnsOptimisticTimeout || "5m",
      };
    }

    if (state.settings.dnsRemoveClientSubnet) {
      dns.rules.push({ action: "route-options", remove_client_subnet: true });
    }

    if (state.settings.dnsIpv6Mode === "reject") {
      dns.rules.push({
        ip_version: 6,
        action: "reject",
      });
    } else if (state.settings.dnsIpv6Mode === "predefined") {
      dns.rules.push({
        ip_version: 6,
        action: "predefined",
        rcode: "NOERROR",
      });
    }

    const rejectQueryTypes = splitList(state.settings.dnsRejectQueryTypes);
    if (rejectQueryTypes.length) {
      dns.rules.push({
        query_type: rejectQueryTypes,
        action: "reject",
      });
    }

    if (state.settings.dnsRejectNonAddressQueries) {
      dns.rules.push({
        query_type: ["A", "AAAA"],
        invert: true,
        action: "reject",
      });
    }

    if (state.settings.clashModeRules) {
      dns.rules.push(
        { clash_mode: CLASH_MODE_DIRECT, action: "route", server: "local-dns" },
        { clash_mode: CLASH_MODE_GLOBAL, action: "route", server: "ggdns" },
      );
    }

    if (state.settings.dnsUseArchitectureRules !== false) {
      const localRuleSets = activeDnsRuleSetTags(state.settings.dnsLocalRuleSets, enabledRuleSetTags);
      const fakeIpRuleSets = activeDnsRuleSetTags(state.settings.dnsFakeIpRuleSets, enabledRuleSetTags);
      const rejectRuleSets = activeDnsRuleSetTags(state.settings.dnsRejectRuleSets, enabledRuleSetTags);
      const evaluateRuleSets = activeDnsRuleSetTags(state.settings.dnsEvaluateRuleSets, enabledRuleSetTags);

      if (rejectRuleSets.length) {
        dns.rules.push({
          rule_set: rejectRuleSets,
          action: "reject",
        });
      }

      if (localRuleSets.length) {
        dns.rules.push({
          rule_set: localRuleSets,
          action: "route",
          server: "local-dns",
        });
      }

      if (evaluateRuleSets.length) {
        dns.rules.push({
          rule_set: evaluateRuleSets,
          action: "evaluate",
          server: "ggdns",
        });
        if (state.settings.dnsResponseRejectPrivate) {
          dns.rules.push({
            rule_set: evaluateRuleSets,
            match_response: true,
            ip_is_private: true,
            action: "reject",
          });
        }
      }

      if (fakeIpRuleSets.length && state.settings.fakeIp) {
        const fakeIpRule = {
          rule_set: fakeIpRuleSets,
          action: "route",
          server: "fakeip",
        };
        if (state.settings.dnsFakeIpAddressOnly !== false) {
          fakeIpRule.query_type = ["A", "AAAA"];
        }
        if (numberOr(state.settings.fakeIpRewriteTtl, 0) > 0) {
          fakeIpRule.rewrite_ttl = numberOr(state.settings.fakeIpRewriteTtl, 300);
        }
        dns.rules.push(fakeIpRule);
      }
    }

    if (!enabledRuleSetTags.size && state.settings.dnsOfflineFakeIpFallback && state.settings.fakeIp) {
      dns.rules.push({
        query_type: ["A", "AAAA"],
        action: "route",
        server: "fakeip",
      });
      if (numberOr(state.settings.fakeIpRewriteTtl, 0) > 0) {
        dns.rules[dns.rules.length - 1].rewrite_ttl = numberOr(state.settings.fakeIpRewriteTtl, 300);
      }
    }

    return dns;
  }

  function activeDnsRuleSetTags(value, enabledRuleSetTags) {
    return splitList(value).filter((tag) => enabledRuleSetTags.has(tag));
  }

  function normalizeDnsServerTag(tag) {
    const value = String(tag || "").trim();
    const aliases = {
      local: "local-dns",
      remote: "ggdns",
      bootstrap: "local-dns",
    };
    return aliases[value] || value;
  }

  function dnsExistingServerTag(tag, servers, fallback) {
    const normalized = normalizeDnsServerTag(tag);
    const serverTags = new Set(servers.map((server) => server.tag).filter(Boolean));
    return serverTags.has(normalized) ? normalized : fallback;
  }

  function dnsDomainResolverOrFallback(tag, hasHostsFix) {
    const normalized = normalizeDnsServerTag(tag || (hasHostsFix ? "hosts_fix" : "local-dns"));
    if (normalized === "hosts_fix" && !hasHostsFix) return "local-dns";
    if (!normalized || normalized === "fakeip") return "local-dns";
    return normalized;
  }

  function dnsDetourOrDirect(tag) {
    const value = String(tag || "").trim();
    return value && value !== "DIRECT" ? value : "DIRECT";
  }

  function dnsAvailableTagOrFallback(tag, fallback, settings = state.settings) {
    const normalized = normalizeDnsServerTag(tag);
    return dnsAvailableTagsFromSettings(settings).has(normalized) ? normalized : fallback;
  }

  function dnsAvailableTagsFromSettings(settings = state.settings) {
    const tags = new Set(["local-dns", "ggdns"]);
    if (settings.dnsBackupEnabled) tags.add("backup-dns");
    if (settings.fakeIp) tags.add("fakeip");
    if (settings.enableDnsHosts && Object.keys(parseDnsHosts(settings.dnsHosts)).length) tags.add("hosts_fix");
    return tags;
  }

  function dnsServerFromAddress(tag, address, detour, domainResolver = "local-dns") {
    const raw = String(address || "").trim();
    const fallback = "223.5.5.5";
    const server = raw || fallback;
    const lower = server.toLowerCase();

    if (lower === "local") {
      return attachDnsDetour({ tag, type: "local" }, detour);
    }

    if (lower === "hosts") {
      return attachDnsDetour({ tag, type: "hosts" }, detour);
    }

    if (lower === "fakeip") {
      return {
        tag,
        type: "fakeip",
        inet4_range: state.settings.fakeIpV4 || "198.18.0.0/15",
        inet6_range: state.settings.fakeIpV6 || "fc00::/18",
      };
    }

    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(server)) {
      try {
        const url = new URL(server);
        const scheme = url.protocol.slice(0, -1).toLowerCase();
        if (["udp", "tcp", "tls", "https", "quic", "h3"].includes(scheme)) {
          return attachDnsDetour(dnsNetworkServerFromUrl(tag, scheme, url, domainResolver), detour);
        }
        if (scheme === "rcode") {
          return { tag, type: "rcode", rcode: decodeURIComponent(url.hostname || "success") };
        }
        if (scheme === "dhcp") {
          const dhcp = { tag, type: "dhcp" };
          if (url.hostname && url.hostname !== "auto") dhcp.interface = stripIpv6Brackets(url.hostname);
          return dhcp;
        }
      } catch (error) {
        return attachDnsDetour(dnsUdpServerFromPlainAddress(tag, server), detour);
      }
    }

    return attachDnsDetour(dnsUdpServerFromPlainAddress(tag, server), detour);
  }

  function dnsNetworkServerFromUrl(tag, scheme, url, domainResolver = "local-dns") {
    const server = {
      tag,
      type: scheme,
      server: stripIpv6Brackets(url.hostname),
    };
    if (url.port) server.server_port = Number(url.port);
    if (scheme === "https" || scheme === "h3") {
      server.path = url.pathname && url.pathname !== "/" ? url.pathname : "/dns-query";
    }
    if (serverNeedsDomainResolver(server.server)) {
      server.domain_resolver = domainResolver || "local-dns";
    }
    return server;
  }

  function dnsUdpServerFromPlainAddress(tag, address) {
    const parsed = parseDnsPlainAddress(address);
    const server = {
      tag,
      type: "udp",
      server: parsed.host,
    };
    if (parsed.port) server.server_port = parsed.port;
    return server;
  }

  function parseDnsPlainAddress(address) {
    const text = String(address || "").trim();
    if (text.startsWith("[")) {
      const end = text.indexOf("]");
      const host = end === -1 ? text.slice(1) : text.slice(1, end);
      const portText = end === -1 ? "" : text.slice(end + 1).replace(/^:/, "");
      return { host, port: Number(portText) || null };
    }

    const colonCount = (text.match(/:/g) || []).length;
    if (colonCount === 1) {
      const [host, portText] = text.split(":");
      return { host, port: Number(portText) || null };
    }

    return { host: text, port: null };
  }

  function parseDnsHosts(value) {
    const hosts = {};
    for (const line of String(value || "").split(/[\n;]+/)) {
      const text = line.trim();
      if (!text) continue;
      const separator = text.includes("=") ? "=" : ":";
      const index = text.indexOf(separator);
      if (index === -1) continue;
      const host = text.slice(0, index).trim();
      const addresses = splitList(text.slice(index + 1));
      if (host && addresses.length) hosts[host] = addresses;
    }
    return hosts;
  }

  function parseListenAddress(value, fallbackPort) {
    const parsed = parseHostPort(String(value || `127.0.0.1:${fallbackPort}`));
    return {
      host: parsed.host || "127.0.0.1",
      port: parsed.port || fallbackPort,
    };
  }

  function attachDnsDetour(server, detour) {
    if (detour && detour !== "DIRECT" && ["udp", "tcp", "tls", "https", "quic", "h3"].includes(server.type)) {
      server.detour = detour;
    }
    return server;
  }

  function stripIpv6Brackets(value) {
    return String(value || "").replace(/^\[/, "").replace(/\]$/, "");
  }

  // Node tags an outbound may end up dialing: group members recursively plus chain upstreams.
  function buildOutboundLookup() {
    return {
      nodes: new Map(state.nodes.map((node) => [node.tag, node])),
      groups: new Map(state.groups.filter((item) => item.enabled).map((item) => [item.tag, item])),
    };
  }

  function nodesReachableFrom(tag, seen = new Set(), lookup = null) {
    if (!tag || seen.has(tag)) return seen;
    seen.add(tag);
    const map = lookup || buildOutboundLookup();
    const node = map.nodes.get(tag);
    if (node) return node.detour ? nodesReachableFrom(node.detour, seen, map) : seen;
    const group = map.groups.get(tag);
    if (group) resolveGroupMembers(group).forEach((member) => nodesReachableFrom(member, seen, map));
    return seen;
  }

  function serverNeedsDomainResolver(server) {
    const value = String(server || "");
    if (!value || value === "localhost") return false;
    if (value.includes(":")) return false;
    return !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value);
  }

  function buildExperimental() {
    const experimental = {};

    if (state.settings.enableCacheFile) {
      experimental.cache_file = {
        enabled: true,
        store_fakeip: Boolean(state.settings.storeFakeIp && state.settings.fakeIp),
        store_dns: Boolean(state.settings.storeDns && state.settings.enableDns),
      };
      if (targetsSingBox115()) {
        const bufferSize = String(state.settings.cacheBufferSize || "").trim();
        const flushInterval = String(state.settings.cacheFlushInterval || "").trim();
        if (bufferSize) experimental.cache_file.buffer_size = bufferSize;
        if (flushInterval) experimental.cache_file.flush_interval = flushInterval;
      }
    }

    if (state.settings.enableClashApi && state.settings.apiMode === "legacy") {
      experimental.clash_api = {
        external_controller: state.settings.clashController || "127.0.0.1:9090",
      };
      if (state.settings.clashUi) experimental.clash_api.external_ui = state.settings.clashUi;
      if (state.settings.clashSecret) experimental.clash_api.secret = state.settings.clashSecret;
    }

    return experimental;
  }

  function buildServices() {
    if (!state.settings.enableClashApi || state.settings.apiMode === "legacy") return [];
    const parsed = parseListenAddress(state.settings.clashController || "127.0.0.1:9090", 9090);
    const service = {
      type: "api",
      tag: "api",
      listen: parsed.host,
      listen_port: parsed.port,
      access_control_allow_private_network: Boolean(state.settings.apiAllowPrivateNetwork),
      dashboard: Boolean(state.settings.apiDashboard),
    };

    if (state.settings.apiCorsOrigin) {
      service.access_control_allow_origin = state.settings.apiCorsOrigin;
    }

    return [service];
  }

  function nodeToOutbound(node, resolverContext = null) {
    const base = {
      type: node.type,
      tag: node.tag,
      server: node.server,
      server_port: numberOr(node.serverPort, 443),
    };

    if (node.type === "shadowsocks") {
      Object.assign(base, {
        method: node.method || "2022-blake3-aes-128-gcm",
        password: node.password || "",
      });
    } else if (node.type === "vmess") {
      Object.assign(base, {
        uuid: node.uuid || "",
        security: node.security || "auto",
        alter_id: numberOr(node.alterId, 0),
      });
    } else if (node.type === "vless") {
      Object.assign(base, {
        uuid: node.uuid || "",
        packet_encoding: node.packetEncoding || "xudp",
      });
      if (node.flow) base.flow = node.flow;
    } else if (node.type === "trojan" || node.type === "hysteria2" || node.type === "anytls") {
      Object.assign(base, {
        password: node.password || "",
      });
    } else if (node.type === "tuic") {
      Object.assign(base, {
        uuid: node.uuid || "",
        password: node.password || "",
        congestion_control: node.congestionControl || "bbr",
      });
    } else if (node.type === "socks" || node.type === "http") {
      if (node.username) base.username = node.username;
      if (node.password) base.password = node.password;
    } else if (node.type === "shadowtls") {
      const version = normalizeShadowTlsVersion(node.shadowtlsVersion);
      base.version = version;
      if (version > 1) base.password = node.password || "";
    }

    if (node.detour && node.detour !== "DIRECT" && node.detour !== node.tag) {
      base.detour = node.detour;
    } else {
      const domainResolver = buildNodeDomainResolver(node, resolverContext);
      if (domainResolver) base.domain_resolver = domainResolver;
    }

    const tls = buildTls(node);
    if (tls) base.tls = tls;

    const transport = buildTransport(node);
    if (transport && ["vmess", "vless", "trojan"].includes(node.type)) {
      base.transport = transport;
    }

    if (node.multiplexEnabled && ["vmess", "vless", "trojan", "shadowsocks"].includes(node.type)) {
      base.multiplex = {
        enabled: true,
        protocol: node.multiplexProtocol || "smux",
        max_connections: numberOr(node.multiplexMaxConnections, 4),
      };
    }

    removeEmpty(base);
    return base;
  }

  // 1.12+ replaced outbound domain_strategy with domain_resolver.strategy; it is
  // a dial lookup option, not the DNS rule action strategy deprecated in 1.14.
  // sing-box ignores dial fields once detour is set, so callers skip chained nodes.
  function buildNodeDomainResolver(node, resolverContext = null) {
    const strategy = normalizeNodeDomainStrategy(node.domainStrategy);
    if (!state.settings.enableDns || (!strategy && !node.domainResolver)) return null;
    const server = nodeDomainResolverServer(node, resolverContext);
    return strategy ? { server, strategy } : server;
  }

  function nodeDomainResolverContext() {
    const globalResolver = dnsAvailableTagOrFallback(state.settings.defaultDomainResolver, "local-dns", state.settings);
    return {
      // A Fake-IP answer would make the node dial a fake address.
      fallback: globalResolver === "fakeip" ? "local-dns" : globalResolver,
      tags: new Set(nodeDomainResolverTags()),
    };
  }

  function nodeDomainResolverServer(node, resolverContext = null) {
    const context = resolverContext || nodeDomainResolverContext();
    return node.domainResolver && context.tags.has(node.domainResolver) ? node.domainResolver : context.fallback;
  }

  function nodeDomainResolverTags() {
    return [...dnsAvailableTagsFromSettings()].filter((tag) => tag !== "fakeip");
  }

  function normalizeNodeDomainStrategy(value) {
    const strategy = String(value || "").trim().toLowerCase();
    return validNodeDomainStrategies.has(strategy) ? strategy : "";
  }

  function buildTls(node) {
    // trojan/hysteria2/tuic/anytls 没有 TLS 就无法在 sing-box 中初始化，按强制开启处理。
    if (!node.tlsEnabled && !node.realityEnabled && !protocolRequiresTls(node.type)) return null;

    const tls = {
      enabled: true,
      server_name: node.serverName || node.server,
      insecure: Boolean(node.tlsInsecure),
    };

    // sing-box refuses to start a reality client without uTLS ("uTLS is required by reality client").
    const utlsFingerprint = normalizeUtlsFingerprint(node.utlsFingerprint) || (node.realityEnabled ? "chrome" : "");
    if (utlsFingerprint) {
      tls.utls = {
        enabled: true,
        fingerprint: utlsFingerprint,
      };
    }

    if (node.alpn) {
      tls.alpn = splitList(node.alpn);
    }

    if (node.realityEnabled) {
      tls.reality = {
        enabled: true,
        public_key: node.realityPublicKey || "",
        short_id: node.realityShortId || "",
      };
    }

    return tls;
  }

  function buildTransport(node) {
    if (!node.transportType || node.transportType === "tcp") return null;

    const transport = {
      type: node.transportType,
    };

    if (node.transportType === "ws") {
      if (node.path) transport.path = node.path;
      if (node.host) transport.headers = { Host: node.host };
    }

    if (node.transportType === "grpc") {
      if (node.serviceName) transport.service_name = node.serviceName;
    }

    if (node.transportType === "http") {
      if (node.path) transport.path = node.path;
      if (node.host) transport.host = splitList(node.host);
    }

    return transport;
  }

  function groupToOutbound(group, emitted) {
    const outbounds = unique(resolveGroupMembers(group).filter((tag) => tag && tag !== group.tag && emitted.has(tag)));
    if (!outbounds.length) return null;

    const outbound = {
      type: group.type,
      tag: group.tag,
      outbounds,
      interrupt_exist_connections: Boolean(group.interruptExistConnections),
    };

    if (group.default && outbounds.includes(group.default)) {
      outbound.default = group.default;
    }

    if (group.type === "urltest") {
      outbound.url = group.url || "https://www.gstatic.com/generate_204";
      outbound.interval = group.interval || "10m";
      outbound.tolerance = numberOr(group.tolerance, 50);
    }

    return outbound;
  }

  function ruleSetToConfig(ruleSet) {
    const outputType = ruleSet.type || "remote";
    const base = {
      type: outputType,
      tag: ruleSet.tag,
      format: ruleSet.format || "binary",
    };

    if (outputType === "remote") {
      base.url = normalizeRuleSetUrl(ruleSet.url);
      base.http_client = ruleSetHttpClientTag(ruleSet);
      if (ruleSet.updateInterval) base.update_interval = ruleSet.updateInterval;
    } else if (outputType === "local") {
      base.path = ruleSet.path;
    } else if (outputType === "inline") {
      base.rules = parseInlineRules(ruleSet.inlineRules);
      delete base.format;
    }

    removeEmpty(base);
    return base.tag ? base : null;
  }

  function activeRuleSets() {
    return state.ruleSets.filter((ruleSet) => ruleSet.enabled);
  }

  function activeRuleSetTags() {
    return new Set(activeRuleSets().map((ruleSet) => ruleSet.tag));
  }

  function ruleSetDownloadOutbound(ruleSet) {
    const value = String(ruleSet.downloadDetour || "DIRECT").trim();
    return value && value !== "DIRECT" ? value : "DIRECT";
  }

  function ruleSetHttpClientTag(ruleSet) {
    const detour = ruleSetDownloadOutbound(ruleSet);
    return detour === "DIRECT" ? "rule-set-direct" : `rule-set-${sanitizeTag(detour)}`;
  }

  function defaultRuleSetHttpClientTag() {
    const firstRemote = activeRuleSets().find((ruleSet) => ruleSet.type === "remote");
    return firstRemote ? ruleSetHttpClientTag(firstRemote) : "";
  }

  function normalizeRuleSetUrl(url) {
    const value = String(url || "").trim();
    const replacements = [
      [
        "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/",
        "https://cdn.jsdelivr.net/gh/SagerNet/sing-geosite@rule-set/",
      ],
      [
        "https://raw.githubusercontent.com/SagerNet/sing-geoip/rule-set/",
        "https://cdn.jsdelivr.net/gh/SagerNet/sing-geoip@rule-set/",
      ],
    ];
    for (const [from, to] of replacements) {
      if (value.startsWith(from)) return `${to}${value.slice(from.length)}`;
    }
    return value;
  }

  function routeRuleToConfig(rule) {
    let condition = {};

    if (rule.conditionType === "raw") {
      try {
        condition = JSON.parse(rule.conditionValue || "{}");
      } catch (error) {
        return null;
      }
    } else if (rule.conditionType === "always") {
      condition = {};
    } else if (rule.conditionType === "ip_is_private") {
      condition.ip_is_private = parseBooleanish(rule.conditionValue, true);
    } else if (rule.conditionType === "ip_version") {
      const version = Number(splitList(rule.conditionValue)[0]);
      if (![4, 6].includes(version)) return null;
      condition.ip_version = version;
    } else {
      let values = splitList(rule.conditionValue);
      if (rule.conditionType === "rule_set") {
        const tags = activeRuleSetTags();
        values = values.filter((tag) => tags.has(tag));
      }
      if (!values.length) return null;
      if (["port", "source_port"].includes(rule.conditionType)) {
        const ports = values.map(Number).filter((value) => Number.isInteger(value) && value > 0);
        if (!ports.length) return null;
        condition[rule.conditionType] = ports.length === 1 ? ports[0] : ports;
      } else {
        condition[rule.conditionType] = values.length === 1 && ["clash_mode", "network", "protocol", "default_interface_address"].includes(rule.conditionType) ? values[0] : values;
      }
    }

    if (rule.action === "reject") {
      condition.action = "reject";
    } else if (rule.action === "hijack-dns") {
      condition.action = "hijack-dns";
    } else if (rule.action === "route-options") {
      condition.action = "route-options";
      Object.assign(condition, parseActionOptions(rule.actionOptions, {
        udp_disable_domain_unmapping: true,
        udp_connect: true,
      }));
    } else if (rule.action === "resolve") {
      condition.action = "resolve";
      Object.assign(condition, parseActionOptions(rule.actionOptions));
    } else {
      condition.action = "route";
      condition.outbound = routeOutboundOrFallback(rule.outbound || state.settings.finalOutbound || "PROXY");
    }

    return condition;
  }

  function parseActionOptions(value, fallback = {}) {
    if (!value || !String(value).trim()) return { ...fallback };
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : { ...fallback };
    } catch (error) {
      return { ...fallback };
    }
  }

  function parseBooleanish(value, fallback = false) {
    const text = String(value || "").trim().toLowerCase();
    if (!text) return fallback;
    if (["true", "1", "yes", "on"].includes(text)) return true;
    if (["false", "0", "no", "off"].includes(text)) return false;
    return fallback;
  }

  function validateConfig(config, serializedJson = null) {
    const warnings = [];
    const embeddedCore = embedHost?.coreInfo?.();
    const coreTarget = targetForCoreVersion(embeddedCore?.version);
    if (coreTarget && coreTarget !== state.meta.version) {
      warnings.push(`客户端内核为 sing-box ${embeddedCore.version}，目标版本却是 ${state.meta.version}，建议改为 ${coreTarget}（或在客户端设置中开启「工坊目标版本跟随内核」）。`);
    }
    const targetTags = new Set();
    const duplicates = [];
    for (const outbound of config.outbounds || []) {
      const tag = outbound.tag;
      if (!tag) continue;
      if (targetTags.has(tag)) duplicates.push(tag);
      else targetTags.add(tag);
    }
    const ruleSetTags = new Set((config.route.rule_set || []).map((item) => item.tag));
    const resolverContext = nodeDomainResolverContext();
    const outboundLookup = buildOutboundLookup();
    const directMemo = new Map();

    if (!state.nodes.length) {
      warnings.push(state.settings.failClosed ? "尚未导入节点：受保护出口无法建立，禁止回退 DIRECT，请先导入代理节点。" : "尚未导入节点，PROXY/AUTO 分组只能回落到 DIRECT。");
    }

    if (!config.inbounds?.length) {
      warnings.push("没有启用任何入站，客户端将无法接收本机流量。");
    }

    if (state.settings.enableTun && state.settings.tunBypassDocker && !state.settings.autoRoute) {
      warnings.push("「TUN 不接管 Docker」依赖 auto_route，当前未输出 exclude_interface / route_exclude_address。");
    }

    if (state.settings.failClosed) {
      const tun = config.inbounds?.find((inbound) => inbound.type === "tun");
      if (!tun?.auto_route) warnings.push("仅系统代理无法接管所有游戏与浏览器 UDP，请确认已启用 TUN 自动路由。");
      if (tun && !tun.address?.some((address) => address.includes(":"))) warnings.push("TUN 缺少 IPv6 地址：请配置双栈接管或在系统层阻断 IPv6，DNS 偏好不能代替 IPv6 保护。");
      if (!config.route.auto_detect_interface) warnings.push("自动出口网卡检测已关闭，请确认 TUN 出站没有路由回环。");
    }

    if (duplicates.length) {
      warnings.push(`存在重复 outbound tag: ${unique(duplicates).join(", ")}`);
    }

    for (const ruleSet of state.ruleSets.filter((item) => item.enabled)) {
      if (ruleSet.type === "remote" && !String(ruleSet.url || "").trim()) {
        warnings.push(`remote 规则集 ${ruleSet.tag} 缺少 URL。`);
      }
      if (ruleSet.type === "local" && !String(ruleSet.path || "").trim()) {
        warnings.push(`local 规则集 ${ruleSet.tag} 缺少本地 path。`);
      }
      if (ruleSet.type === "inline" && !parseInlineRules(ruleSet.inlineRules).length) {
        warnings.push(`inline 规则集 ${ruleSet.tag} 没有有效的内联规则。`);
      }
    }

    // Judged against the generated outbounds: a group whose members are all
    // missing or skipped is itself skipped, and dropped from other groups.
    for (const group of state.groups.filter((item) => item.enabled)) {
      if (!targetTags.has(group.tag)) {
        warnings.push(`分流组 ${group.tag} 没有可用成员，生成时会被跳过。`);
        continue;
      }
      for (const member of resolveGroupMembers(group)) {
        if (member !== group.tag && !targetTags.has(member)) {
          warnings.push(`分流组 ${group.tag} 引用了不存在的成员 ${member}（或该分组没有可用成员），生成时已去掉。`);
        }
      }
    }

    for (const rule of state.rules.filter((item) => item.enabled)) {
      if (rule.action === "route" && !targetTags.has(rule.outbound)) {
        warnings.push(`规则 ${rule.name || rule.id} 指向不存在的出站 ${rule.outbound}。`);
      }
      if (rule.conditionType === "rule_set") {
        for (const tag of splitList(rule.conditionValue)) {
          if (!ruleSetTags.has(tag)) {
            warnings.push(`规则 ${rule.name || rule.id} 使用了未启用的规则集 ${tag}。`);
          }
        }
      }
      if (rule.conditionType === "raw") {
        try {
          JSON.parse(rule.conditionValue || "{}");
        } catch (error) {
          warnings.push(`规则 ${rule.name || rule.id} 的原始 JSON 无法解析。`);
        }
      }
    }

    for (const node of state.nodes) {
      if (node.utlsFingerprint && !isValidUtlsFingerprint(node.utlsFingerprint)) {
        warnings.push(`节点 ${node.tag} 的 uTLS 指纹 ${node.utlsFingerprint} 不是 sing-box 支持的枚举，生成时会忽略。`);
      }
      if (node.domainStrategy || node.domainResolver) {
        if (!state.settings.enableDns) {
          warnings.push(`节点 ${node.tag} 设置了 IP 策略/域名解析器，但 DNS 未启用，生成时会忽略。`);
        } else if (node.detour && node.detour !== "DIRECT" && node.detour !== node.tag) {
          warnings.push(`节点 ${node.tag} 使用了链式上游 ${node.detour}，sing-box 会忽略它的 IP 策略/域名解析器。`);
        } else if (node.domainResolver && !resolverContext.tags.has(node.domainResolver)) {
          warnings.push(`节点 ${node.tag} 的域名解析器 ${node.domainResolver} 当前不可用，已回落到 ${nodeDomainResolverServer(node, resolverContext)}。`);
        }
      }
      if (node.realityEnabled && !String(node.realityPublicKey || "").trim()) {
        warnings.push(`节点 ${node.tag} 启用了 Reality 但缺少 public_key，无法完成握手。`);
      }
      const realityShortId = String(node.realityShortId || "").trim();
      if (node.realityEnabled && realityShortId && !/^([0-9a-fA-F]{2}){1,8}$/.test(realityShortId)) {
        warnings.push(`节点 ${node.tag} 的 Reality short_id "${realityShortId}" 不是偶数位（最多 16 位）十六进制，sing-box 启动会报 decode short_id 错误；请对照服务端填写（例如 6 通常应为 06）。`);
      }
      if (node.realityEnabled && !String(node.serverName || "").trim()) {
        warnings.push(`节点 ${node.tag} 启用了 Reality 但未填写 SNI，将使用服务器地址作为 server_name，通常需要填写伪装站点域名。`);
      }
      if (node.type === "vless" && node.flow === "xtls-rprx-vision") {
        if (node.transportType && node.transportType !== "tcp") {
          warnings.push(`节点 ${node.tag} 的 xtls-rprx-vision 只支持 TCP 传输，当前为 ${node.transportType}。`);
        }
        if (node.multiplexEnabled) {
          warnings.push(`节点 ${node.tag} 的 xtls-rprx-vision 不能与 multiplex 同时使用。`);
        }
      }
      if (node.type === "vless" && node.flow && node.flow !== "xtls-rprx-vision") {
        warnings.push(`节点 ${node.tag} 的 flow ${node.flow} 不被 sing-box 支持，仅支持 xtls-rprx-vision。`);
      }
      if (node.type === "anytls" && !String(node.password || "").trim()) {
        warnings.push(`节点 ${node.tag}（anytls）缺少密码，sing-box 能启动但该节点无法连接。`);
      }
      if (node.detour) {
        if (node.detour === node.tag) {
          warnings.push(`节点 ${node.tag} 的链式上游不能指向自己。`);
        } else if (!targetTags.has(node.detour)) {
          warnings.push(`节点 ${node.tag} 的链式上游 ${node.detour} 不存在。`);
        } else if (node.detour === "DIRECT") {
          warnings.push(`节点 ${node.tag} 的链式上游为 DIRECT 时不会写入 detour。`);
        }
      }
    }

    warnings.push(...validateDetourChains());

    if (state.settings.enableDns && state.settings.fakeIp && !state.settings.enableCacheFile) {
      warnings.push("启用 Fake-IP 时建议同时启用 cache_file，以便保存映射。");
    }

    const dnsServerTags = config.dns ? new Set((config.dns.servers || []).map((server) => server.tag).filter(Boolean)) : null;
    if (config.dns) {
      if (config.dns.final && !dnsServerTags.has(config.dns.final)) {
        warnings.push(`DNS 默认服务器 ${config.dns.final} 不存在。`);
      }
      if (config.route?.default_domain_resolver && !dnsServerTags.has(config.route.default_domain_resolver)) {
        warnings.push(`route.default_domain_resolver 引用了不存在的 DNS 服务器 ${config.route.default_domain_resolver}。`);
      }
      for (const server of config.dns.servers || []) {
        if (server.domain_resolver && typeof server.domain_resolver === "string" && !dnsServerTags.has(server.domain_resolver)) {
          warnings.push(`DNS server ${server.tag || server.type} 的 domain_resolver ${server.domain_resolver} 不存在。`);
        }
        if (server.detour && !targetTags.has(server.detour)) {
          warnings.push(`DNS server ${server.tag || server.type} 的 detour ${server.detour} 不存在或没有可用成员，sing-box 将无法启动。`);
        } else if (server.detour && outboundMayUseDirect(server.detour, new Set(), outboundLookup, directMemo)) {
          warnings.push(`DNS server ${server.tag || server.type} 的 detour ${server.detour} 包含 DIRECT 路径，可能造成 DNS 泄露。`);
        }
      }
      let hasEvaluate = false;
      for (const rule of config.dns.rules || []) {
        if (rule.server && !dnsServerTags.has(rule.server)) {
          warnings.push(`DNS rule 指向不存在的服务器 ${rule.server}。`);
        }
        if (Array.isArray(rule.rule_set)) {
          for (const tag of rule.rule_set) {
            if (!ruleSetTags.has(tag)) warnings.push(`DNS rule 使用了未启用的规则集 ${tag}。`);
          }
        }
        if (rule.action === "evaluate") hasEvaluate = true;
        if (rule.match_response && !hasEvaluate) {
          warnings.push("DNS match_response 规则前需要有顶层 evaluate 规则。");
        }
      }
    }

    for (const client of config.http_clients || []) {
      if (client.detour && !targetTags.has(client.detour)) {
        warnings.push(`HTTP client ${client.tag || "未命名"} 的 detour ${client.detour} 不存在或没有可用成员，sing-box 将无法启动。`);
      } else if (client.detour && outboundMayUseDirect(client.detour, new Set(), outboundLookup, directMemo)) {
        warnings.push(`HTTP client ${client.tag || "未命名"} 的 detour ${client.detour} 包含 DIRECT 路径。`);
      }
    }

    if (state.settings.stunMode === "proxy") {
      const stunOutbound = secureProxyOutbound(state.settings.stunDetour);
      if (!targetTags.has(stunOutbound)) {
        warnings.push(`STUN 代理出站 ${stunOutbound} 不存在。`);
      } else if (outboundMayUseDirect(stunOutbound, new Set(), outboundLookup, directMemo)) {
        warnings.push(`STUN 代理出站 ${stunOutbound} 包含 DIRECT 路径，可能暴露真实公网 IP。`);
      }
    } else if (state.settings.stunMode === "allow") {
      warnings.push("STUN/DTLS 当前跟随普通路由，直连规则可能暴露真实公网 IP。");
    }

    if (state.settings.ntpRouteMode === "outbound" && !targetTags.has(state.settings.ntpRouteOutbound)) {
      warnings.push(`NTP 路由出站 ${state.settings.ntpRouteOutbound || "未设置"} 不存在。`);
    }
    if (config.ntp?.detour && !targetTags.has(config.ntp.detour)) {
      warnings.push(`NTP detour ${config.ntp.detour} 不存在或没有可用成员，sing-box 将无法启动。`);
    }
    if (config.ntp?.domain_resolver && dnsServerTags && !dnsServerTags.has(config.ntp.domain_resolver)) {
      warnings.push(`NTP domain_resolver ${config.ntp.domain_resolver} 不存在。`);
    }

    if (state.settings.enableHighRiskFirewall) {
      const customTcp = parsePortExpression(state.settings.firewallCustomTcpPorts);
      const customUdp = parsePortExpression(state.settings.firewallCustomUdpPorts);
      if (customTcp.invalid.length) warnings.push(`自定义 TCP 端口格式无效: ${customTcp.invalid.join(", ")}。`);
      if (customUdp.invalid.length) warnings.push(`自定义 UDP 端口格式无效: ${customUdp.invalid.join(", ")}。`);
      if (state.settings.dnsHijack && (portExpressionContains(customTcp, 53) || portExpressionContains(customUdp, 53))) {
        warnings.push("自定义防火墙包含端口 53；DNS hijack 规则会优先处理常规 DNS，但不建议重复配置。");
      }
      if (state.settings.ntpRouteMode !== "follow" && portExpressionContains(customUdp, 123)) warnings.push("自定义 UDP 防火墙包含 123；NTP 例外规则会优先放行，但不建议重复配置。");
      if (!state.settings.blockQuic && portExpressionContains(customUdp, 443)) warnings.push("自定义 UDP 防火墙包含 443，会阻断已允许的 QUIC/HTTP3。");
      const stunPorts = parsePortList(state.settings.stunPorts, [3478, 5349, 5350, 19302, 10000]);
      if (state.settings.stunMode === "proxy" && stunPorts.some((port) => portExpressionContains(customUdp, port))) {
        warnings.push("自定义 UDP 防火墙与 STUN 代理端口重叠；全局拦截模式会导致游戏语音或 NAT 检测失败。");
      }
      if (portExpressionContains(customTcp, 80) || portExpressionContains(customTcp, 443)) warnings.push("自定义 TCP 防火墙包含 80/443，可能阻断普通网页访问。");
    }

    // Resolving a node domain through ggdns only loops when ggdns itself has to
    // dial through that same node; nodes outside ggdns's detour resolve fine.
    const ggdnsDetour = String(state.settings.dnsRemoteDetour || "").trim();
    if (state.settings.enableDns && ggdnsDetour && ggdnsDetour !== "DIRECT") {
      const ggdnsPath = nodesReachableFrom(ggdnsDetour, new Set(), outboundLookup);
      const loopNodes = state.nodes.filter((node) => ggdnsPath.has(node.tag) && serverNeedsDomainResolver(node.server) &&
        nodeDomainResolverServer(node, resolverContext) === "ggdns" && !(node.detour && node.detour !== "DIRECT" && node.detour !== node.tag));
      if (loopNodes.length) {
        warnings.push(`ggdns 经 ${ggdnsDetour} 连接，而其中的节点 ${loopNodes.slice(0, 3).map((node) => node.tag).join("、")}${loopNodes.length > 3 ? ` 等 ${loopNodes.length} 个` : ""} 的服务器是域名、又要靠 ggdns 解析，会形成启动循环；可把这些节点的 server 改为 IP，或让 ${ggdnsDetour} 只包含 IP 形式的节点。`);
      }
    }

    warnings.push(...validateSingBox114Compatibility(config));

    if (!targetTags.has(state.settings.finalOutbound)) {
      warnings.push(`最终出站 ${state.settings.finalOutbound} 不存在。`);
    }

    if (serializedJson === null) {
      try {
        JSON.stringify(config);
      } catch (error) {
        warnings.push(`配置无法序列化: ${error.message}`);
      }
    }

    return unique(warnings);
  }

  function outboundMayUseDirect(tag, seen = new Set(), lookup = null, memo = null) {
    if (!tag) return false;
    if (tag === "DIRECT") return true;
    if (memo?.has(tag)) return memo.get(tag);
    if (seen.has(tag)) return false;
    const map = lookup || buildOutboundLookup();
    if (map.nodes.has(tag)) return false;
    const group = map.groups.get(tag);
    if (!group) return false;
    seen.add(tag);
    const usesDirect = resolveGroupMembers(group).some((member) => outboundMayUseDirect(member, seen, map, memo));
    seen.delete(tag);
    if (memo && (usesDirect || seen.size === 0)) memo.set(tag, usesDirect);
    return usesDirect;
  }

  function validateDetourChains() {
    const warnings = [];
    const nodeByTag = new Map(state.nodes.map((node) => [node.tag, node]));
    for (const node of state.nodes) {
      const seen = new Set([node.tag]);
      let target = node.detour;
      while (target && nodeByTag.has(target)) {
        if (seen.has(target)) {
          warnings.push(`链式代理存在循环: ${[...seen, target].join(" -> ")}。`);
          break;
        }
        seen.add(target);
        target = nodeByTag.get(target)?.detour || "";
      }
    }
    return unique(warnings);
  }

  function validateSingBox114Compatibility(config) {
    const warnings = [];
    const dns = config.dns || {};
    const cacheFile = config.experimental?.cache_file || {};

    if ("fakeip" in dns) {
      warnings.push("sing-box 1.14 不再接受 legacy dns.fakeip，请使用 fakeip DNS server。");
    }
    if ("independent_cache" in dns) {
      warnings.push("sing-box 1.14 已移除 dns.independent_cache。");
    }
    if ("store_rdrc" in cacheFile) {
      warnings.push("cache_file.store_rdrc 已弃用，请改用 store_dns。");
    }

    for (const inbound of config.inbounds || []) {
      if (targetsSingBox115() && inbound.type === "tun" && "stack" in inbound) {
        warnings.push(`入站 ${inbound.tag || inbound.type} 的 stack 在 1.15 已弃用，1.17 将移除，请删除以使用 sing-tun 自有网络栈。`);
      }
      if (!targetsSingBox115() && inbound.type === "tun" && "multi_queue" in inbound) {
        warnings.push(`入站 ${inbound.tag || inbound.type} 的 multi_queue 需要 sing-box 1.15+。`);
      }
      if ("sniff" in inbound || "sniff_override_destination" in inbound || "domain_strategy" in inbound) {
        warnings.push(`入站 ${inbound.tag || inbound.type} 包含 1.13+ 已移除的 legacy inbound 字段。`);
      }
    }

    for (const outbound of config.outbounds || []) {
      if (outbound.type === "block" || outbound.type === "dns") {
        warnings.push(`出站 ${outbound.tag || outbound.type} 使用了已迁移到 rule action 的 legacy special outbound。`);
      }
      if ("domain_strategy" in outbound) {
        warnings.push(`出站 ${outbound.tag || outbound.type} 的 domain_strategy 已迁移为 domain_resolver。`);
      }
    }

    for (const server of dns.servers || []) {
      if ("address" in server) {
        warnings.push(`DNS server ${server.tag || server.type} 使用了旧 address 格式。`);
      }
    }

    for (const rule of dns.rules || []) {
      if ("outbound" in rule) {
        warnings.push("DNS rule 的 outbound 条件在 1.14 已移除，请使用 domain_resolver 或 route.default_domain_resolver。");
      }
      if ((rule.ip_cidr || rule.ip_is_private || rule.rule_set_ip_cidr_accept_empty) && !rule.match_response) {
        warnings.push("DNS rule 使用响应地址匹配字段时需要设置 match_response: true。");
      }
    }

    return warnings;
  }

  function openNodeDialog(id) {
    currentNodeId = id || null;
    const node = id ? state.nodes.find((item) => item.id === id) : createNode();
    els.nodeDialogTitle.textContent = id ? "编辑节点" : "新增节点";
    renderNodeForm(node);
    els.nodeDialog.showModal();
  }

  function renderNodeForm(node) {
    els.nodeFormFields.innerHTML = `
      ${textField("节点标签", "dialog.tag", node.tag, "唯一 outbound tag", "nodeTag")}
      ${selectField("文件夹", "dialog.folderId", node.folderId || "", nodeFolderMoveOptions(), "nodeFolder")}
      ${selectField("节点类型", "dialog.type", node.type, outboundTypes.map((item) => [item.value, item.label]), "nodeType")}
      ${textField("服务器", "dialog.server", node.server, "example.com", "nodeServer")}
      ${numberField("端口", "dialog.serverPort", node.serverPort, "nodePort")}
      ${selectField("链式上游", "dialog.detour", node.detour || "", chainOutboundOptions(currentNodeId), "nodeDetour")}
      ${selectField("IP 策略", "dialog.domainStrategy", normalizeNodeDomainStrategy(node.domainStrategy), nodeDomainStrategyOptions, "nodeDomainStrategy", "解析节点服务器域名时的 IPv4/IPv6 偏好，写入 outbound domain_resolver.strategy；服务器填 IP 时无影响，设置链式上游后由上游连接而忽略。")}
      ${selectField("域名解析器", "dialog.domainResolver", node.domainResolver || "", [
        ["", "跟随 default_domain_resolver"],
        ...nodeDomainResolverTags().map((tag) => [tag, tag]),
        ...(node.domainResolver && !nodeDomainResolverTags().includes(node.domainResolver) ? [[node.domainResolver, `${node.domainResolver}（当前不可用）`]] : []),
      ], "nodeDomainResolver", "解析节点服务器域名使用的 DNS server。只需单独设置 IP 策略时保持「跟随」即可，会沿用全局 default_domain_resolver，不改变现有 DNS 防泄露设计。")}
      ${nodeCredentialFields(node)}
      ${selectField("传输", "dialog.transportType", node.transportType || "tcp", [
        ["tcp", "TCP"],
        ["ws", "WebSocket"],
        ["grpc", "gRPC"],
        ["http", "HTTP"],
      ], "nodeTransport")}
      ${textField("Path", "dialog.path", node.path || "", "/path", "nodePath")}
      ${textField("Host / HTTP host", "dialog.host", node.host || "", "可逗号分隔", "nodeHost")}
      ${textField("gRPC service", "dialog.serviceName", node.serviceName || "", "service", "nodeServiceName")}
      ${checkboxField("启用 TLS", "dialog.tlsEnabled", Boolean(node.tlsEnabled), "nodeTls")}
      ${textField("SNI / server_name", "dialog.serverName", node.serverName || "", "默认使用 server", "nodeServerName")}
      ${checkboxField("TLS insecure", "dialog.tlsInsecure", Boolean(node.tlsInsecure), "nodeTlsInsecure")}
      ${selectField("uTLS 指纹", "dialog.utlsFingerprint", normalizeUtlsFingerprint(node.utlsFingerprint), utlsFingerprintOptions, "nodeUtls")}
      ${textField("ALPN", "dialog.alpn", node.alpn || "", "h2,http/1.1", "nodeAlpn")}
      ${checkboxField("启用 Reality", "dialog.realityEnabled", Boolean(node.realityEnabled), "nodeReality", "VLESS Reality：SNI 填伪装站点域名，需要服务端的 public key，uTLS 指纹为空时自动使用 chrome。")}
      ${textField("Reality public_key", "dialog.realityPublicKey", node.realityPublicKey || "", "分享链接中的 pbk", "nodeRealityPublicKey")}
      ${textField("Reality short_id", "dialog.realityShortId", node.realityShortId || "", "分享链接中的 sid，可留空", "nodeRealityShortId")}
      ${checkboxField("启用 multiplex", "dialog.multiplexEnabled", Boolean(node.multiplexEnabled), "nodeMux")}
      ${selectField("multiplex 协议", "dialog.multiplexProtocol", node.multiplexProtocol || "smux", [
        ["smux", "smux"],
        ["yamux", "yamux"],
        ["h2mux", "h2mux"],
      ], "nodeMuxProtocol")}
      ${numberField("mux 最大连接", "dialog.multiplexMaxConnections", node.multiplexMaxConnections || 4, "nodeMuxMax")}
    `;

    const typeSelect = document.getElementById("nodeType");
    typeSelect.addEventListener("change", () => {
      const nextNode = collectNodeForm(node);
      nextNode.type = typeSelect.value;
      if (protocolRequiresTls(nextNode.type)) nextNode.tlsEnabled = true;
      renderNodeForm(nextNode);
    });
  }

  function nodeCredentialFields(node) {
    if (node.type === "shadowsocks") {
      return `
        ${selectField("加密方法", "dialog.method", node.method || "2022-blake3-aes-128-gcm", [
          ["2022-blake3-aes-128-gcm", "2022-blake3-aes-128-gcm"],
          ["2022-blake3-aes-256-gcm", "2022-blake3-aes-256-gcm"],
          ["aes-128-gcm", "aes-128-gcm"],
          ["aes-256-gcm", "aes-256-gcm"],
          ["chacha20-ietf-poly1305", "chacha20-ietf-poly1305"],
          ["none", "none"],
        ], "nodeMethod")}
        ${textField("密码", "dialog.password", node.password || "", "password", "nodePassword")}
      `;
    }

    if (node.type === "vmess") {
      return `
        ${textField("UUID", "dialog.uuid", node.uuid || "", "uuid", "nodeUuid")}
        ${selectField("security", "dialog.security", node.security || "auto", [
          ["auto", "auto"],
          ["zero", "zero"],
          ["none", "none"],
          ["aes-128-gcm", "aes-128-gcm"],
          ["chacha20-poly1305", "chacha20-poly1305"],
        ], "nodeSecurity")}
        ${numberField("alter_id", "dialog.alterId", node.alterId || 0, "nodeAlterId")}
      `;
    }

    if (node.type === "vless") {
      return `
        ${textField("UUID", "dialog.uuid", node.uuid || "", "uuid", "nodeUuid")}
        ${selectField("flow", "dialog.flow", node.flow || "", [
          ["", "无"],
          ["xtls-rprx-vision", "xtls-rprx-vision"],
          ...(node.flow && node.flow !== "xtls-rprx-vision" ? [[node.flow, node.flow]] : []),
        ], "nodeFlow")}
        ${selectField("packet_encoding", "dialog.packetEncoding", node.packetEncoding || "xudp", [
          ["xudp", "xudp"],
          ["packetaddr", "packetaddr"],
          ["", "关闭"],
        ], "nodePacketEncoding")}
      `;
    }

    if (node.type === "tuic") {
      return `
        ${textField("UUID", "dialog.uuid", node.uuid || "", "uuid", "nodeUuid")}
        ${textField("密码", "dialog.password", node.password || "", "password", "nodePassword")}
        ${selectField("拥塞控制", "dialog.congestionControl", node.congestionControl || "bbr", [
          ["bbr", "bbr"],
          ["cubic", "cubic"],
          ["new_reno", "new_reno"],
        ], "nodeCongestion")}
      `;
    }

    if (node.type === "shadowtls") {
      return `
        ${selectField("ShadowTLS 版本", "dialog.shadowtlsVersion", String(normalizeShadowTlsVersion(node.shadowtlsVersion)), [
          ["3", "v3"],
          ["2", "v2"],
          ["1", "v1（无密码）"],
        ], "nodeShadowTlsVersion", "由 Shadowsocks 等节点把链式上游指向本节点使用；SNI 填握手伪装的域名。")}
        ${textField("密码", "dialog.password", node.password || "", "v2/v3 需要", "nodePassword")}
      `;
    }

    if (node.type === "socks" || node.type === "http") {
      return `
        ${textField("用户名", "dialog.username", node.username || "", "可选", "nodeUsername")}
        ${textField("密码", "dialog.password", node.password || "", "可选", "nodePassword")}
      `;
    }

    return `${textField("密码", "dialog.password", node.password || "", "password", "nodePassword")}`;
  }

  function saveNodeFromDialog(event) {
    event.preventDefault();
    const node = collectNodeForm(currentNodeId ? state.nodes.find((item) => item.id === currentNodeId) : createNode());
    node.tag = uniqueTag(node.tag || `${node.type}-${state.nodes.length + 1}`, currentNodeId);

    if (currentNodeId) {
      const index = state.nodes.findIndex((item) => item.id === currentNodeId);
      const previousTag = state.nodes[index].tag;
      state.nodes[index] = node;
      renameNodeReferences(previousTag, node.tag);
    } else {
      state.nodes.push(node);
    }

    els.nodeDialog.close();
    render();
    showToast("节点已保存");
  }

  function collectNodeForm(baseNode) {
    return {
      ...baseNode,
      tag: valueOf("nodeTag"),
      type: valueOf("nodeType"),
      server: valueOf("nodeServer"),
      serverPort: Number(valueOf("nodePort")) || 443,
      detour: valueOf("nodeDetour"),
      domainStrategy: normalizeNodeDomainStrategy(valueOf("nodeDomainStrategy")),
      domainResolver: valueOf("nodeDomainResolver"),
      method: valueOf("nodeMethod"),
      password: valueOf("nodePassword"),
      uuid: valueOf("nodeUuid"),
      security: valueOf("nodeSecurity") || "auto",
      alterId: Number(valueOf("nodeAlterId")) || 0,
      flow: valueOf("nodeFlow"),
      packetEncoding: valueOf("nodePacketEncoding") || "xudp",
      congestionControl: valueOf("nodeCongestion") || "bbr",
      shadowtlsVersion: normalizeShadowTlsVersion(valueOf("nodeShadowTlsVersion")),
      username: valueOf("nodeUsername"),
      transportType: valueOf("nodeTransport") || "tcp",
      path: valueOf("nodePath"),
      host: valueOf("nodeHost"),
      serviceName: valueOf("nodeServiceName"),
      tlsEnabled: checkedOf("nodeTls"),
      serverName: valueOf("nodeServerName"),
      tlsInsecure: checkedOf("nodeTlsInsecure"),
      utlsFingerprint: normalizeUtlsFingerprint(valueOf("nodeUtls")),
      alpn: valueOf("nodeAlpn"),
      realityEnabled: checkedOf("nodeReality"),
      realityPublicKey: valueOf("nodeRealityPublicKey"),
      realityShortId: valueOf("nodeRealityShortId"),
      multiplexEnabled: checkedOf("nodeMux"),
      multiplexProtocol: valueOf("nodeMuxProtocol") || "smux",
      multiplexMaxConnections: Number(valueOf("nodeMuxMax")) || 4,
      folderId: valueOf("nodeFolder"),
      source: baseNode.source || "manual",
    };
  }

  function createNode(overrides = {}) {
    return {
      id: uid("node"),
      tag: uniqueTag(overrides.tag || `节点-${state.nodes.length + 1}`),
      type: "vless",
      server: "",
      serverPort: 443,
      detour: "",
      domainStrategy: "",
      domainResolver: "",
      uuid: "",
      password: "",
      method: "2022-blake3-aes-128-gcm",
      security: "auto",
      alterId: 0,
      flow: "",
      packetEncoding: "xudp",
      congestionControl: "bbr",
      shadowtlsVersion: 3,
      username: "",
      transportType: "tcp",
      path: "",
      host: "",
      serviceName: "",
      tlsEnabled: true,
      serverName: "",
      tlsInsecure: false,
      utlsFingerprint: "chrome",
      alpn: "",
      realityEnabled: false,
      realityPublicKey: "",
      realityShortId: "",
      multiplexEnabled: false,
      multiplexProtocol: "smux",
      multiplexMaxConnections: 4,
      source: "manual",
      folderId: defaultNodeFolderId(),
      ...overrides,
    };
  }

  function openGroupDialog(id, overrides) {
    currentGroupId = id || null;
    const group = id ? state.groups.find((item) => item.id === id) : { ...createGroup(), ...overrides };
    els.groupDialogTitle.textContent = id ? "编辑分流组" : "新增分流组";
    renderGroupForm(group);
    els.groupDialog.showModal();
  }

  function renderGroupForm(group) {
    const memberOptions = allGroupMemberCandidates(group.id);
    els.groupFormFields.innerHTML = `
      ${textField("分组标签", "dialog.tag", group.tag, "例如 PROXY", "groupTag")}
      ${selectField("分组类型", "dialog.type", group.type, [
        ["selector", "selector 手动选择"],
        ["urltest", "urltest 自动测速"],
      ], "groupType")}
      ${checkboxField("启用", "dialog.enabled", group.enabled !== false, "groupEnabled")}
      ${checkboxField("包含全部节点", "dialog.includeAllNodes", Boolean(group.includeAllNodes), "groupIncludeAllNodes")}
      ${checkboxField("无成员时允许 DIRECT 回退", "dialog.allowDirectFallback", group.allowDirectFallback !== false, "groupAllowDirectFallback", "DNS/安全专用组建议关闭，避免节点为空时静默直连。")}
      ${selectField("默认成员", "dialog.default", group.default || "", [["", "自动"], ...memberOptions.map((tag) => [tag, tag])], "groupDefault")}
      ${textField("测速 URL", "dialog.url", group.url || "https://www.gstatic.com/generate_204", "urltest 使用", "groupUrl")}
      ${textField("测速间隔", "dialog.interval", group.interval || "10m", "例如 10m", "groupInterval")}
      ${numberField("容差 ms", "dialog.tolerance", group.tolerance || 50, "groupTolerance")}
      ${checkboxField("切换时中断旧连接", "dialog.interruptExistConnections", Boolean(group.interruptExistConnections), "groupInterrupt")}
      <div class="field full">
        <label>手动成员</label>
        <div class="member-sections">
          ${renderGroupMemberSections(group, memberOptions)}
        </div>
      </div>
    `;
  }

  function renderGroupMemberSections(group, memberOptions) {
    if (!memberOptions.length) return emptyState("暂无可选成员。先导入节点或创建其他分组。");

    const nodeTags = new Set(state.nodes.map((node) => node.tag));
    const memberSet = new Set(memberOptions);
    const sections = [];
    const sharedMembers = memberOptions.filter((tag) => !nodeTags.has(tag));

    if (sharedMembers.length) {
      sections.push(renderMemberSection("分组与固定出站", sharedMembers, (tag) => renderMemberCheckbox(tag, group, "分组或固定出站")));
    }

    const uncategorizedNodes = state.nodes.filter((node) => !node.folderId && memberSet.has(node.tag));
    if (uncategorizedNodes.length) {
      sections.push(renderMemberSection("未分类节点", uncategorizedNodes.map((node) => node.tag), (tag) => {
        const node = state.nodes.find((item) => item.tag === tag);
        return renderMemberCheckbox(tag, group, nodeMemberDescription(node));
      }));
    }

    for (const folder of state.nodeFolders) {
      const folderNodes = state.nodes.filter((node) => node.folderId === folder.id && memberSet.has(node.tag));
      if (!folderNodes.length) continue;
      sections.push(renderMemberSection(folder.name, folderNodes.map((node) => node.tag), (tag) => {
        const node = folderNodes.find((item) => item.tag === tag);
        return renderMemberCheckbox(tag, group, nodeMemberDescription(node));
      }));
    }

    return sections.length ? sections.join("") : emptyState("暂无可选成员。先导入节点或创建其他分组。");
  }

  function renderMemberSection(title, tags, renderItem) {
    return `
      <div class="member-section">
        <div class="member-section-heading">
          <strong>${escapeHtml(title)}</strong>
          <div class="member-section-actions">
            <span class="badge">${tags.length}</span>
            <button class="ghost-button" type="button" data-action="check-member-section" data-member-tags="${escapeAttr(JSON.stringify(tags))}">全选</button>
            <button class="ghost-button" type="button" data-action="uncheck-member-section" data-member-tags="${escapeAttr(JSON.stringify(tags))}">清空</button>
          </div>
        </div>
        <div class="member-grid">
          ${tags.map(renderItem).join("")}
        </div>
      </div>
    `;
  }

  function renderMemberCheckbox(tag, group, description) {
    const checked = group.members.includes(tag);
    return `
      <label class="checkbox-field member-option">
        <input type="checkbox" data-member="${escapeAttr(tag)}" ${checked ? "checked" : ""} />
        <span>${escapeHtml(tag)}</span>
        <small>${escapeHtml(description)}</small>
      </label>
    `;
  }

  function nodeMemberDescription(node) {
    if (!node) return "节点";
    return [labelFor(outboundTypes, node.type), node.server ? `${node.server}:${node.serverPort || ""}` : ""].filter(Boolean).join(" · ") || "节点";
  }

  function setMemberSectionChecked(rawTags, checked) {
    let tags = [];
    try {
      tags = JSON.parse(rawTags || "[]");
    } catch (error) {
      tags = [];
    }
    if (!Array.isArray(tags) || !tags.length) return;

    const targetTags = new Set(tags);
    for (const input of els.groupFormFields.querySelectorAll("[data-member]")) {
      if (targetTags.has(input.dataset.member)) input.checked = checked;
    }
  }

  function saveGroupFromDialog(event) {
    event.preventDefault();
    const group = {
      ...(currentGroupId ? state.groups.find((item) => item.id === currentGroupId) : createGroup()),
      tag: uniqueGroupTag(valueOf("groupTag") || `GROUP-${state.groups.length + 1}`, currentGroupId),
      type: valueOf("groupType") || "selector",
      enabled: checkedOf("groupEnabled"),
      includeAllNodes: checkedOf("groupIncludeAllNodes"),
      allowDirectFallback: checkedOf("groupAllowDirectFallback"),
      members: Array.from(els.groupFormFields.querySelectorAll("[data-member]:checked")).map((item) => item.dataset.member),
      default: valueOf("groupDefault"),
      url: valueOf("groupUrl"),
      interval: valueOf("groupInterval"),
      tolerance: Number(valueOf("groupTolerance")) || 50,
      interruptExistConnections: checkedOf("groupInterrupt"),
    };

    for (const node of state.nodes) if (group.members.includes(node.tag)) delete node.pendingAssign;

    if (currentGroupId) {
      const index = state.groups.findIndex((item) => item.id === currentGroupId);
      state.groups[index] = group;
    } else {
      state.groups.push(group);
    }

    els.groupDialog.close();
    render();
    showToast("分流组已保存");
  }

  function createGroup(overrides = {}) {
    return {
      id: uid("group"),
      tag: uniqueGroupTag(overrides.tag || `GROUP-${state.groups.length + 1}`),
      type: "selector",
      includeAllNodes: false,
      members: ["PROXY", "AUTO", "DIRECT"].filter((tag) => tag !== overrides.tag),
      default: "",
      url: "https://www.gstatic.com/generate_204",
      interval: "10m",
      tolerance: 50,
      interruptExistConnections: true,
      allowDirectFallback: true,
      enabled: true,
      ...overrides,
    };
  }

  function openRuleDialog(id) {
    currentRuleId = id || null;
    const rule = id ? state.rules.find((item) => item.id === id) : createRule();
    els.ruleDialogTitle.textContent = id ? "编辑规则" : "新增规则";
    renderRuleForm(rule);
    els.ruleDialog.showModal();
  }

  function renderRuleForm(rule) {
    els.ruleFormFields.innerHTML = `
      ${textField("规则名称", "dialog.name", rule.name || "", "例如 自定义域名", "ruleName")}
      ${checkboxField("启用", "dialog.enabled", rule.enabled !== false, "ruleEnabled")}
      ${selectField("条件类型", "dialog.conditionType", rule.conditionType || "domain_suffix", routeConditionTypes.map((item) => [item.value, item.label]), "ruleConditionType")}
      <div class="field full">
        <label for="ruleConditionValue">条件值</label>
        <textarea id="ruleConditionValue" placeholder="逗号或换行分隔；原始 JSON 模式请填写对象">${escapeHtml(rule.conditionValue || "")}</textarea>
        <small>规则集条件填写 rule_set tag，原始 JSON 会直接并入该规则。</small>
      </div>
      ${selectField("动作", "dialog.action", rule.action || "route", [
        ["route", "route 到出站"],
        ["reject", "reject 拒绝"],
        ["hijack-dns", "hijack-dns"],
        ["route-options", "route-options"],
        ["resolve", "resolve"],
      ], "ruleAction")}
      ${selectField("目标出站", "dialog.outbound", rule.outbound || state.settings.finalOutbound, outboundTargetOptions(), "ruleOutbound")}
      <div class="field full">
        <label for="ruleActionOptions">动作参数 JSON</label>
        <textarea id="ruleActionOptions" placeholder='route-options 示例：{"udp_disable_domain_unmapping":true,"udp_connect":true}'>${escapeHtml(rule.actionOptions || "")}</textarea>
        <small>仅 route-options/resolve 等高级动作需要填写；留空会使用安全默认。</small>
      </div>
    `;
  }

  function saveRuleFromDialog(event) {
    event.preventDefault();
    const rule = {
      ...(currentRuleId ? state.rules.find((item) => item.id === currentRuleId) : createRule()),
      name: valueOf("ruleName"),
      enabled: checkedOf("ruleEnabled"),
      conditionType: valueOf("ruleConditionType"),
      conditionValue: valueOf("ruleConditionValue"),
      action: valueOf("ruleAction"),
      outbound: valueOf("ruleOutbound"),
      actionOptions: valueOf("ruleActionOptions"),
    };

    if (currentRuleId) {
      const index = state.rules.findIndex((item) => item.id === currentRuleId);
      state.rules[index] = rule;
    } else {
      state.rules.push(rule);
    }

    els.ruleDialog.close();
    render();
    showToast("规则已保存");
  }

  function createRule(overrides = {}) {
    return {
      id: uid("rule"),
      name: "自定义规则",
      enabled: true,
      conditionType: "domain_suffix",
      conditionValue: "",
      action: "route",
      outbound: state.settings.finalOutbound || "PROXY",
      actionOptions: "",
      ...overrides,
    };
  }

  function openRuleSetDialog(id) {
    currentRuleSetId = id || null;
    const ruleSet = id ? state.ruleSets.find((item) => item.id === id) : createRuleSet();
    els.ruleSetDialogTitle.textContent = id ? "编辑规则集" : "新增规则集";
    renderRuleSetForm(ruleSet);
    els.ruleSetDialog.showModal();
  }

  function renderRuleSetForm(ruleSet) {
    els.ruleSetFormFields.innerHTML = `
      ${textField("规则集标签", "dialog.tag", ruleSet.tag || "", "例如 geosite-cn", "ruleSetTag")}
      ${selectField("类型", "dialog.type", ruleSet.type || "remote", [
        ["remote", "remote"],
        ["local", "local"],
        ["inline", "inline"],
      ], "ruleSetType", "这里选择的类型会原样写入最终配置，不会被 DNS 页面改变。")}
      ${checkboxField("启用", "dialog.enabled", ruleSet.enabled !== false, "ruleSetEnabled")}
      ${selectField("格式", "dialog.format", ruleSet.format || "binary", [
        ["binary", "binary SRS"],
        ["source", "source JSON"],
      ], "ruleSetFormat")}
      ${textField("URL", "dialog.url", ruleSet.url || "", "remote 使用", "ruleSetUrl")}
      ${textField("本地路径", "dialog.path", ruleSet.path || "", "local 使用", "ruleSetPath")}
      ${selectField("remote 下载出站", "dialog.downloadDetour", ruleSet.downloadDetour || "DIRECT", ruleSetDownloadOptions(ruleSet.downloadDetour), "ruleSetDetour", "仅 remote 生效。DIRECT 直连下载，也可以选择节点或分流组。相同出站会自动复用 HTTP client。")}
      ${textField("更新间隔", "dialog.updateInterval", ruleSet.updateInterval || "1d", "例如 1d", "ruleSetUpdateInterval")}
      <div class="field full">
        <label for="ruleSetInline">内联规则 JSON</label>
        <textarea id="ruleSetInline" placeholder='[{"domain_suffix":["example.com"]}]'>${escapeHtml(ruleSet.inlineRules || "")}</textarea>
        <small>remote 使用 URL 和上方选择的下载出站；local 使用本地路径；inline 使用这里的 JSON。非当前类型字段不会写入最终配置。</small>
      </div>
    `;
  }

  function saveRuleSetFromDialog(event) {
    event.preventDefault();
    const previousRuleSet = currentRuleSetId ? state.ruleSets.find((item) => item.id === currentRuleSetId) : null;
    const ruleSet = {
      ...(previousRuleSet || createRuleSet()),
      tag: uniqueRuleSetTag(valueOf("ruleSetTag") || `ruleset-${state.ruleSets.length + 1}`, currentRuleSetId),
      type: valueOf("ruleSetType") || "remote",
      enabled: checkedOf("ruleSetEnabled"),
      format: valueOf("ruleSetFormat") || "binary",
      url: valueOf("ruleSetUrl"),
      path: valueOf("ruleSetPath"),
      downloadDetour: valueOf("ruleSetDetour") || "DIRECT",
      updateInterval: valueOf("ruleSetUpdateInterval") || "1d",
      inlineRules: valueOf("ruleSetInline"),
    };

    if (currentRuleSetId) {
      const index = state.ruleSets.findIndex((item) => item.id === currentRuleSetId);
      state.ruleSets[index] = ruleSet;
      if (previousRuleSet?.tag && previousRuleSet.tag !== ruleSet.tag) {
        replaceRuleSetReferences(previousRuleSet.tag, ruleSet.tag);
      }
    } else {
      state.ruleSets.push(ruleSet);
    }

    els.ruleSetDialog.close();
    render();
    showToast("规则集已保存");
  }

  function replaceRuleSetReferences(previousTag, nextTag) {
    for (const key of DNS_PRESET_RULESET_SETTING_KEYS) {
      const values = splitList(state.settings[key]).map((tag) => tag === previousTag ? nextTag : tag);
      state.settings[key] = unique(values).join(", ");
    }
    for (const rule of state.rules) {
      if (rule.conditionType !== "rule_set") continue;
      rule.conditionValue = unique(splitList(rule.conditionValue).map((tag) => tag === previousTag ? nextTag : tag)).join(", ");
    }
  }

  function createRuleSet(overrides = {}) {
    return {
      id: uid("ruleset"),
      tag: uniqueRuleSetTag(overrides.tag || `custom-${state.ruleSets.length + 1}`),
      type: "remote",
      format: "binary",
      url: "",
      path: "",
      downloadDetour: "DIRECT",
      updateInterval: "1d",
      inlineRules: "",
      enabled: true,
      ...overrides,
    };
  }

  function importTextarea() {
    const textarea = document.getElementById("importText");
    if (!textarea || !textarea.value.trim()) {
      showToast("没有可导入的文本");
      return;
    }

    const result = importText(textarea.value, "paste");
    textarea.value = "";
    render();
    showToast(`已导入 ${result.added} 个节点`);
  }

  function clearImportTextarea() {
    const textarea = document.getElementById("importText");
    if (textarea) textarea.value = "";
  }

  async function handleImportFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    const text = await file.text();
    const result = importText(text, file.name);
    render();
    showToast(`从文件导入 ${result.added} 个节点`);
  }

  async function handleRulesetHubFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    try {
      const hub = importRulesetHubPayload(JSON.parse(await file.text()), file.name);
      showToast(`规则集中心导入完成：${hub.list.length} 项`);
    } catch (error) {
      showToast(`规则集中心导入失败：${error.message || error}`);
    }
  }

  function importText(text, source, subscription = null) {
    const parsed = parseImportText(text, source);
    if (subscription && !parsed.nodes.length) throw new Error("订阅中没有可识别的节点，已保留原文件夹内容");
    const folder = subscription ? subscriptionFolder(subscription) : null;
    const previousNodes = folder ? state.nodes.filter((node) => node.folderId === folder.id) : [];
    const remainingNodes = folder ? state.nodes.filter((node) => node.folderId !== folder.id) : state.nodes;
    const usedTags = new Set(remainingNodes.map((node) => node.tag));
    const importedTagMap = new Map();
    const previousByNode = new Map();

    for (const node of parsed.nodes) {
      node.id = uid("node");
      const originalTag = node.tag || `${node.type}-${usedTags.size + 1}`;
      // Nodes pasted in by hand have no subscriptionTag; match them by their (sanitized) name instead.
      const previous = previousNodes.find((item) => !usedTags.has(item.tag)
        && (item.subscriptionTag ? item.subscriptionTag === originalTag : item.tag === sanitizeTag(originalTag)));
      node.tag = uniqueTagFromSet(previous?.tag || originalTag, usedTags);
      if (subscription) {
        node.subscriptionTag = originalTag;
        node.folderId = folder.id;
        if (previous) {
          node.id = previous.id;
          previousByNode.set(node, previous);
        }
      }
      usedTags.add(node.tag);
      importedTagMap.set(originalTag, node.tag);
    }

    const importedNodes = [];
    const diff = { added: [], changed: [], removed: [], affectedRules: [] };
    for (const node of parsed.nodes) {
      const subscriptionDetour = node.detour;
      if (node.detour && importedTagMap.has(node.detour)) {
        node.detour = importedTagMap.get(node.detour);
      }
      node.source = source || node.source || "import";
      const previous = previousByNode.get(node);
      if (previous) {
        // Chaining and per-node DNS settings are workshop-side choices; keep them across refreshes.
        for (const field of NODE_LOCAL_FIELDS) if (previous[field]) node[field] = previous[field];
        // An unresolved chain copied from the subscription itself (e.g. its shadowtls half was
        // skipped by an older import) is not a workshop choice: take the freshly mapped one.
        if (subscriptionDetour && previous.detour === subscriptionDetour) node.detour = importedTagMap.get(subscriptionDetour) || subscriptionDetour;
        if (previous.pendingAssign) node.pendingAssign = true;
      } else if (subscription && !isTransportOnlyNode(node)) {
        node.pendingAssign = true;
      }
      const normalized = normalizeNode(node);
      if (subscription) {
        if (!previous) diff.added.push(normalized.tag);
        else if (nodeConnectionSignature(previous) !== nodeConnectionSignature(normalized)) diff.changed.push(normalized.tag);
      }
      importedNodes.push(normalized);
    }
    const importedIds = new Set(importedNodes.map((node) => node.id));
    diff.removed = previousNodes.filter((node) => !importedIds.has(node.id)).map((node) => node.tag);
    diff.affectedRules = state.rules
      .filter((rule) => rule.action === "route" && diff.removed.includes(rule.outbound))
      .map((rule) => rule.name || rule.conditionValue || rule.outbound);

    if (folder) {
      folder.name = subscription.name;
      if (!state.nodeFolders.some((item) => item.id === folder.id)) state.nodeFolders.push(folder);
      subscription.folderId = folder.id;
    }
    const previousTags = state.nodes.map((node) => node.tag);
    state.nodes = [...remainingNodes, ...importedNodes];
    state.ui.selectedNodeIds = getSelectedNodeIds();
    pruneRemovedOutboundReferences(previousTags);

    const existingRuleSetTags = new Set(state.ruleSets.map((item) => item.tag));
    for (const ruleSet of parsed.ruleSets || []) {
      if (!existingRuleSetTags.has(ruleSet.tag)) {
        state.ruleSets.push({ ...createRuleSet(ruleSet), id: uid("ruleset") });
      }
    }

    return { added: importedNodes.length, diff };
  }

  function subscriptionFolder(subscription) {
    const own = state.nodeFolders.find((item) => item.id === subscription.folderId);
    if (own) return own;
    // First pull: take over a same-name folder no other subscription owns (e.g. nodes pasted in earlier)
    // instead of creating a duplicate.
    const owned = new Set(state.subscriptions.filter((sub) => sub !== subscription).map((sub) => sub.folderId));
    const name = String(subscription.name || "").trim();
    return state.nodeFolders.find((item) => item.name.trim() === name && !owned.has(item.id)) || normalizeNodeFolder({ name: subscription.name });
  }

  // Compare what a node generates, minus its tag and workshop-side fields.
  function nodeConnectionSignature(node) {
    const outbound = nodeToOutbound(normalizeNode({ ...node, detour: "", domainStrategy: "", domainResolver: "" })) || {};
    const { tag, ...rest } = outbound;
    return JSON.stringify(rest);
  }

  function parseImportText(text, source) {
    const nodes = [];
    const ruleSets = [];
    const trimmed = text.trim();

    if (!trimmed) return { nodes, ruleSets };

    const maybeJson = tryParseJson(trimmed);
    if (maybeJson) {
      if (Array.isArray(maybeJson.outbounds)) {
        for (const outbound of maybeJson.outbounds) {
          const node = outboundToNode(outbound);
          if (node) nodes.push(node);
        }
      }
      if (maybeJson.route && Array.isArray(maybeJson.route.rule_set)) {
        for (const ruleSet of maybeJson.route.rule_set) {
          if (ruleSet.tag) {
            ruleSets.push({
              tag: ruleSet.tag,
              type: ruleSet.type || "remote",
              format: ruleSet.format || "binary",
              url: ruleSet.url || "",
              path: ruleSet.path || "",
              downloadDetour: ruleSet.download_detour || "DIRECT",
              updateInterval: ruleSet.update_interval || "1d",
              inlineRules: ruleSet.rules ? JSON.stringify(ruleSet.rules, null, 2) : "",
              enabled: true,
            });
          }
        }
      }
      return { nodes, ruleSets };
    }

    const decoded = decodeSubscriptionText(trimmed);
    const mihomoNodes = parseMihomoYaml(decoded, source);
    if (mihomoNodes.length) {
      nodes.push(...mihomoNodes);
      return { nodes, ruleSets };
    }

    const lines = decoded
      .split(/\r?\n|\s+(?=(?:ss|vmess|vless|trojan|hysteria2|hy2|tuic|anytls|socks|http):\/\/)/)
      .map((line) => line.trim())
      .filter(Boolean);

    for (const line of lines) {
      const node = parseShareLink(line, source);
      if (node) nodes.push(node);
    }

    return { nodes, ruleSets };
  }

  function decodeSubscriptionText(text) {
    const compact = text.replace(/\s+/g, "");
    if (/^[A-Za-z0-9+/_=-]+$/.test(compact) && compact.length > 24) {
      const decoded = safeAtob(compact);
      if (decoded && (decoded.includes("://") || looksLikeMihomoYaml(decoded))) return decoded;
    }
    return text;
  }

  function looksLikeMihomoYaml(text) {
    return /^\s*proxies\s*:/m.test(text) || /^\s*proxy-providers\s*:/m.test(text);
  }

  function parseMihomoYaml(text, source) {
    if (!looksLikeMihomoYaml(text)) return [];
    const proxies = extractYamlList(text, "proxies");
    const entries = proxies
      .map((proxy) => ({
        name: valueToText(pick(proxy, ["name", "tag"])),
        node: mihomoProxyToNode(proxy, source),
        proxy,
      }))
      .filter((entry) => entry.node)
      .flatMap(mihomoShadowTlsEntries);
    const tagMap = new Map(entries.map((entry) => [entry.name, entry.node.tag]).filter(([name]) => name));
    for (const entry of entries) {
      if (entry.node.detour && tagMap.has(entry.node.detour)) {
        entry.node.detour = tagMap.get(entry.node.detour);
      }
    }
    return entries.map((entry) => entry.node);
  }

  // mihomo puts ShadowTLS on the ss proxy as a plugin; sing-box needs a separate shadowtls
  // outbound (holding the real server) that the shadowsocks node chains to via detour.
  function mihomoShadowTlsEntries(entry) {
    const proxy = entry.proxy;
    const plugin = valueToText(pick(proxy, ["plugin"])).toLowerCase();
    if (entry.node.type !== "shadowsocks" || plugin !== "shadow-tls") return [entry];
    const opts = pickObject(proxy, ["plugin-opts", "pluginOpts"]);
    const name = `${entry.name || entry.node.tag}_shadowtls`;
    const shadowTls = createNode({
      tag: name,
      type: "shadowtls",
      server: entry.node.server,
      serverPort: entry.node.serverPort,
      password: valueToText(pick(opts, ["password"])),
      shadowtlsVersion: normalizeShadowTlsVersion(pick(opts, ["version"]) || 2),
      tlsEnabled: true,
      serverName: valueToText(pick(opts, ["host"])),
      utlsFingerprint: entry.node.utlsFingerprint,
      source: entry.node.source,
    });
    entry.node.detour = name;
    entry.node.utlsFingerprint = "";
    return [entry, { name, node: shadowTls }];
  }

  function extractYamlList(text, key) {
    const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
    const start = lines.findIndex((line) => new RegExp(`^\\s*${escapeRegExp(key)}\\s*:`).test(stripYamlComment(line)));
    if (start === -1) return [];

    const startLine = stripYamlComment(lines[start]);
    const keyIndent = countIndent(startLine);
    const inlineValue = startLine.replace(new RegExp(`^\\s*${escapeRegExp(key)}\\s*:`), "").trim();
    if (inlineValue.startsWith("[")) {
      const parsed = parseYamlValue(inlineValue);
      return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === "object") : [];
    }

    const block = [];
    for (let index = start + 1; index < lines.length; index += 1) {
      const raw = stripYamlComment(lines[index]);
      if (!raw.trim()) continue;
      const indent = countIndent(raw);
      if (indent <= keyIndent && /^[^\s].*:\s*/.test(raw)) break;
      block.push(raw);
    }

    return parseYamlListBlock(block);
  }

  function parseYamlListBlock(lines) {
    const items = [];
    let current = null;
    let listIndent = null;

    for (const raw of lines) {
      if (!raw.trim()) continue;
      const match = /^(\s*)-\s*(.*)$/.exec(raw);
      const indent = match ? match[1].length : countIndent(raw);

      if (match && (listIndent === null || indent === listIndent)) {
        if (current) items.push(parseYamlObjectLines(current, listIndent));
        listIndent = indent;
        current = [raw];
      } else if (current) {
        current.push(raw);
      }
    }

    if (current) items.push(parseYamlObjectLines(current, listIndent || 0));
    return items.filter((item) => item && Object.keys(item).length);
  }

  function parseYamlObjectLines(lines, listIndent) {
    const root = {};
    const stack = [{ indent: listIndent, value: root }];

    for (const raw of lines) {
      const itemMatch = /^(\s*)-\s*(.*)$/.exec(raw);
      const indent = itemMatch ? itemMatch[1].length + 2 : countIndent(raw);
      const content = (itemMatch ? itemMatch[2] : raw.trimStart()).trim();
      if (!content) continue;

      if (content.startsWith("{")) {
        Object.assign(root, parseInlineMap(content));
        continue;
      }

      const keyValue = splitYamlKeyValue(content);
      if (!keyValue) continue;

      while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
        stack.pop();
      }

      const parent = stack[stack.length - 1].value;
      const key = unquoteYaml(keyValue.key);
      if (!keyValue.value) {
        parent[key] = {};
        stack.push({ indent, value: parent[key] });
      } else {
        parent[key] = parseYamlValue(keyValue.value);
      }
    }

    return root;
  }

  function splitYamlKeyValue(content) {
    const index = findTopLevelColon(content);
    if (index === -1) return null;
    return {
      key: content.slice(0, index).trim(),
      value: content.slice(index + 1).trim(),
    };
  }

  function parseYamlValue(value) {
    const text = String(value ?? "").trim();
    if (!text) return "";
    if (text.startsWith("{") && text.endsWith("}")) return parseInlineMap(text);
    if (text.startsWith("[") && text.endsWith("]")) {
      return splitFlowItems(text.slice(1, -1)).map(parseYamlValue);
    }

    const unquoted = unquoteYaml(text);
    // Quoted scalars are always strings (e.g. short-id: '06' must stay "06").
    if (unquoted !== text) return unquoted;
    const lower = unquoted.toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
    if (["null", "~"].includes(lower)) return null;
    // Keep leading zeros (06, 0123) as text so hex-like ids are not truncated.
    if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(unquoted)) return Number(unquoted);
    return unquoted;
  }

  function parseInlineMap(value) {
    const body = value.trim().replace(/^\{/, "").replace(/\}$/, "");
    const result = {};
    for (const item of splitFlowItems(body)) {
      const keyValue = splitYamlKeyValue(item);
      if (!keyValue) continue;
      result[unquoteYaml(keyValue.key)] = parseYamlValue(keyValue.value);
    }
    return result;
  }

  function splitFlowItems(value) {
    const items = [];
    let current = "";
    let quote = "";
    let depth = 0;

    for (let index = 0; index < value.length; index += 1) {
      const char = value[index];
      const previous = value[index - 1];
      if (quote) {
        current += char;
        if (char === quote && previous !== "\\") quote = "";
        continue;
      }
      if (char === "\"" || char === "'") {
        quote = char;
        current += char;
        continue;
      }
      if (char === "{" || char === "[") depth += 1;
      if (char === "}" || char === "]") depth -= 1;
      if (char === "," && depth === 0) {
        if (current.trim()) items.push(current.trim());
        current = "";
        continue;
      }
      current += char;
    }

    if (current.trim()) items.push(current.trim());
    return items;
  }

  function findTopLevelColon(value) {
    let quote = "";
    let depth = 0;
    for (let index = 0; index < value.length; index += 1) {
      const char = value[index];
      const previous = value[index - 1];
      if (quote) {
        if (char === quote && previous !== "\\") quote = "";
        continue;
      }
      if (char === "\"" || char === "'") {
        quote = char;
        continue;
      }
      if (char === "{" || char === "[") depth += 1;
      if (char === "}" || char === "]") depth -= 1;
      if (char === ":" && depth === 0) return index;
    }
    return -1;
  }

  function stripYamlComment(line) {
    let quote = "";
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      const previous = line[index - 1];
      if (quote) {
        if (char === quote && previous !== "\\") quote = "";
        continue;
      }
      if (char === "\"" || char === "'") {
        quote = char;
        continue;
      }
      if (char === "#" && (!previous || /\s/.test(previous))) return line.slice(0, index);
    }
    return line;
  }

  function unquoteYaml(value) {
    const text = String(value ?? "").trim();
    if ((text.startsWith("\"") && text.endsWith("\"")) || (text.startsWith("'") && text.endsWith("'"))) {
      return text.slice(1, -1).replace(/\\"/g, "\"").replace(/\\'/g, "'");
    }
    return text;
  }

  function countIndent(line) {
    return line.match(/^\s*/)[0].length;
  }

  function mihomoProxyToNode(proxy, source) {
    const type = normalizeMihomoProxyType(pick(proxy, ["type"]));
    if (!type) return null;

    const network = normalizeTransportType(valueToText(pick(proxy, ["network", "net", "ws-opts.type"])) || "tcp");
    const wsOpts = pickObject(proxy, ["ws-opts", "wsOpts"]);
    const grpcOpts = pickObject(proxy, ["grpc-opts", "grpcOpts"]);
    const httpOpts = pickObject(proxy, ["http-opts", "h2-opts", "httpOpts"]);
    const realityOpts = pickObject(proxy, ["reality-opts", "realityOpts"]);
    const wsHeaders = pickObject(wsOpts, ["headers"]);
    const httpHeaders = pickObject(httpOpts, ["headers"]);
    const tlsEnabled = toBoolean(pick(proxy, ["tls"])) || Object.keys(realityOpts).length > 0 || protocolRequiresTls(type);
    const server = valueToText(pick(proxy, ["server", "address"]));
    const port = Number(pick(proxy, ["port", "server-port", "server_port"])) || defaultMihomoPort(type, tlsEnabled);

    const node = createNode({
      tag: valueToText(pick(proxy, ["name", "tag"])) || `${labelFor(outboundTypes, type)}-${server || "node"}`,
      type,
      server,
      serverPort: port,
      detour: valueToText(pick(proxy, ["dialer-proxy", "dialerProxy", "detour"])),
      domainStrategy: mihomoIpVersionStrategies[valueToText(pick(proxy, ["ip-version", "ipVersion"])).toLowerCase()] || "",
      tlsEnabled,
      serverName: valueToText(pick(proxy, ["servername", "sni", "server-name"])) || valueToText(pick(realityOpts, ["server-name", "serverName"])),
      tlsInsecure: toBoolean(pick(proxy, ["skip-cert-verify", "skipCertVerify", "allow-insecure"])),
      utlsFingerprint: normalizeUtlsFingerprint(valueToText(pick(proxy, ["client-fingerprint", "fingerprint"]))),
      alpn: arrayToText(pick(proxy, ["alpn"])),
      transportType: network,
      path: valueToText(pick(wsOpts, ["path"])) || valueToText(pick(httpOpts, ["path"])),
      host: valueToText(pick(proxy, ["host"])) || valueToText(pick(wsHeaders, ["Host", "host"])) || arrayToText(pick(httpOpts, ["host"])) || valueToText(pick(httpHeaders, ["Host", "host"])),
      serviceName: valueToText(pick(grpcOpts, ["grpc-service-name", "service-name", "serviceName"])),
      source: source || "mihomo yaml",
      realityEnabled: Object.keys(realityOpts).length > 0,
      realityPublicKey: valueToText(pick(realityOpts, ["public-key", "publicKey"])),
      realityShortId: valueToText(pick(realityOpts, ["short-id", "shortId"])),
    });

    if (type === "shadowsocks") {
      node.method = valueToText(pick(proxy, ["cipher", "method"])) || "aes-128-gcm";
      node.password = valueToText(pick(proxy, ["password"]));
      node.tlsEnabled = false;
    } else if (type === "vmess") {
      node.uuid = valueToText(pick(proxy, ["uuid"]));
      node.security = valueToText(pick(proxy, ["cipher", "security"])) || "auto";
      node.alterId = Number(pick(proxy, ["alterId", "alter-id", "alter_id"])) || 0;
    } else if (type === "vless") {
      node.uuid = valueToText(pick(proxy, ["uuid"]));
      node.flow = normalizeVlessFlow(valueToText(pick(proxy, ["flow"])));
      node.packetEncoding = valueToText(pick(proxy, ["packet-encoding", "packetEncoding"])) || "xudp";
    } else if (type === "trojan" || type === "hysteria2" || type === "anytls") {
      node.password = valueToText(pick(proxy, ["password"]));
    } else if (type === "mieru") {
      node.username = valueToText(pick(proxy, ["username", "user"]));
      node.password = valueToText(pick(proxy, ["password", "pass"]));
    } else if (type === "tuic") {
      node.uuid = valueToText(pick(proxy, ["uuid"]));
      node.password = valueToText(pick(proxy, ["password"]));
      node.congestionControl = valueToText(pick(proxy, ["congestion-controller", "congestion-control", "congestionControl"])) || "bbr";
    } else if (type === "socks" || type === "http") {
      node.username = valueToText(pick(proxy, ["username", "user"]));
      node.password = valueToText(pick(proxy, ["password", "pass"]));
    }

    return node.server ? node : null;
  }

  function normalizeMihomoProxyType(type) {
    const value = String(type || "").toLowerCase();
    const map = {
      ss: "shadowsocks",
      shadowsocks: "shadowsocks",
      vmess: "vmess",
      vless: "vless",
      trojan: "trojan",
      hysteria2: "hysteria2",
      hy2: "hysteria2",
      tuic: "tuic",
      socks: "socks",
      socks5: "socks",
      http: "http",
      anytls: "anytls",
      mieru: "mieru",
    };
    return map[value] || "";
  }

  function defaultMihomoPort(type, tlsEnabled) {
    if (tlsEnabled || protocolRequiresTls(type)) return 443;
    return type === "http" ? 80 : 443;
  }

  function normalizeUtlsFingerprint(value) {
    const fingerprint = String(value || "").trim().toLowerCase();
    return validUtlsFingerprints.has(fingerprint) ? fingerprint : "";
  }

  function isValidUtlsFingerprint(value) {
    return validUtlsFingerprints.has(String(value || "").trim().toLowerCase());
  }

  function pick(object, keys) {
    if (!object) return undefined;
    for (const key of keys) {
      if (key.includes(".")) {
        const value = key.split(".").reduce((cursor, part) => (cursor && cursor[part] !== undefined ? cursor[part] : undefined), object);
        if (value !== undefined && value !== null && value !== "") return value;
      } else if (object[key] !== undefined && object[key] !== null && object[key] !== "") {
        return object[key];
      }
    }
    return undefined;
  }

  function pickObject(object, keys) {
    const value = pick(object, keys);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }

  function valueToText(value) {
    if (Array.isArray(value)) return value.join(",");
    if (value === undefined || value === null) return "";
    return String(value);
  }

  function toBoolean(value) {
    if (typeof value === "boolean") return value;
    return ["true", "1", "yes", "on"].includes(String(value || "").toLowerCase());
  }

  function parseShareLink(line, source) {
    const value = line.trim();
    if (/^ss:\/\//i.test(value)) return parseShadowsocksUrl(value, source);
    if (/^vmess:\/\//i.test(value)) return parseVmessUrl(value, source);
    if (/^vless:\/\//i.test(value)) return parseStandardUrl(value, "vless", source);
    if (/^trojan:\/\//i.test(value)) return parseStandardUrl(value, "trojan", source);
    if (/^(hysteria2|hy2):\/\//i.test(value)) return parseStandardUrl(value.replace(/^hy2:\/\//i, "hysteria2://"), "hysteria2", source);
    if (/^anytls:\/\//i.test(value)) return parseStandardUrl(value, "anytls", source);
    if (/^tuic:\/\//i.test(value)) return parseTuicUrl(value, source);
    if (/^(socks|socks5):\/\//i.test(value)) return parseStandardUrl(value.replace(/^socks5:\/\//i, "socks://"), "socks", source);
    if (/^http:\/\//i.test(value)) return parseStandardUrl(value, "http", source);
    return null;
  }

  function parseShadowsocksUrl(link, source) {
    try {
      const withoutScheme = link.replace(/^ss:\/\//i, "");
      const [bodyWithQuery, hash = ""] = withoutScheme.split("#");
      const tag = decodeURIComponent(hash || "Shadowsocks");
      const [body] = bodyWithQuery.split("?");
      let userInfo = "";
      let hostPort = "";

      if (body.includes("@")) {
        const atIndex = body.lastIndexOf("@");
        userInfo = body.slice(0, atIndex);
        hostPort = body.slice(atIndex + 1);
        if (!userInfo.includes(":")) {
          userInfo = safeAtob(userInfo) || userInfo;
        }
      } else {
        const decoded = safeAtob(body);
        if (!decoded || !decoded.includes("@")) return null;
        const atIndex = decoded.lastIndexOf("@");
        userInfo = decoded.slice(0, atIndex);
        hostPort = decoded.slice(atIndex + 1);
      }

      const [method, password] = userInfo.split(/:(.*)/).filter((item) => item !== undefined);
      const { host, port } = parseHostPort(hostPort);
      return createNode({
        tag,
        type: "shadowsocks",
        server: host,
        serverPort: port,
        method: decodeURIComponent(method || "aes-128-gcm"),
        password: decodeURIComponent(password || ""),
        tlsEnabled: false,
        source,
      });
    } catch (error) {
      return null;
    }
  }

  function parseVmessUrl(link, source) {
    try {
      const encoded = link.replace(/^vmess:\/\//i, "");
      const data = JSON.parse(safeAtob(encoded));
      const node = createNode({
        tag: data.ps || data.remark || "VMess",
        type: "vmess",
        server: data.add || data.server || "",
        serverPort: Number(data.port) || 443,
        uuid: data.id || data.uuid || "",
        security: data.scy || data.security || "auto",
        alterId: Number(data.aid) || 0,
        transportType: normalizeTransportType(data.net || data.type || "tcp"),
        path: data.path || "",
        host: data.host || "",
        tlsEnabled: Boolean(data.tls && data.tls !== "none"),
        serverName: data.sni || data.serverName || data.host || "",
        tlsInsecure: data.allowInsecure === "1",
        source,
      });
      return node;
    } catch (error) {
      return null;
    }
  }

  function parseStandardUrl(link, type, source) {
    try {
      const url = new URL(link);
      const params = url.searchParams;
      const node = createNode({
        tag: decodeURIComponent(url.hash.replace(/^#/, "")) || labelFor(outboundTypes, type),
        type,
        server: url.hostname,
        serverPort: Number(url.port) || defaultPortFor(type, params),
        uuid: type === "vless" ? decodeURIComponent(url.username || "") : "",
        password: ["trojan", "hysteria2", "anytls"].includes(type) ? decodeURIComponent(url.username || url.password || "") : decodeURIComponent(url.password || ""),
        username: type === "socks" || type === "http" ? decodeURIComponent(url.username || "") : "",
        transportType: normalizeTransportType(params.get("type") || params.get("transport") || "tcp"),
        path: params.get("path") || "",
        host: params.get("host") || "",
        serviceName: params.get("serviceName") || params.get("service_name") || "",
        tlsEnabled: isTlsEnabled(params, type),
        serverName: params.get("sni") || params.get("serverName") || params.get("peer") || "",
        tlsInsecure: ["1", "true"].includes((params.get("insecure") || params.get("allowInsecure") || "").toLowerCase()),
        utlsFingerprint: normalizeUtlsFingerprint(params.get("fp") || params.get("fingerprint")) || "chrome",
        flow: normalizeVlessFlow(params.get("flow")),
        packetEncoding: params.get("packetEncoding") || params.get("packet_encoding") || "xudp",
        alpn: params.get("alpn") || "",
        realityEnabled: (params.get("security") || "").toLowerCase() === "reality",
        realityPublicKey: params.get("pbk") || params.get("publicKey") || params.get("public_key") || "",
        realityShortId: params.get("sid") || params.get("shortId") || params.get("short_id") || "",
        source,
      });
      return node;
    } catch (error) {
      return null;
    }
  }

  function parseTuicUrl(link, source) {
    try {
      const url = new URL(link);
      const params = url.searchParams;
      const [uuid, password] = decodeURIComponent(url.username || "").split(/:(.*)/).filter((item) => item !== undefined);
      return createNode({
        tag: decodeURIComponent(url.hash.replace(/^#/, "")) || "TUIC",
        type: "tuic",
        server: url.hostname,
        serverPort: Number(url.port) || 443,
        uuid: uuid || "",
        password: password || decodeURIComponent(url.password || ""),
        congestionControl: params.get("congestion_control") || params.get("congestionControl") || "bbr",
        tlsEnabled: true,
        serverName: params.get("sni") || "",
        tlsInsecure: ["1", "true"].includes((params.get("insecure") || "").toLowerCase()),
        source,
      });
    } catch (error) {
      return null;
    }
  }

  function outboundToNode(outbound) {
    if (!outbound || !outboundTypes.some((item) => item.value === outbound.type)) return null;
    return createNode({
      tag: outbound.tag || outbound.type,
      type: outbound.type,
      server: outbound.server || "",
      serverPort: outbound.server_port || outbound.serverPort || 443,
      detour: outbound.detour || "",
      domainStrategy: normalizeNodeDomainStrategy(outbound.domain_resolver?.strategy || outbound.domain_strategy),
      domainResolver: typeof outbound.domain_resolver === "string" ? outbound.domain_resolver : outbound.domain_resolver?.server || "",
      uuid: outbound.uuid || "",
      password: outbound.password || "",
      method: outbound.method || "2022-blake3-aes-128-gcm",
      security: outbound.security || "auto",
      alterId: outbound.alter_id || 0,
      flow: outbound.flow || "",
      packetEncoding: outbound.packet_encoding || "xudp",
      congestionControl: outbound.congestion_control || "bbr",
      shadowtlsVersion: normalizeShadowTlsVersion(outbound.version),
      username: outbound.username || "",
      transportType: outbound.transport?.type || "tcp",
      path: outbound.transport?.path || "",
      host: outbound.transport?.headers?.Host || arrayToText(outbound.transport?.host) || "",
      serviceName: outbound.transport?.service_name || "",
      tlsEnabled: Boolean(outbound.tls?.enabled || outbound.tls),
      serverName: outbound.tls?.server_name || "",
      tlsInsecure: Boolean(outbound.tls?.insecure),
      utlsFingerprint: outbound.tls?.utls?.enabled === false ? "" : outbound.tls?.utls?.fingerprint || (outbound.tls?.utls?.enabled ? "chrome" : ""),
      alpn: arrayToText(outbound.tls?.alpn),
      realityEnabled: Boolean(outbound.tls?.reality?.enabled),
      realityPublicKey: outbound.tls?.reality?.public_key || "",
      realityShortId: outbound.tls?.reality?.short_id || "",
      multiplexEnabled: Boolean(outbound.multiplex?.enabled),
      multiplexProtocol: outbound.multiplex?.protocol || "smux",
      multiplexMaxConnections: outbound.multiplex?.max_connections || 4,
      source: "sing-box config",
    });
  }

  function saveSubscriptionFromInputs() {
    const nameInput = document.getElementById("subscriptionNameInput");
    const urlInput = document.getElementById("subscriptionUrlInput");
    const url = urlInput?.value.trim();
    if (!url) {
      showToast("请输入订阅 URL");
      return;
    }

    state.subscriptions.push({
      id: uid("sub"),
      name: nameInput?.value.trim() || "订阅",
      url,
      createdAt: new Date().toISOString(),
    });

    if (nameInput) nameInput.value = "";
    if (urlInput) urlInput.value = "";
    render();
    showToast("订阅已保存");
  }

  function focusSubscriptionInputs() {
    document.getElementById("subscriptionNameInput")?.focus();
  }

  function fetchSubscriptionFromInputs() {
    const url = document.getElementById("subscriptionUrlInput")?.value.trim();
    if (!url) {
      showToast("请输入订阅 URL");
      return;
    }
    let sub = state.subscriptions.find((item) => item.url === url);
    if (!sub) {
      sub = {
        id: uid("sub"),
        name: document.getElementById("subscriptionNameInput")?.value.trim() || "订阅",
        url,
        createdAt: new Date().toISOString(),
      };
      state.subscriptions.push(sub);
      render();
    }
    return fetchSubscription(sub);
  }

  function fetchSubscriptionById(id) {
    const sub = state.subscriptions.find((item) => item.id === id);
    if (!sub) return;
    return fetchSubscription(sub);
  }

  const fetchingSubscriptions = new Set();

  function subscriptionFetchUrl(url) {
    const proxy = String(state.subscriptionProxy || "").trim();
    if (!proxy) return url;
    const encoded = encodeURIComponent(url);
    if (proxy.includes("{url}")) return proxy.split("{url}").join(encoded);
    const separator = !proxy.includes("?") ? "?" : /[?&]$/.test(proxy) ? "" : "&";
    return `${proxy}${separator}url=${encoded}`;
  }

  // Fetch one subscription and merge it into its folder. Never throws.
  async function refreshSubscription(sub) {
    const result = { name: sub.name || "订阅", ok: false, error: "", total: 0, diff: null };
    if (fetchingSubscriptions.has(sub.id)) {
      result.error = "正在抓取中";
      return result;
    }
    fetchingSubscriptions.add(sub.id);
    // Sub-Store runs locally, so a remote CORS proxy could not reach it anyway.
    // Embedded in the desktop client, fetches are native: no CORS, no proxy.
    const proxied = !embedHost && sub.source !== "substore" && Boolean(String(state.subscriptionProxy || "").trim());
    try {
      let response;
      try {
        response = await appFetch(proxied ? subscriptionFetchUrl(sub.url) : sub.url, {
          headers: {
            Accept: "text/plain, application/json;q=0.9, */*;q=0.8",
          },
        });
      } catch (error) {
        throw new Error(sub.source === "substore"
          ? `无法连接 Sub-Store（${error.message}），请确认容器在运行且 SUB_STORE_CORS_ALLOWED_ORIGINS 包含当前页面来源`
          : proxied
            ? `无法连接订阅代理（${error.message}），请检查代理地址与 ALLOWED_ORIGINS`
            : `${error.message}，多半是订阅服务器不允许浏览器跨域（CORS），可配置自建订阅代理`);
      }
      if (!response.ok) {
        const detail = proxied || sub.source === "substore" ? (await response.text().catch(() => "")).trim().slice(0, 120) : "";
        throw new Error(`${response.status} ${response.statusText}${detail ? ` ${detail}` : ""}`.trim());
      }
      const text = await response.text();
      if (!state.subscriptions.includes(sub)) throw new Error("订阅已被删除");
      const imported = importText(text, sub.source === "substore" ? `Sub-Store/${sub.name}` : sub.url, sub);
      Object.assign(result, { ok: true, total: imported.added, diff: imported.diff });
    } catch (error) {
      result.error = error.message;
    } finally {
      fetchingSubscriptions.delete(sub.id);
    }
    return result;
  }

  function syncSummary(results) {
    const ok = results.filter((item) => item.ok);
    const count = (key) => ok.reduce((sum, item) => sum + item.diff[key].length, 0);
    const parts = [`新增 ${count("added")}`, `更新 ${count("changed")}`, `删除 ${count("removed")}`];
    const failed = results.length - ok.length;
    return `${parts.join("，")}${failed ? `，${failed} 个失败` : ""}${count("added") ? "；新节点请在订阅页分配到分流组" : ""}`;
  }

  async function fetchSubscription(sub) {
    showToast(sub.source === "substore" ? "正在从 Sub-Store 拉取" : state.subscriptionProxy?.trim() ? "正在通过订阅代理抓取" : "正在抓取订阅");
    const result = await refreshSubscription(sub);
    if (!result.ok) {
      if (result.error === "正在抓取中") showToast("该订阅正在抓取，请稍候");
      else showToast(`抓取失败：${result.error}。可复制订阅内容后粘贴导入。`);
      return;
    }
    lastSyncReport = { at: new Date().toISOString(), results: [result] };
    render();
    showToast(`「${sub.name}」已更新，共 ${result.total} 个节点：${syncSummary([result])}`);
  }

  async function updateAllSubscriptions() {
    if (!state.subscriptions.length) {
      showToast("还没有订阅");
      return;
    }
    showToast(`正在更新 ${state.subscriptions.length} 个订阅`);
    const results = [];
    for (const sub of [...state.subscriptions]) results.push(await refreshSubscription(sub));
    lastSyncReport = { at: new Date().toISOString(), results };
    render();
    showToast(`订阅更新完成：${syncSummary(results)}`);
  }

  function subStoreBase() {
    let value = String(state.subStoreBackend || "").trim();
    // Sub-Store's "copy" button gives the frontend link http://host/?api=<encoded backend>.
    try {
      const api = new URL(value).searchParams.get("api");
      if (api) value = api.trim();
    } catch (error) {
      // Not a full URL; use it as typed.
    }
    return value.replace(/\/+$/, "");
  }

  function subStoreDownloadUrl(item) {
    return `${subStoreBase()}/download/${item.kind === "collection" ? "collection/" : ""}${encodeURIComponent(item.name)}/sing-box`;
  }

  async function loadSubStoreCatalog() {
    const base = subStoreBase();
    if (!base) {
      showToast("请先填写 Sub-Store 后端地址");
      return;
    }
    const read = async (path) => {
      const response = await appFetch(`${base}${path}`);
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`.trim());
      const body = await response.json();
      return Array.isArray(body?.data) ? body.data : [];
    };
    try {
      const [subs, collections] = await Promise.all([read("/api/subs"), read("/api/collections")]);
      const toItem = (kind) => (item) => ({ kind, name: item.name, displayName: item.displayName || item["display-name"] || item.name });
      subStoreCatalog = [...subs.map(toItem("sub")), ...collections.map(toItem("collection"))].filter((item) => item.name);
      render();
      showToast(`读取到 ${subs.length} 个单条订阅、${collections.length} 个组合订阅`);
    } catch (error) {
      showToast(`读取 Sub-Store 失败：${error.message}。请确认后端地址包含路径前缀，且 SUB_STORE_CORS_ALLOWED_ORIGINS 包含当前页面来源（直接打开 index.html 时为 null）`);
    }
  }

  function addSubStoreSubscriptions(items) {
    let added = 0;
    const converted = [];
    for (const item of items) {
      const url = subStoreDownloadUrl(item);
      if (state.subscriptions.some((sub) => sub.url === url)) continue;
      // A same-name direct subscription is the one Sub-Store now fetches for us: switch it over so it keeps its folder.
      const direct = state.subscriptions.find((sub) => sub.source !== "substore" && sub.name.trim() === String(item.displayName || "").trim());
      if (direct) {
        Object.assign(direct, { url, source: "substore" });
        converted.push(direct.name);
        continue;
      }
      state.subscriptions.push({ id: uid("sub"), name: item.displayName, url, source: "substore", createdAt: new Date().toISOString() });
      added += 1;
    }
    render();
    const parts = [
      added ? `已添加 ${added} 个 Sub-Store 订阅` : "",
      converted.length ? `已将同名订阅「${converted.join("」「")}」改为从 Sub-Store 拉取（沿用原文件夹）` : "",
    ].filter(Boolean);
    showToast(parts.length ? `${parts.join("；")}，点「全部更新」拉取节点` : "这些订阅已经添加过了");
  }

  function pendingAssignNodes() {
    return state.nodes.filter((node) => node.pendingAssign);
  }

  function checkedPendingNodeIds() {
    return Array.from(document.querySelectorAll("[data-pending-node]:checked")).map((input) => input.dataset.pendingNode);
  }

  // Switch to the groups page and open a new group, pre-filled with the ticked pending nodes.
  function newGroupForPendingNodes() {
    const ids = new Set(checkedPendingNodeIds());
    const members = state.nodes.filter((node) => ids.has(node.id)).map((node) => node.tag);
    state.ui.currentView = "groups";
    render();
    if (typeof window.scrollTo === "function") window.scrollTo(0, 0);
    openGroupDialog(null, members.length ? { members } : undefined);
  }

  function assignNodesToGroup(ids, groupId) {
    const idSet = new Set(ids);
    const group = state.groups.find((item) => item.id === groupId);
    if (!group) return 0;
    const nodes = state.nodes.filter((node) => idSet.has(node.id));
    group.members = unique([...group.members, ...nodes.map((node) => node.tag)]);
    for (const node of nodes) delete node.pendingAssign;
    return nodes.length;
  }

  function assignPendingNodes() {
    const ids = checkedPendingNodeIds();
    const group = state.groups.find((item) => item.id === valueOf("pendingGroupSelect"));
    if (!ids.length || !group) {
      showToast(ids.length ? "请选择分流组" : "请先勾选节点");
      return;
    }
    const count = assignNodesToGroup(ids, group.id);
    render();
    showToast(`已把 ${count} 个节点加入 ${group.tag}`);
  }

  function dismissPendingNodes() {
    const ids = new Set(checkedPendingNodeIds());
    if (!ids.size) {
      showToast("请先勾选节点");
      return;
    }
    for (const node of state.nodes) if (ids.has(node.id)) delete node.pendingAssign;
    render();
    showToast(`已忽略 ${ids.size} 个节点`);
  }

  function togglePendingNodes() {
    const inputs = Array.from(document.querySelectorAll("[data-pending-node]"));
    const next = inputs.some((input) => !input.checked);
    for (const input of inputs) input.checked = next;
  }

  function copySubscriptionUrl(id) {
    const sub = state.subscriptions.find((item) => item.id === id);
    if (!sub) return;
    copyText(sub.url).then(() => showToast("订阅 URL 已复制"));
  }

  function applyTemplate(template) {
    if (template === "minimal") {
      state.settings.enableTun = false;
      state.settings.fakeIp = false;
      state.settings.dnsHijack = false;
      state.settings.enableClashApi = false;
      state.settings.finalOutbound = "PROXY";
    } else if (template === "tun") {
      state.settings.enableTun = true;
      state.settings.enableMixed = true;
      state.settings.fakeIp = true;
      state.settings.dnsHijack = true;
      state.settings.autoRoute = true;
      state.settings.strictRoute = true;
      state.settings.finalOutbound = "PROXY";
    } else {
      const defaults = createDefaultState();
      state.settings = { ...state.settings, ...defaults.settings };
      state.groups = defaults.groups;
      state.ruleSets = defaults.ruleSets;
      state.rules = defaults.rules;
    }

    ensureDefaultGroups();
    render();
    showToast("模板已应用");
  }

  function applyDnsPreset(id, askForConfirmation = false) {
    const builtin = DNS_PRESETS[id];
    const custom = state.savedDnsPresets.find((item) => item.id === id);
    const preset = builtin || custom;
    if (!preset) return;
    if (askForConfirmation && !confirm(`应用“${preset.name}”预设？DNS、规则集和路由联动设置会被更新，节点与普通路由规则会保留。`)) return;

    if (builtin) {
      const ruleSetTags = ensureDnsPresetRuleSets("DNS-PROXY");
      state.settings = {
        ...state.settings,
        ...preset.settings,
        dnsLocalRuleSets: [ruleSetTags.private, ruleSetTags.cn].filter(Boolean).join(", "),
        dnsRejectRuleSets: [ruleSetTags.ads, ruleSetTags.doh, ruleSetTags.httpdns].filter(Boolean).join(", "),
        dnsBypassRuleSets: [ruleSetTags.doh, ruleSetTags.httpdns].filter(Boolean).join(", "),
        blockWebRtc: preset.settings.stunMode === "reject",
      };
    } else {
      mergeDnsPresetRuleSets(preset.ruleSets);
      state.settings = {
        ...state.settings,
        ...clone(preset.settings),
        blockWebRtc: preset.settings.stunMode === "reject",
      };
    }

    if (dnsPresetNeedsProxyGroup(preset.settings, builtin ? builtinDnsPresetRuleSets() : preset.ruleSets)) ensureDnsProxyGroup();
    state = normalizeState(state);
    render();
    showToast(`已应用 ${preset.name} 预设`);
  }

  function saveCurrentDnsPresetFromInputs() {
    const nameInput = document.getElementById("dnsPresetNameInput");
    const descriptionInput = document.getElementById("dnsPresetDescriptionInput");
    const preset = saveCurrentDnsPreset(nameInput?.value.trim(), descriptionInput?.value.trim());
    if (nameInput) nameInput.value = "";
    if (descriptionInput) descriptionInput.value = "";
    render();
    showToast(`DNS 预设“${preset.name}”已保存`);
  }

  function saveCurrentDnsPreset(name, description = "") {
    const preset = normalizeDnsPreset({
      id: uid("dns-preset"),
      name: name || `DNS 预设 ${state.savedDnsPresets.length + 1}`,
      description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      settings: captureDnsPresetSettings(),
      ruleSets: captureDnsPresetRuleSets(),
    });
    state.savedDnsPresets.unshift(preset);
    return preset;
  }

  function captureDnsPresetSettings() {
    const settings = {};
    for (const key of DNS_PRESET_SETTING_KEYS) {
      if (Object.prototype.hasOwnProperty.call(state.settings, key)) settings[key] = clone(state.settings[key]);
    }
    return settings;
  }

  function captureDnsPresetRuleSets(settings = state.settings) {
    const tags = new Set();
    for (const key of DNS_PRESET_RULESET_SETTING_KEYS) {
      splitList(settings[key]).forEach((tag) => tags.add(tag));
    }
    return state.ruleSets
      .filter((ruleSet) => tags.has(ruleSet.tag))
      .map((ruleSet) => serializeDnsPresetRuleSet(ruleSet));
  }

  function serializeDnsPresetRuleSet(ruleSet) {
    return {
      tag: ruleSet.tag,
      type: ruleSet.type || "remote",
      format: ruleSet.format || "binary",
      url: ruleSet.url || "",
      path: ruleSet.path || "",
      downloadDetour: ruleSet.downloadDetour || "DIRECT",
      updateInterval: ruleSet.updateInterval || "1d",
      inlineRules: ruleSet.inlineRules || "",
      enabled: ruleSet.enabled !== false,
    };
  }

  function mergeDnsPresetRuleSets(ruleSets) {
    for (const descriptor of ruleSets || []) {
      const existing = state.ruleSets.find((ruleSet) => ruleSet.tag === descriptor.tag);
      if (existing) {
        existing.enabled = true;
        if (existing.type === "remote" && descriptor.downloadDetour) {
          existing.downloadDetour = descriptor.downloadDetour;
        }
        continue;
      }
      state.ruleSets.push(normalizeRuleSet({
        id: uid("ruleset"),
        ...descriptor,
      }));
    }
  }

  function dnsPresetNeedsProxyGroup(settings, ruleSets = []) {
    return [settings.dnsRemoteDetour, settings.dnsBackupDetour, settings.stunDetour].includes("DNS-PROXY")
      || ruleSets.some((ruleSet) => ruleSet.downloadDetour === "DNS-PROXY");
  }

  function exportDnsPreset(id) {
    const portable = portableDnsPreset(id);
    if (!portable) return;
    downloadJson(
      `${safeFileName(portable.name || "dns-preset")}.dns-preset.json`,
      {
        schema: DNS_PRESET_SCHEMA,
        version: DNS_PRESET_VERSION,
        exportedAt: new Date().toISOString(),
        preset: portable,
      },
      "DNS 预设已导出"
    );
  }

  function exportAllDnsPresets() {
    if (!state.savedDnsPresets.length) {
      showToast("还没有自定义 DNS 预设");
      return;
    }
    downloadJson(
      "singbox-dns-presets.json",
      {
        schema: DNS_PRESET_SCHEMA,
        version: DNS_PRESET_VERSION,
        exportedAt: new Date().toISOString(),
        presets: state.savedDnsPresets.map((preset) => clone(preset)),
      },
      `已导出 ${state.savedDnsPresets.length} 个 DNS 预设`
    );
  }

  function portableDnsPreset(id) {
    const custom = state.savedDnsPresets.find((item) => item.id === id);
    if (custom) return clone(custom);
    const builtin = DNS_PRESETS[id];
    if (!builtin) return null;
    return {
      id: `builtin-${id}`,
      name: builtin.name,
      description: builtin.description,
      source: "custom",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      settings: clone(builtin.settings),
      ruleSets: builtinDnsPresetRuleSets(),
    };
  }

  function builtinDnsPresetRuleSets() {
    return DNS_PRESET_RULESETS.map((spec) => {
      const entry = findRulesetHubEntry(spec.type, spec.name) || { ...spec, count: 0 };
      return {
        tag: hubRulesetTag(entry, "binary"),
        type: "remote",
        format: "binary",
        url: hubRulesetUrl(entry, "binary"),
        downloadDetour: "DNS-PROXY",
        updateInterval: "1d",
        enabled: true,
      };
    });
  }

  function importDnsPresetPayload(payload) {
    if (!payload || typeof payload !== "object") throw new Error("文件内容不是有效 JSON 对象");
    if (payload.schema && payload.schema !== DNS_PRESET_SCHEMA) throw new Error("不是 sing-box DNS 预设文件");
    if (Number(payload.version || DNS_PRESET_VERSION) > DNS_PRESET_VERSION) throw new Error("预设版本高于当前支持版本");

    const items = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.presets)
        ? payload.presets
        : payload.preset
          ? [payload.preset]
          : payload.settings
            ? [payload]
            : [];
    if (!items.length) throw new Error("文件中没有 DNS 预设");

    let added = 0;
    let updated = 0;
    for (const item of items) {
      let preset = normalizeDnsPreset(item);
      if (!preset) continue;
      if (preset.id.startsWith("builtin-") || Object.prototype.hasOwnProperty.call(DNS_PRESETS, preset.id)) {
        preset = normalizeDnsPreset(preset, { forceNewId: true });
      }
      const index = state.savedDnsPresets.findIndex((entry) => entry.id === preset.id);
      if (index === -1) {
        state.savedDnsPresets.unshift(preset);
        added += 1;
      } else {
        state.savedDnsPresets[index] = preset;
        updated += 1;
      }
    }
    if (!added && !updated) throw new Error("没有可导入的有效 DNS 预设");
    return { added, updated };
  }

  async function handleDnsPresetFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const result = importDnsPresetPayload(JSON.parse(await file.text()));
      render();
      showToast(`DNS 预设导入完成：新增 ${result.added}，更新 ${result.updated}`);
    } catch (error) {
      showToast(`DNS 预设导入失败：${error.message}`);
    }
  }

  function deleteDnsPreset(id) {
    const preset = state.savedDnsPresets.find((item) => item.id === id);
    if (!preset) return;
    if (!confirm(`删除 DNS 预设“${preset.name}”？`)) return;
    state.savedDnsPresets = state.savedDnsPresets.filter((item) => item.id !== id);
    render();
    showToast("DNS 预设已删除");
  }

  function clearDnsPresetSearch() {
    state.ui.dnsPresetKeyword = "";
    state.ui.dnsPresetSource = "all";
    render();
  }

  function ensureDnsPresetRuleSets(downloadDetour = "DIRECT") {
    const tags = {};
    for (const spec of DNS_PRESET_RULESETS) {
      const entry = findRulesetHubEntry(spec.type, spec.name) || { ...spec, count: 0 };
      const ruleSet = ensureHubRuleset(entry, "binary");
      ruleSet.enabled = true;
      if (ruleSet.type === "remote") ruleSet.downloadDetour = downloadDetour;
      if (spec.name === "private") tags.private = ruleSet.tag;
      if (spec.name === "cn") tags.cn = ruleSet.tag;
      if (spec.name === "category-ads-all") tags.ads = ruleSet.tag;
      if (spec.name === "category-doh") tags.doh = ruleSet.tag;
      if (spec.name === "category-httpdns-cn") tags.httpdns = ruleSet.tag;
    }
    return tags;
  }

  function ensureDnsProxyGroup() {
    let group = state.groups.find((item) => item.tag === "DNS-PROXY");
    const firstNode = state.nodes.find((node) => !isTransportOnlyNode(node))?.tag || "";
    if (!group) {
      group = createGroup({
        tag: "DNS-PROXY",
        type: "selector",
        includeAllNodes: true,
        members: [],
        default: firstNode,
        interruptExistConnections: true,
        allowDirectFallback: false,
        enabled: true,
      });
      state.groups.unshift(group);
      return group;
    }

    group.type = "selector";
    group.includeAllNodes = true;
    group.members = (group.members || []).filter((tag) => outboundIsProxyOnly(tag, new Set([group.tag])));
    group.allowDirectFallback = false;
    group.enabled = true;
    if (!resolveGroupMembers(group).includes(group.default)) group.default = firstNode;
    return group;
  }

  function outboundIsProxyOnly(tag, seen = new Set()) {
    if (!tag || tag === "DIRECT" || seen.has(tag)) return false;
    if (state.nodes.some((node) => node.tag === tag)) return true;
    const group = state.groups.find((item) => item.enabled && item.tag === tag);
    if (!group) return false;
    const members = resolveGroupMembers(group);
    const visited = new Set([...seen, tag]);
    return members.length > 0 && members.every((member) => outboundIsProxyOnly(member, visited));
  }

  function dnsPresetCatalog() {
    const builtin = Object.entries(DNS_PRESETS).map(([id, preset]) => ({
      id,
      source: "builtin",
      ...preset,
    }));
    const custom = [...state.savedDnsPresets]
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))
      .map((preset) => ({ ...preset, source: "custom" }));
    return [...builtin, ...custom];
  }

  function filteredDnsPresets(keywordValue = state.ui.dnsPresetKeyword, sourceValue = state.ui.dnsPresetSource) {
    const keyword = String(keywordValue || "").trim().toLowerCase();
    const source = sourceValue || "all";
    return dnsPresetCatalog().filter((preset) => {
      if (source !== "all" && preset.source !== source) return false;
      if (!keyword) return true;
      const haystack = [
        preset.name,
        preset.description,
        ...(preset.points || []),
        ...dnsPresetTraits(preset.settings),
        ...dnsPresetGeneratedPoints(preset.settings),
      ].join(" ").toLowerCase();
      return haystack.includes(keyword);
    });
  }

  function dnsPresetLibrarySummary() {
    const visible = filteredDnsPresets().length;
    return `显示 ${visible} / ${dnsPresetCatalog().length}，我的预设 ${state.savedDnsPresets.length} 个`;
  }

  function dnsPresetTraits(settings = {}) {
    const stunLabels = { reject: "STUN 拒绝", proxy: "STUN 代理", allow: "STUN 跟随路由" };
    return [
      settings.fakeIp ? "Fake-IP" : "真实 IP",
      stunLabels[settings.stunMode] || "STUN 未指定",
      settings.dnsStrategy || "默认策略",
      "规则集按自身类型",
    ];
  }

  function dnsPresetGeneratedPoints(settings = {}) {
    const finalDns = settings.dnsFinal || "未指定";
    const detour = settings.dnsRemoteDetour || "DIRECT";
    return [
      `默认 DNS：${finalDns}`,
      `远程 DNS 出站：${detour}`,
      settings.blockKnownDnsBypass ? "阻断已知 DoH/HTTPDNS 绕过" : "不阻断已知 DoH/HTTPDNS 绕过",
    ];
  }

  function dnsPresetMatches(presetOrId) {
    const preset = typeof presetOrId === "string"
      ? dnsPresetCatalog().find((item) => item.id === presetOrId)
      : presetOrId;
    if (!preset) return false;
    const keys = preset.source === "custom"
      ? Object.keys(preset.settings || {})
      : ["dnsStrategy", "localDns", "remoteDns", "dnsFinal", "defaultDomainResolver", "fakeIp", "blockKnownDnsBypass", "stunMode", "blockQuic", "failClosed", "dnsRemoveClientSubnet"];
    return keys.every((key) => JSON.stringify(state.settings[key]) === JSON.stringify(preset.settings[key]));
  }

  function saveCurrentConfig() {
    const input = document.getElementById("savedConfigNameInput");
    const name = input?.value.trim() || `${state.meta.name || "sing-box"} 配置`;
    const config = buildConfig();

    state.savedConfigs.unshift({
      id: uid("config"),
      name,
      remark: state.meta.remark || "",
      createdAt: new Date().toISOString(),
      config: clone(config),
      workspace: createWorkspaceSnapshot(true),
    });

    if (input) input.value = "";
    render();
    showToast("配置已保存");
  }

  function applySavedConfig(id) {
    const item = state.savedConfigs.find((entry) => entry.id === id);
    if (!item) return;
    if (!confirm(`载入配置 ${item.name}？当前工坊状态会被覆盖。`)) return;

    if (item.workspace) {
      restoreWorkspaceSnapshot(item.workspace, { includeNodes: true });
    } else if (item.config) {
      restoreGeneratedConfig(item.config, item.name);
    }

    render();
    showToast("配置已载入");
  }

  function copySavedConfig(id) {
    const item = state.savedConfigs.find((entry) => entry.id === id);
    if (!item?.config) return;
    copyText(JSON.stringify(item.config, null, 2)).then(() => showToast("配置 JSON 已复制"));
  }

  function downloadSavedConfig(id) {
    const item = state.savedConfigs.find((entry) => entry.id === id);
    if (!item?.config) return;
    downloadJson(`${safeFileName(item.name || "config")}.json`, item.config);
  }

  function saveCurrentTemplate() {
    const input = document.getElementById("savedTemplateNameInput");
    const name = input?.value.trim() || `${state.meta.name || "sing-box"} 模板`;

    state.savedTemplates.unshift({
      id: uid("template"),
      name,
      remark: state.meta.remark || "",
      createdAt: new Date().toISOString(),
      snapshot: createWorkspaceSnapshot(false),
    });

    if (input) input.value = "";
    render();
    showToast("模板已保存");
  }

  function applySavedTemplate(id) {
    const item = state.savedTemplates.find((entry) => entry.id === id);
    if (!item?.snapshot) return;
    if (!confirm(`应用模板 ${item.name}？节点和订阅会保留，规则、分组和设置会被替换。`)) return;

    restoreWorkspaceSnapshot(item.snapshot, { includeNodes: false });
    render();
    showToast("模板已应用");
  }

  function deleteSavedItem(collection, id, label) {
    const items = state[collection];
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    if (!confirm(`删除${label} ${item.name}？`)) return;
    state[collection] = items.filter((entry) => entry.id !== id);
    render();
  }

  function restoreGeneratedConfig(config, name) {
    state.meta.name = name || state.meta.name;
    state.nodes = (config.outbounds || []).map(outboundToNode).filter(Boolean).map((node) => ({ ...normalizeNode(node), folderId: "" }));
    state.nodeFolders = [];
    state.ruleSets = (config.route?.rule_set || []).map((ruleSet) => normalizeRuleSet({
      tag: ruleSet.tag,
      type: ruleSet.type || "remote",
      format: ruleSet.format || "binary",
      url: ruleSet.url || "",
      path: ruleSet.path || "",
      downloadDetour: ruleSet.download_detour || "DIRECT",
      updateInterval: ruleSet.update_interval || "1d",
      inlineRules: ruleSet.rules ? JSON.stringify(ruleSet.rules, null, 2) : "",
      enabled: true,
    }));
    state.ui.selectedNodeIds = [];
    state.ui.nodeFolderFilter = ALL_NODES_FOLDER;
    ensureDefaultGroups();
  }

  function ensureDefaultGroups() {
    const tags = new Set(state.groups.map((group) => group.tag));
    if (!tags.has("AUTO")) {
      state.groups.unshift(createGroup({ tag: "AUTO", type: "urltest", includeAllNodes: true, members: [], default: "" }));
    }
    if (!tags.has("PROXY")) {
      state.groups.push(createGroup({ tag: "PROXY", type: "selector", includeAllNodes: true, members: ["AUTO", "DIRECT"], default: "AUTO" }));
    }
  }

  function cloneNode(id) {
    const node = state.nodes.find((item) => item.id === id);
    if (!node) return;
    state.nodes.push({
      ...clone(node),
      id: uid("node"),
      tag: uniqueTag(`${node.tag}-copy`),
    });
    render();
    showToast("节点已复制");
  }

  function cloneRuleSet(id) {
    const ruleSet = state.ruleSets.find((item) => item.id === id);
    if (!ruleSet) return;
    state.ruleSets.push({
      ...clone(ruleSet),
      id: uid("ruleset"),
      tag: uniqueRuleSetTag(`${ruleSet.tag}-copy`),
    });
    render();
    showToast("规则集已复制");
  }

  async function updateRulesetHub() {
    const previous = state.rulesetHub;
    try {
      showToast("正在更新规则集中心");
      const response = await fetchRulesetHub();
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const hub = validateRulesetHubPayload(await response.json(), "远程规则集中心数据");
      const updated = setRulesetHub(hub, new Date().toISOString());
      showToast(`规则集中心已更新：${updated.list.length} 项`);
      return updated;
    } catch (error) {
      const previousCount = previous?.list?.length || 0;
      const defaultCount = DEFAULT_RULESET_HUB.list?.length || 0;
      const fallback = previousCount >= defaultCount ? previous : DEFAULT_RULESET_HUB;
      const preserved = normalizeRulesetHub({
        ...fallback,
        updatedAt: fallback.updatedAt || "preloaded",
      });
      state.rulesetHub = preserved;
      state.ui.rulesetHubPage = 1;
      render();

      const message = error?.name === "AbortError" || error?.message === "Failed to fetch"
        ? "浏览器跨域、网络或超时限制"
        : error?.message || "远程服务不可用";
      showToast(`规则集中心已保留当前索引（${message}），可导入 sing-full.json 更新`);
      return preserved;
    }
  }

  async function fetchRulesetHub() {
    if (window.location?.protocol === "file:") {
      throw new Error("本地文件无法跨域更新");
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller && typeof setTimeout === "function"
      ? setTimeout(() => controller.abort(), RULESET_HUB_FETCH_TIMEOUT)
      : null;

    try {
      if (embedHost) return await appFetch(RULESET_HUB_URL);
      return await fetch(RULESET_HUB_URL, {
        cache: "no-store",
        ...(controller ? { signal: controller.signal } : {}),
      });
    } finally {
      if (timer !== null && typeof clearTimeout === "function") clearTimeout(timer);
    }
  }

  function importRulesetHubPayload(payload, sourceName = "规则集中心数据") {
    const hub = validateRulesetHubPayload(payload, sourceName);
    return setRulesetHub(hub, new Date().toISOString());
  }

  function validateRulesetHubPayload(hub, sourceName) {
    if (!hub || typeof hub !== "object" || Array.isArray(hub) || !Array.isArray(hub.list) || !hub.list.length) {
      throw new Error(`${sourceName}缺少有效的 list 数组`);
    }
    return hub;
  }

  function setRulesetHub(hub, updatedAt) {
    state.rulesetHub = normalizeRulesetHub({
      ...hub,
      updatedAt: updatedAt || hub.updatedAt || new Date().toISOString(),
    });
    state.ui.rulesetHubPage = 1;
    render();
    return state.rulesetHub;
  }

  function addHubRulesetFromButton(button, withRouteRule) {
    const added = addHubRuleset(button.dataset.rulesetType, button.dataset.rulesetName, button.dataset.format, withRouteRule);
    if (!added) {
      showToast("规则集中心条目不存在");
      return;
    }
    showToast(added.routeCreated ? "规则集和路由规则已添加" : "规则集已添加");
  }

  function addHubRuleset(type, name, format, withRouteRule) {
    const entry = findRulesetHubEntry(type, name);
    if (!entry) return null;
    const ruleSet = ensureHubRuleset(entry, format === "source" ? "source" : "binary");
    const routeCreated = withRouteRule ? ensureRouteRuleForRuleset(ruleSet, entry) : false;
    render();
    return { ruleSet, routeCreated };
  }

  function findRulesetHubEntry(type, name) {
    const list = state.rulesetHub?.list?.length ? state.rulesetHub.list : DEFAULT_RULESET_HUB.list;
    return list.find((entry) => entry.type === type && entry.name === name);
  }

  function ensureHubRuleset(entry, format) {
    const existing = findHubRuleset(entry, format);
    if (existing) return existing;

    const ruleSet = createRuleSet({
      tag: uniqueRuleSetTag(hubRulesetTag(entry, format)),
      type: "remote",
      format,
      url: hubRulesetUrl(entry, format),
      downloadDetour: "DIRECT",
      updateInterval: "1d",
      enabled: true,
    });

    state.ruleSets.unshift(ruleSet);
    return ruleSet;
  }

  function ensureRouteRuleForRuleset(ruleSet, entry) {
    const exists = state.rules.some((rule) => rule.conditionType === "rule_set" && splitList(rule.conditionValue).includes(ruleSet.tag));
    if (exists) return false;

    state.rules.push(createRule({
      name: `${entry.type}:${entry.name}`,
      enabled: true,
      conditionType: "rule_set",
      conditionValue: ruleSet.tag,
      action: "route",
      outbound: routeOutboundOrFallback(state.settings.finalOutbound || "PROXY"),
    }));

    return true;
  }

  function dedupeNodeTags() {
    const seen = new Set();
    const renames = [];
    for (const node of state.nodes) {
      const previousTag = node.tag;
      let tag = sanitizeTag(node.tag || node.type);
      let next = tag;
      let counter = 2;
      while (seen.has(next)) {
        next = `${tag}-${counter++}`;
      }
      node.tag = next;
      seen.add(next);
      if (previousTag !== next) renames.push([previousTag, next]);
    }
    for (const [previousTag, next] of renames) {
      if (!seen.has(previousTag)) renameNodeReferences(previousTag, next);
    }
    render();
    showToast("节点标签已去重");
  }

  function createNodeFolder() {
    const input = document.getElementById("nodeFolderNameInput");
    const rawName = input?.value.trim();
    if (!rawName) {
      showToast("请输入文件夹名称");
      return;
    }

    const folder = normalizeNodeFolder({
      id: uid("folder"),
      name: uniqueNodeFolderName(rawName),
      createdAt: new Date().toISOString(),
    });

    state.nodeFolders.push(folder);
    state.ui.nodeFolderFilter = folder.id;
    state.ui.selectedNodeIds = [];
    if (input) input.value = "";
    render();
    showToast("文件夹已创建");
  }

  function filterNodeFolder(id) {
    if (!state.nodeFolders.some((folder) => folder.id === id)) return;
    state.ui.nodeFolderFilter = id;
    state.ui.selectedNodeIds = [];
    render();
  }

  function deleteNodeFolder(id) {
    const folder = state.nodeFolders.find((item) => item.id === id);
    if (!folder) return;
    const count = nodeFolderCount(id);
    if (!confirm(`删除文件夹 ${folder.name}？${count ? `其中 ${count} 个节点会移回未分类。` : ""}`)) return;
    removeNodeFolder(id);
    render();
    showToast("文件夹已删除");
  }

  function removeNodeFolder(id) {
    state.nodeFolders = state.nodeFolders.filter((item) => item.id !== id);
    for (const node of state.nodes) {
      if (node.folderId === id) node.folderId = "";
    }
    if (state.ui.nodeFolderFilter === id) state.ui.nodeFolderFilter = ALL_NODES_FOLDER;
    state.ui.selectedNodeIds = getSelectedNodeIds();
  }

  function updateNodeSelectionUi(syncCheckboxes = false) {
    const selectedIds = getSelectedNodeIds();
    const selectedSet = new Set(selectedIds);
    const badge = document.getElementById("selectedNodeCountBadge");
    if (badge) badge.textContent = String(selectedIds.length);
    const hasSelection = selectedIds.length > 0;
    for (const action of ["clear-node-selection", "move-selected-nodes", "delete-selected-nodes"]) {
      const button = document.querySelector(`[data-action="${action}"]`);
      if (button) button.disabled = !hasSelection;
    }
    if (syncCheckboxes) {
      for (const checkbox of document.querySelectorAll("[data-node-select]")) {
        checkbox.checked = selectedSet.has(checkbox.dataset.nodeSelect);
      }
    }
  }

  function selectVisibleNodes() {
    const visibleIds = getVisibleNodes().map((node) => node.id);
    state.ui.selectedNodeIds = unique([...getSelectedNodeIds(), ...visibleIds]);
    updateNodeSelectionUi(true);
    persistState();
  }

  function clearNodeSelection() {
    state.ui.selectedNodeIds = [];
    updateNodeSelectionUi(true);
    persistState();
  }

  function moveSelectedNodes() {
    const ids = getSelectedNodeIds();
    if (!ids.length) {
      showToast("请先选择节点");
      return;
    }

    const targetFolderId = document.getElementById("batchNodeFolderSelect")?.value || "";
    if (targetFolderId && !state.nodeFolders.some((folder) => folder.id === targetFolderId)) {
      showToast("目标文件夹不存在");
      return;
    }

    for (const node of state.nodes) {
      if (ids.includes(node.id)) node.folderId = targetFolderId;
    }

    state.ui.selectedNodeIds = [];
    render();
    showToast(`已迁移 ${ids.length} 个节点`);
  }

  function deleteSelectedNodes() {
    const ids = getSelectedNodeIds();
    if (!ids.length) {
      showToast("请先选择节点");
      return;
    }
    if (!confirm(`删除选中的 ${ids.length} 个节点？`)) return;

    const selected = new Set(ids);
    const removedTags = state.nodes.filter((node) => selected.has(node.id)).map((node) => node.tag);
    state.nodes = state.nodes.filter((node) => !selected.has(node.id));
    state.ui.selectedNodeIds = [];
    const dropped = pruneRemovedOutboundReferences(removedTags);
    render();
    outboundReferenceToast("节点已删除", dropped);
  }

  function setNodeSelected(id, selected) {
    const ids = new Set(getSelectedNodeIds());
    if (selected) {
      ids.add(id);
    } else {
      ids.delete(id);
    }
    state.ui.selectedNodeIds = Array.from(ids);
    updateNodeSelectionUi(false);
    persistState();
  }

  // Group members, group defaults and chain upstreams store node or group tags,
  // so any removal or rename must be mirrored there or the config references a
  // missing outbound. Returns how many references were dropped.
  function pruneRemovedOutboundReferences(previousTags) {
    const currentTags = new Set(state.nodes.map((node) => node.tag));
    const groupTags = new Set(state.groups.map((group) => group.tag));
    const removed = new Set([...previousTags].filter((tag) => tag && !currentTags.has(tag) && !groupTags.has(tag)));
    if (!removed.size) return 0;

    let dropped = 0;
    for (const group of state.groups) {
      const members = group.members.filter((member) => !removed.has(member));
      const memberDropped = group.members.length - members.length;
      dropped += memberDropped;
      group.members = members;
      if (removed.has(group.default)) {
        group.default = "";
        if (!memberDropped) dropped += 1;
      }
    }
    for (const node of state.nodes) {
      if (removed.has(node.detour)) {
        node.detour = "";
        dropped += 1;
      }
    }
    return dropped;
  }

  function renameNodeReferences(previousTag, nextTag) {
    if (!previousTag || previousTag === nextTag) return;
    for (const group of state.groups) {
      group.members = unique(group.members.map((member) => member === previousTag ? nextTag : member));
      if (group.default === previousTag) group.default = nextTag;
    }
    for (const node of state.nodes) {
      if (node.detour === previousTag) node.detour = nextTag;
    }
  }

  function outboundReferenceToast(message, dropped) {
    showToast(dropped ? `${message}，已同步移除 ${dropped} 处分流组/链式引用` : message);
  }

  function deleteById(collection, id) {
    const items = state[collection];
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    const label = item.tag || item.name || item.url || "项目";
    if (!confirm(`删除 ${label}？`)) return;
    state[collection] = items.filter((entry) => entry.id !== id);
    if (collection === "nodes") {
      state.ui.selectedNodeIds = getSelectedNodeIds().filter((nodeId) => nodeId !== id);
      const dropped = pruneRemovedOutboundReferences([item.tag]);
      render();
      outboundReferenceToast("节点已删除", dropped);
      return;
    }
    if (collection === "groups") {
      const dropped = pruneRemovedOutboundReferences([item.tag]);
      render();
      outboundReferenceToast("分流组已删除", dropped);
      return;
    }
    render();
  }

  function moveItem(collection, id, direction) {
    const items = state[collection];
    const index = items.findIndex((item) => item.id === id);
    if (index < 0) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= items.length) return;
    const [item] = items.splice(index, 1);
    items.splice(nextIndex, 0, item);
    render();
  }

  function moveItemToIndex(collection, id, targetIndex) {
    const items = state[collection];
    const index = items.findIndex((item) => item.id === id);
    if (index < 0 || !Number.isInteger(targetIndex) || index === targetIndex) return;

    const [item] = items.splice(index, 1);
    const nextIndex = Math.max(0, Math.min(targetIndex, items.length));
    items.splice(nextIndex, 0, item);
    render();
  }

  function copyConfig() {
    copyText(previewJson).then(() => showToast("配置已复制"));
  }

  function downloadConfig() {
    downloadJson("config.json", JSON.parse(previewJson));
  }

  // Android sing-box uses the platform VPN service. Keep a portable config,
  // but normalize the TUN inbound to the Android-supported system stack and
  // remove desktop-only mixed inbound when TUN is enabled.
  function downloadAndroidConfig() {
    downloadJson("config.android.json", buildAndroidConfig(), "Android 配置已生成");
  }

  function buildAndroidConfig() {
    const config = clone(buildConfig());
    config.inbounds = (config.inbounds || []).map((inbound) => ({ ...inbound }));
    const tun = config.inbounds.find((inbound) => inbound.type === "tun");
    if (tun) {
      if (!targetsSingBox115()) tun.stack = "mixed";
      tun.auto_route = true;
      tun.strict_route = true;
      tun.address = ["172.19.0.1/30", "fdfe:dcba:9876::1/126"];
    }
    config.inbounds = config.inbounds.filter((inbound) => inbound.type !== "mixed" || !tun);
    if (!config.inbounds.some((inbound) => inbound.type === "tun")) {
      config.inbounds.push({ type: "tun", tag: "tun-in", address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"], mtu: 9000, auto_route: true, strict_route: true, ...(targetsSingBox115() ? {} : { stack: "mixed" }) });
    }
    return config;
  }

  // iOS sing-box clients use the Network Extension TUN service. Keep the
  // generated profile within the 1.14+ TUN schema and avoid desktop mixed.
  function downloadIosConfig() {
    downloadJson("config.ios.json", buildIosConfig(), "iOS 配置已生成");
  }

  function buildIosConfig() {
    const config = clone(buildConfig());
    config.inbounds = (config.inbounds || []).map((inbound) => ({ ...inbound }));
    const tun = config.inbounds.find((inbound) => inbound.type === "tun");
    if (tun) {
      if (!targetsSingBox115()) tun.stack = "system";
      tun.auto_route = true;
      tun.strict_route = true;
      tun.address = ["172.19.0.1/30", "fdfe:dcba:9876::1/126"];
      tun.mtu = tun.mtu || 9000;
    }
    config.inbounds = config.inbounds.filter((inbound) => inbound.type !== "mixed" || !tun);
    if (!config.inbounds.some((inbound) => inbound.type === "tun")) {
      config.inbounds.push({ type: "tun", tag: "tun-in", address: ["172.19.0.1/30", "fdfe:dcba:9876::1/126"], mtu: 9000, auto_route: true, strict_route: true, ...(targetsSingBox115() ? {} : { stack: "system" }) });
    }
    return config;
  }

  function exportState() {
    downloadJson("singbox-webconfig-state.json", state);
  }

  function downloadJson(filename, value, successMessage = "") {
    const text = JSON.stringify(value, null, 2);
    if (embedHost && typeof embedHost.saveFile === "function") {
      embedHost
        .saveFile(filename, text)
        .then((result) => {
          if (result && result.saved === false) return;
          showToast(successMessage || `已保存：${filename}`);
        })
        .catch((error) => {
          showToast(`导出失败：${error?.message || error}`);
        });
      return;
    }
    const blob = new Blob([text], { type: "application/json;charset=utf-8" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = filename;
    document.body?.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (successMessage) showToast(successMessage);
  }

  function createWorkspaceSnapshot(includeNodes = true) {
    const snapshot = {
      meta: clone(state.meta),
      settings: clone(state.settings),
      groups: clone(state.groups),
      ruleSets: clone(state.ruleSets),
      rules: clone(state.rules),
    };

    if (includeNodes) {
      snapshot.nodes = clone(state.nodes);
      snapshot.nodeFolders = clone(state.nodeFolders);
      snapshot.subscriptions = clone(state.subscriptions);
    }

    return snapshot;
  }

  function restoreWorkspaceSnapshot(snapshot, options = {}) {
    const defaults = createDefaultState();
    const includeNodes = options.includeNodes === true;

    state.meta = { ...defaults.meta, ...(snapshot.meta || {}) };
    state.settings = { ...defaults.settings, ...(snapshot.settings || {}) };
    state.groups = Array.isArray(snapshot.groups) ? snapshot.groups.map(normalizeGroup) : clone(defaults.groups);
    state.ruleSets = Array.isArray(snapshot.ruleSets) ? snapshot.ruleSets.map(normalizeRuleSet) : clone(defaults.ruleSets);
    state.rules = Array.isArray(snapshot.rules) ? snapshot.rules.map(normalizeRule) : clone(defaults.rules);

    if (includeNodes) {
      state.nodes = Array.isArray(snapshot.nodes) ? snapshot.nodes.map(normalizeNode) : [];
      state.nodeFolders = Array.isArray(snapshot.nodeFolders) ? snapshot.nodeFolders.map(normalizeNodeFolder) : [];
      state.subscriptions = Array.isArray(snapshot.subscriptions) ? snapshot.subscriptions : [];
    }

    state = normalizeState(state);
    ensureDefaultGroups();
  }

  async function handleStateFile(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;

    try {
      const next = JSON.parse(await file.text());
      state = normalizeState(next);
      render();
      showToast("工坊状态已导入");
    } catch (error) {
      showToast(`状态导入失败：${error.message}`);
    }
  }

  function resetState() {
    if (!confirm("恢复默认模板？当前工坊状态会被覆盖。")) return;
    state = createDefaultState();
    render();
    showToast("已恢复默认模板");
  }

  function fieldLabel(label, help = "") {
    return `${escapeHtml(label)}${help ? ` <span class="help-tip" tabindex="0" aria-label="${escapeAttr(help)}">?<span class="help-bubble">${escapeHtml(help)}</span></span>` : ""}`;
  }

  // The MCP server (mcp/) learns which settings exist, with their labels and
  // choices, from the same field helpers the panels and dialogs render with.
  // Inert unless collectFields() is running.
  function recordField(kind, label, bind, help, options) {
    if (!fieldSink || !bind) return;
    fieldSink.push({ path: bind, kind, label, ...(help ? { help } : {}), ...(options ? { options } : {}) });
  }

  function collectFields(renderFields) {
    const previous = fieldSink;
    fieldSink = [];
    try {
      renderFields();
      return fieldSink;
    } finally {
      fieldSink = previous;
    }
  }

  function textField(label, bind, value, placeholder = "", id = "", help = "") {
    recordField("text", label, bind, help);
    return `
      <div class="field">
        <label ${id ? `for="${escapeAttr(id)}"` : ""}>${fieldLabel(label, help)}</label>
        <input ${id ? `id="${escapeAttr(id)}"` : ""} type="text" value="${escapeAttr(value || "")}" placeholder="${escapeAttr(placeholder)}" data-bind="${escapeAttr(bind)}" />
      </div>
    `;
  }

  function textareaField(label, bind, value, placeholder = "", id = "", help = "") {
    recordField("textarea", label, bind, help);
    return `
      <div class="field full">
        <label ${id ? `for="${escapeAttr(id)}"` : ""}>${fieldLabel(label, help)}</label>
        <textarea ${id ? `id="${escapeAttr(id)}"` : ""} placeholder="${escapeAttr(placeholder)}" data-bind="${escapeAttr(bind)}">${escapeHtml(value || "")}</textarea>
      </div>
    `;
  }

  function numberField(label, bind, value, id = "", help = "") {
    recordField("number", label, bind, help);
    return `
      <div class="field">
        <label ${id ? `for="${escapeAttr(id)}"` : ""}>${fieldLabel(label, help)}</label>
        <input ${id ? `id="${escapeAttr(id)}"` : ""} type="number" value="${escapeAttr(value ?? "")}" data-bind="${escapeAttr(bind)}" data-value-type="number" />
      </div>
    `;
  }

  function selectField(label, bind, value, options, id = "", help = "") {
    recordField("select", label, bind, help, options.map(([optionValue, optionLabel]) => ({ value: String(optionValue), label: String(optionLabel) })));
    return `
      <div class="field">
        <label ${id ? `for="${escapeAttr(id)}"` : ""}>${fieldLabel(label, help)}</label>
        <select ${id ? `id="${escapeAttr(id)}"` : ""} data-bind="${escapeAttr(bind)}">
          ${options
            .map(([optionValue, optionLabel]) => {
              const selected = String(optionValue) === String(value) ? "selected" : "";
              return `<option value="${escapeAttr(optionValue)}" ${selected}>${escapeHtml(optionLabel)}</option>`;
            })
            .join("")}
        </select>
      </div>
    `;
  }

  function checkboxField(label, bind, value, id = "", help = "") {
    recordField("boolean", label, bind, help);
    return `
      <label class="checkbox-field">
        <input ${id ? `id="${escapeAttr(id)}"` : ""} type="checkbox" data-bind="${escapeAttr(bind)}" ${value ? "checked" : ""} />
        <span>${fieldLabel(label, help)}</span>
      </label>
    `;
  }

  function summaryRow(label, value) {
    return `
      <div class="data-row">
        <div>
          <div class="row-title">
            <span class="badge row-label">${escapeHtml(label)}</span>
            <strong>${escapeHtml(value)}</strong>
          </div>
        </div>
      </div>
    `;
  }

  function tagsRow(label, tags) {
    return `
      <div class="data-row">
        <div>
          <div class="row-title">
            <span class="badge row-label">${escapeHtml(label)}</span>
            <strong>${tags.map((tag) => escapeHtml(tag)).join(" · ")}</strong>
          </div>
        </div>
      </div>
    `;
  }

  function emptyState(message) {
    return `<div class="empty-state">${escapeHtml(message)}</div>`;
  }

  function outboundTargetOptions() {
    const fixed = ["DIRECT"];
    const nodes = state.nodes.map((node) => node.tag);
    const groups = state.groups.filter((group) => group.enabled).map((group) => group.tag);
    return unique([...groups, ...fixed, ...nodes]).map((tag) => [tag, tag]);
  }

  function dnsServerTargetOptions(includeDisabled = false) {
    const tags = ["local-dns", "ggdns", "backup-dns", "fakeip", "hosts_fix"];
    const options = tags.map((tag) => [tag, tag]);
    return includeDisabled ? [["", "关闭"], ...options] : options;
  }

  function dnsDetourOptions() {
    return outboundTargetOptions().map(([value]) => [value, value === "DIRECT" ? "DIRECT（不写 detour）" : value]);
  }

  function ruleSetDownloadOptions(current) {
    const options = outboundTargetOptions();
    const value = String(current || "DIRECT").trim() || "DIRECT";
    if (!options.some(([option]) => option === value)) {
      options.unshift([value, `${value}（当前不存在）`]);
    }
    return options;
  }

  function chainOutboundOptions(nodeId = null) {
    const currentTag = nodeId ? state.nodes.find((node) => node.id === nodeId)?.tag : "";
    const nodes = state.nodes
      .filter((node) => node.id !== nodeId && node.tag !== currentTag)
      .map((node) => node.tag);
    const groups = state.groups.filter((group) => group.enabled && group.tag !== currentTag).map((group) => group.tag);
    return [["", "不使用"], ...unique([...groups, ...nodes]).map((tag) => [tag, tag])];
  }

  function allGroupMemberCandidates(groupId) {
    const group = state.groups.find((item) => item.id === groupId);
    const fixed = ["DIRECT"];
    const groups = state.groups
      .filter((item) => item.id !== groupId && item.enabled)
      .map((item) => item.tag)
      .filter((tag) => tag !== group?.tag);
    const nodes = state.nodes.map((node) => node.tag);
    return unique([...groups, ...fixed, ...nodes]);
  }

  function enabledInboundTags() {
    const tags = [];
    if (state.settings.enableMixed) tags.push("mixed-in");
    if (state.settings.enableTun) tags.push("tun-in");
    return tags;
  }

  function resolveGroupMembers(group) {
    const members = [];
    if (group.includeAllNodes) {
      members.push(...state.nodes.filter((node) => !isTransportOnlyNode(node)).map((node) => node.tag));
    }
    members.push(...(group.members || []));
    if (!members.length && group.tag !== "DIRECT" && group.allowDirectFallback !== false && !state.settings.failClosed) members.push("DIRECT");
    return unique(members.filter((member) => member && member !== "REJECT"));
  }

  function rulesUsingOutbound(tag) {
    return state.rules.filter((rule) => rule.enabled && rule.action === "route" && rule.outbound === tag);
  }

  function targetExists(tag) {
    return Boolean(outboundTargetOptions().some(([value]) => value === tag));
  }

  function routeOutboundOrFallback(tag) {
    // Preserve missing tags until buildRoute replaces them with reject actions.
    return targetExists(tag) || state.settings.failClosed ? tag : "DIRECT";
  }

  function secureProxyOutbound(tag) {
    const preferred = String(tag || "").trim();
    if (preferred && preferred !== "DIRECT") return preferred;
    const finalOutbound = String(state.settings.finalOutbound || "").trim();
    return finalOutbound && finalOutbound !== "DIRECT" ? finalOutbound : "PROXY";
  }

  function uniqueTag(tag, ignoreId = null) {
    return uniqueAcross(tag, state.nodes, "tag", ignoreId);
  }

  function uniqueTagFromSet(tag, usedTags) {
    const base = sanitizeTag(tag || "node");
    let next = base;
    let counter = 2;
    while (usedTags.has(next)) {
      next = `${base}-${counter++}`;
    }
    return next;
  }

  function uniqueGroupTag(tag, ignoreId = null) {
    return uniqueAcross(tag, state.groups, "tag", ignoreId, ["DIRECT", "REJECT"]);
  }

  function uniqueRuleSetTag(tag, ignoreId = null) {
    return uniqueAcross(tag, state.ruleSets, "tag", ignoreId);
  }

  function uniqueAcross(tag, items, key, ignoreId, reserved = []) {
    const base = sanitizeTag(tag || "item");
    const existing = new Set(items.filter((item) => item.id !== ignoreId).map((item) => item[key]));
    for (const item of reserved) existing.add(item);
    let next = base;
    let counter = 2;
    while (existing.has(next)) {
      next = `${base}-${counter++}`;
    }
    return next;
  }

  function sanitizeTag(tag) {
    return String(tag || "item")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/[^\w\u4e00-\u9fa5.!-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "item";
  }

  function splitList(value) {
    if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
    return String(value || "")
      .split(/[\n,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function parsePortList(value, fallback = []) {
    const ports = splitList(value)
      .map(Number)
      .filter((port) => Number.isInteger(port) && port > 0 && port <= 65535);
    return unique(ports.length ? ports : fallback);
  }

  function splitPortTokens(value) {
    return String(value || "").split(/[\s,，;；]+/).map((item) => item.trim()).filter(Boolean);
  }

  function parsePortExpression(value) {
    const ports = [];
    const ranges = [];
    const invalid = [];
    for (const token of splitPortTokens(value)) {
      if (/^\d+$/.test(token)) {
        const port = Number(token);
        if (port > 0 && port <= 65535) ports.push(port);
        else invalid.push(token);
        continue;
      }
      const match = token.match(/^(\d+)\s*[-:]\s*(\d+)$/);
      if (!match) {
        invalid.push(token);
        continue;
      }
      const start = Number(match[1]);
      const end = Number(match[2]);
      if (start < 1 || end > 65535 || start >= end) {
        invalid.push(token);
        continue;
      }
      ranges.push(`${start}:${end}`);
    }
    return { ports: unique(ports).sort((a, b) => a - b), ranges: unique(ranges), invalid };
  }

  function portExpressionContains(parsed, port) {
    if (parsed.ports.includes(port)) return true;
    return parsed.ranges.some((range) => {
      const [start, end] = range.split(":").map(Number);
      return port >= start && port <= end;
    });
  }

  function parseInlineRules(value) {
    if (!value || !value.trim()) return [];
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch (error) {
      return [];
    }
  }

  function parseHostPort(value) {
    const text = value.trim();
    if (text.startsWith("[")) {
      const end = text.indexOf("]");
      return {
        host: text.slice(1, end),
        port: Number(text.slice(end + 2)) || 443,
      };
    }
    const index = text.lastIndexOf(":");
    if (index === -1) return { host: text, port: 443 };
    return {
      host: text.slice(0, index),
      port: Number(text.slice(index + 1)) || 443,
    };
  }

  function normalizeTransportType(value) {
    const type = String(value || "tcp").toLowerCase();
    if (type === "websocket") return "ws";
    if (type === "h2" || type === "httpupgrade") return "http";
    if (["tcp", "ws", "grpc", "http"].includes(type)) return type;
    return "tcp";
  }

  // sing-box 里 trojan/hysteria2/tuic/anytls 强制要求 TLS，缺少 tls 会在启动时报
  // initialize outbound[n]: TLS required，因此统一用 tlsRequiredProtocols 判定。

  // Xray's xtls-rprx-vision-udp443 variant only changes server-side UDP/443
  // handling; sing-box accepts just xtls-rprx-vision.
  function normalizeVlessFlow(value) {
    const flow = String(value || "").trim();
    return flow.startsWith("xtls-rprx-vision") ? "xtls-rprx-vision" : flow;
  }

  function normalizeShadowTlsVersion(value) {
    const version = Number(value);
    return [1, 2, 3].includes(version) ? version : 3;
  }

  function protocolRequiresTls(type) {
    return tlsRequiredProtocols.has(String(type || "").trim().toLowerCase());
  }

  function isTlsEnabled(params, type) {
    const security = (params.get("security") || params.get("tls") || "").toLowerCase();
    if (["tls", "reality"].includes(security)) return true;
    if (["trojan", "hysteria2", "anytls"].includes(type)) return true;
    return false;
  }

  function defaultPortFor(type, params) {
    if (params && isTlsEnabled(params, type)) return 443;
    if (type === "http") return 80;
    return 443;
  }

  function safeAtob(value) {
    try {
      let text = value.replace(/-/g, "+").replace(/_/g, "/");
      while (text.length % 4) text += "=";
      const binary = atob(text);
      try {
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        return new TextDecoder().decode(bytes);
      } catch (error) {
        return binary;
      }
    } catch (error) {
      return "";
    }
  }

  function tryParseJson(value) {
    try {
      return JSON.parse(value);
    } catch (error) {
      return null;
    }
  }

  function removeEmpty(value) {
    if (!value || typeof value !== "object") return value;
    for (const key of Object.keys(value)) {
      const item = value[key];
      if (Array.isArray(item)) {
        value[key] = item.filter((entry) => entry !== undefined && entry !== null && entry !== "");
        value[key].forEach(removeEmpty);
        if (!value[key].length) delete value[key];
      } else if (item && typeof item === "object") {
        removeEmpty(item);
        if (!Object.keys(item).length) delete value[key];
      } else if (item === "" || item === undefined || item === null) {
        delete value[key];
      }
    }
    return value;
  }

  function normalizeState(next) {
    const defaults = createDefaultState();
    const merged = {
      ...defaults,
      ...next,
      meta: { ...defaults.meta, ...(next.meta || {}) },
      ui: { ...defaults.ui, ...(next.ui || {}) },
      settings: { ...defaults.settings, ...(next.settings || {}) },
      nodes: Array.isArray(next.nodes) ? next.nodes.map(normalizeNode) : [],
      nodeFolders: Array.isArray(next.nodeFolders) ? next.nodeFolders.map(normalizeNodeFolder) : [],
      subscriptions: Array.isArray(next.subscriptions) ? next.subscriptions : [],
      subscriptionProxy: typeof next.subscriptionProxy === "string" ? next.subscriptionProxy : "",
      subStoreBackend: typeof next.subStoreBackend === "string" ? next.subStoreBackend : "",
      savedConfigs: Array.isArray(next.savedConfigs) ? next.savedConfigs.map(normalizeSavedConfig).filter(Boolean) : [],
      savedTemplates: Array.isArray(next.savedTemplates) ? next.savedTemplates.map(normalizeSavedTemplate).filter(Boolean) : [],
      savedDnsPresets: Array.isArray(next.savedDnsPresets) ? next.savedDnsPresets.map((item) => normalizeDnsPreset(item)).filter(Boolean) : [],
      rulesetHub: normalizeRulesetHub(next.rulesetHub),
      groups: Array.isArray(next.groups) ? next.groups.map(normalizeGroup) : defaults.groups,
      ruleSets: Array.isArray(next.ruleSets) ? next.ruleSets.map(normalizeRuleSet) : defaults.ruleSets,
      rules: Array.isArray(next.rules) ? next.rules.map(normalizeRule) : defaults.rules,
    };

    const folderIds = new Set(merged.nodeFolders.map((folder) => folder.id));
    for (const node of merged.nodes) {
      if (node.folderId && !folderIds.has(node.folderId)) node.folderId = "";
    }

    if (![ALL_NODES_FOLDER, UNCATEGORIZED_FOLDER, ...folderIds].includes(merged.ui.nodeFolderFilter)) {
      merged.ui.nodeFolderFilter = ALL_NODES_FOLDER;
    }
    if (!["all", "builtin", "custom"].includes(merged.ui.dnsPresetSource)) {
      merged.ui.dnsPresetSource = "all";
    }

    const nodeIds = new Set(merged.nodes.map((node) => node.id));
    merged.ui.selectedNodeIds = unique(Array.isArray(merged.ui.selectedNodeIds) ? merged.ui.selectedNodeIds : []).filter((id) => nodeIds.has(id));

    delete merged.settings.sniffOverrideDestination;
    // Retired experimental per-process bypasses must not survive saved-state imports.
    delete merged.settings.gameDirectEnabled;
    delete merged.settings.gameDirectProcessNames;
    delete merged.settings.gameDirectProcessPaths;
    delete merged.settings.gameDirectDnsDomains;
    delete merged.settings.includeDnsOutbound;

    delete merged.settings.ruleSetMode;
    delete merged.settings.enableRemoteRuleSets;
    delete merged.settings.localRuleSetBasePath;
    delete merged.settings.ruleSetDownloadDetour;

    if (!["services", "legacy"].includes(merged.settings.apiMode)) {
      merged.settings.apiMode = "services";
    }

    if (!next.settings || !Object.prototype.hasOwnProperty.call(next.settings, "stunMode")) {
      merged.settings.stunMode = merged.settings.blockWebRtc === false ? "allow" : "reject";
    }
    if (!["reject", "proxy", "allow"].includes(merged.settings.stunMode)) {
      merged.settings.stunMode = "reject";
    }
    merged.settings.blockWebRtc = merged.settings.stunMode === "reject";
    if (!["both", "protocol", "port"].includes(merged.settings.dnsHijackMode)) merged.settings.dnsHijackMode = "both";
    if (!["direct", "outbound", "follow"].includes(merged.settings.ntpRouteMode)) merged.settings.ntpRouteMode = "direct";
    if (!["after_user", "global"].includes(merged.settings.firewallScope)) merged.settings.firewallScope = "after_user";
    migrateDnsIpv6Mode(merged.settings, next.settings || {});

    merged.settings.dnsFinal = dnsAvailableTagOrFallback(merged.settings.dnsFinal || defaults.settings.dnsFinal, defaults.settings.dnsFinal, merged.settings);
    if (merged.settings.defaultDomainResolver) {
      merged.settings.defaultDomainResolver = dnsAvailableTagOrFallback(merged.settings.defaultDomainResolver, defaults.settings.defaultDomainResolver, merged.settings);
    }
    merged.settings.dnsRemoteDomainResolver = dnsDomainResolverOrFallback(merged.settings.dnsRemoteDomainResolver, Boolean(merged.settings.enableDnsHosts && Object.keys(parseDnsHosts(merged.settings.dnsHosts)).length));
    merged.settings.dnsBackupDomainResolver = dnsDomainResolverOrFallback(merged.settings.dnsBackupDomainResolver, Boolean(merged.settings.enableDnsHosts && Object.keys(parseDnsHosts(merged.settings.dnsHosts)).length));

    return merged;
  }

  function normalizeNode(node) {
    const normalized = {
      id: node.id || uid("node"),
      tag: node.tag || "node",
      type: node.type || "vless",
      server: "",
      serverPort: 443,
      detour: "",
      domainStrategy: "",
      domainResolver: "",
      uuid: "",
      password: "",
      method: "2022-blake3-aes-128-gcm",
      security: "auto",
      alterId: 0,
      flow: "",
      packetEncoding: "xudp",
      congestionControl: "bbr",
      shadowtlsVersion: 3,
      username: "",
      transportType: "tcp",
      path: "",
      host: "",
      serviceName: "",
      tlsEnabled: true,
      serverName: "",
      tlsInsecure: false,
      utlsFingerprint: "chrome",
      alpn: "",
      realityEnabled: false,
      realityPublicKey: "",
      realityShortId: "",
      multiplexEnabled: false,
      multiplexProtocol: "smux",
      multiplexMaxConnections: 4,
      source: "manual",
      folderId: "",
      ...node,
      serverPort: Number(node.serverPort || node.server_port || 443),
      detour: String(node.detour || node.dialerProxy || node.dialer_proxy || "").trim(),
    };
    normalized.utlsFingerprint = normalizeUtlsFingerprint(normalized.utlsFingerprint);
    normalized.domainStrategy = normalizeNodeDomainStrategy(normalized.domainStrategy);
    normalized.domainResolver = String(normalized.domainResolver || "").trim();
    normalized.shadowtlsVersion = normalizeShadowTlsVersion(normalized.shadowtlsVersion);
    if (protocolRequiresTls(normalized.type)) {
      normalized.tlsEnabled = true;
      normalized.serverName = String(normalized.serverName || "").trim();
    }
    return normalized;
  }

  function normalizeNodeFolder(folder) {
    return {
      id: folder.id || uid("folder"),
      name: String(folder.name || "节点文件夹").trim() || "节点文件夹",
      createdAt: folder.createdAt || new Date().toISOString(),
    };
  }

  function normalizeSavedConfig(item) {
    if (!item) return null;
    const config = item.config && typeof item.config === "object" ? item.config : null;
    const workspace = item.workspace && typeof item.workspace === "object" ? item.workspace : null;
    if (!config && !workspace) return null;
    return {
      id: item.id || uid("config"),
      name: String(item.name || "保存的配置").trim() || "保存的配置",
      remark: String(item.remark || ""),
      createdAt: item.createdAt || new Date().toISOString(),
      config,
      workspace,
    };
  }

  function normalizeSavedTemplate(item) {
    if (!item) return null;
    const snapshot = item.snapshot && typeof item.snapshot === "object" ? item.snapshot : null;
    if (!snapshot) return null;
    return {
      id: item.id || uid("template"),
      name: String(item.name || "保存的模板").trim() || "保存的模板",
      remark: String(item.remark || ""),
      createdAt: item.createdAt || new Date().toISOString(),
      snapshot,
    };
  }

  // dnsIpv6Mode replaced the boolean dnsRejectIpv6; older states and DNS preset
  // files only carry the boolean, so derive the mode from it when absent.
  function migrateDnsIpv6Mode(settings, source) {
    if (!Object.prototype.hasOwnProperty.call(source, "dnsIpv6Mode") && "dnsRejectIpv6" in source) {
      settings.dnsIpv6Mode = source.dnsRejectIpv6 ? "reject" : "allow";
    }
    if (!dnsIpv6ModeOptions.some(([value]) => value === settings.dnsIpv6Mode)) settings.dnsIpv6Mode = "allow";
    delete settings.dnsRejectIpv6;
  }

  function normalizeDnsPreset(item, options = {}) {
    if (!item || typeof item !== "object" || !item.settings || typeof item.settings !== "object" || Array.isArray(item.settings)) return null;
    const settings = {};
    for (const key of DNS_PRESET_SETTING_KEYS) {
      if (Object.prototype.hasOwnProperty.call(item.settings, key)) settings[key] = clone(item.settings[key]);
    }
    if ("dnsIpv6Mode" in settings || "dnsRejectIpv6" in item.settings) migrateDnsIpv6Mode(settings, item.settings);
    if (!Object.keys(settings).length) return null;

    const ruleSets = Array.isArray(item.ruleSets)
      ? item.ruleSets
          .filter((ruleSet) => ruleSet && typeof ruleSet === "object" && String(ruleSet.tag || "").trim())
          .map((ruleSet) => ({
            tag: String(ruleSet.tag).trim(),
            type: ["remote", "local", "inline"].includes(ruleSet.type) ? ruleSet.type : "remote",
            format: ruleSet.format === "source" ? "source" : "binary",
            url: String(ruleSet.url || ""),
            path: String(ruleSet.path || ""),
            downloadDetour: String(ruleSet.downloadDetour || ruleSet.download_detour || "DIRECT"),
            updateInterval: String(ruleSet.updateInterval || ruleSet.update_interval || "1d"),
            inlineRules: String(ruleSet.inlineRules || ""),
            enabled: ruleSet.enabled !== false,
          }))
      : [];

    return {
      id: options.forceNewId ? uid("dns-preset") : String(item.id || uid("dns-preset")),
      name: String(item.name || "自定义 DNS 预设").trim().slice(0, 80) || "自定义 DNS 预设",
      description: String(item.description || "").trim().slice(0, 500),
      source: "custom",
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
      settings,
      ruleSets,
    };
  }

  function normalizeRulesetHub(hub) {
    const source = hub && typeof hub === "object" ? hub : DEFAULT_RULESET_HUB;
    const sourceList = Array.isArray(source.list) ? source.list : [];
    const defaultList = Array.isArray(DEFAULT_RULESET_HUB.list) ? DEFAULT_RULESET_HUB.list : BUILTIN_RULESET_HUB.list;
    const useDefaultList = sourceList.length < defaultList.length;
    const list = useDefaultList ? defaultList : sourceList;
    return {
      geosite: useDefaultList ? DEFAULT_RULESET_HUB.geosite : source.geosite || DEFAULT_RULESET_HUB.geosite,
      geoip: useDefaultList ? DEFAULT_RULESET_HUB.geoip : source.geoip || DEFAULT_RULESET_HUB.geoip,
      updatedAt: useDefaultList ? source.updatedAt || "preloaded" : source.updatedAt || "",
      list: list
        .map((item) => ({
          name: String(item.name || "").trim(),
          type: item.type === "geoip" ? "geoip" : "geosite",
          count: Number(item.count) || 0,
        }))
        .filter((item) => item.name),
    };
  }

  function normalizeGroup(group) {
    return {
      id: group.id || uid("group"),
      tag: group.tag || "GROUP",
      type: "selector",
      includeAllNodes: false,
      members: [],
      default: "",
      url: "https://www.gstatic.com/generate_204",
      interval: "10m",
      tolerance: 50,
      interruptExistConnections: true,
      allowDirectFallback: true,
      enabled: true,
      ...group,
      members: Array.isArray(group.members) ? group.members : [],
      enabled: group.enabled !== false,
    };
  }

  function normalizeRuleSet(ruleSet) {
    return {
      id: ruleSet.id || uid("ruleset"),
      tag: ruleSet.tag || "ruleset",
      type: "remote",
      format: "binary",
      url: "",
      path: "",
      downloadDetour: "DIRECT",
      updateInterval: "1d",
      inlineRules: "",
      enabled: true,
      ...ruleSet,
      enabled: ruleSet.enabled !== false,
    };
  }

  function normalizeRule(rule) {
    return {
      id: rule.id || uid("rule"),
      name: rule.name || "规则",
      enabled: true,
      conditionType: "domain_suffix",
      conditionValue: "",
      action: "route",
      outbound: "PROXY",
      actionOptions: "",
      ...rule,
      enabled: rule.enabled !== false,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (error) {
      return null;
    }
  }

  function writePersistedState() {
    if (persistStateTimer !== null && typeof clearTimeout === "function") clearTimeout(persistStateTimer);
    persistStateTimer = null;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // Local storage can be unavailable in private windows.
    }
  }

  function persistState(immediate = false) {
    if (immediate || typeof globalThis.requestAnimationFrame !== "function") {
      writePersistedState();
      return;
    }
    if (persistStateTimer !== null && typeof clearTimeout === "function") clearTimeout(persistStateTimer);
    persistStateTimer = setTimeout(writePersistedState, PERSIST_DEBOUNCE_MS);
  }

  function setPath(target, path, value) {
    const keys = path.split(".");
    let cursor = target;
    while (keys.length > 1) {
      const key = keys.shift();
      if (!cursor[key]) cursor[key] = {};
      cursor = cursor[key];
    }
    cursor[keys[0]] = value;
  }

  function getViewCount(id) {
    if (id === "nodes") return state.nodes.length;
    if (id === "subscriptions") return state.subscriptions.length;
    if (id === "groups") return state.groups.length;
    if (id === "rules") return state.rules.length + state.ruleSets.length;
    if (id === "dns") return state.settings.enableDns ? "ON" : "OFF";
    if (id === "wiki") return "DNS";
    if (id === "mcp") return "AI";
    if (id === "labs") return "β";
    if (id === "settings") return state.settings.enableTun ? "TUN" : "mixed";
    return "JSON";
  }

  function defaultNodeFolderId() {
    const filter = state?.ui?.nodeFolderFilter || "";
    return state?.nodeFolders?.some((folder) => folder.id === filter) ? filter : "";
  }

  function getVisibleNodes() {
    const filter = state.ui.nodeFolderFilter || ALL_NODES_FOLDER;
    if (filter === ALL_NODES_FOLDER) return state.nodes;
    if (filter === UNCATEGORIZED_FOLDER) return state.nodes.filter((node) => !node.folderId);
    return state.nodes.filter((node) => node.folderId === filter);
  }

  function getSelectedNodeIds() {
    const nodeIds = new Set(state.nodes.map((node) => node.id));
    return unique(Array.isArray(state.ui.selectedNodeIds) ? state.ui.selectedNodeIds : []).filter((id) => nodeIds.has(id));
  }

  function nodeFolderCountMap() {
    const counts = new Map([["", 0]]);
    for (const node of state.nodes) {
      const key = node.folderId || "";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }

  function nodeFolderFilterOptions(counts = null) {
    const map = counts || nodeFolderCountMap();
    return [
      [ALL_NODES_FOLDER, `全部节点 (${state.nodes.length})`],
      [UNCATEGORIZED_FOLDER, `未分类 (${map.get("") || 0})`],
      ...state.nodeFolders.map((folder) => [folder.id, `${folder.name} (${map.get(folder.id) || 0})`]),
    ];
  }

  function nodeFolderMoveOptions() {
    return [["", "未分类"], ...state.nodeFolders.map((folder) => [folder.id, folder.name])];
  }

  function nodeFolderName(id) {
    if (!id) return "未分类";
    return state.nodeFolders.find((folder) => folder.id === id)?.name || "未分类";
  }

  function nodeFolderCount(id) {
    return state.nodes.filter((node) => (id ? node.folderId === id : !node.folderId)).length;
  }

  function uniqueNodeFolderName(name) {
    const base = String(name || "节点文件夹").trim() || "节点文件夹";
    const names = new Set(state.nodeFolders.map((folder) => folder.name));
    if (!names.has(base)) return base;
    let counter = 2;
    let next = `${base}-${counter}`;
    while (names.has(next)) {
      counter += 1;
      next = `${base}-${counter}`;
    }
    return next;
  }

  function getFilteredRulesetHubEntries() {
    const filtered = getRulesetHubFilteredList();
    const totalPages = rulesetHubTotalPages();
    const page = Math.min(Math.max(Number(state.ui.rulesetHubPage) || 1, 1), totalPages);
    state.ui.rulesetHubPage = page;
    const start = (page - 1) * RULESET_HUB_PAGE_SIZE;
    return filtered.slice(start, start + RULESET_HUB_PAGE_SIZE);
  }

  function getRulesetHubFilteredList(keywordValue = state.ui.rulesetHubKeyword) {
    const keyword = String(keywordValue || "").trim().toLowerCase();
    const list = state.rulesetHub?.list?.length ? state.rulesetHub.list : DEFAULT_RULESET_HUB.list;
    return keyword
      ? list.filter((item) => item.name.toLowerCase().includes(keyword) || item.type.includes(keyword))
      : list;
  }

  function refreshRulesetHubPanel() {
    const summary = document.getElementById("rulesetHubSummary");
    const grid = document.getElementById("rulesetHubGrid");
    const pager = document.getElementById("rulesetHubPager");
    if (summary) summary.textContent = rulesetHubSummaryText();
    if (pager) pager.innerHTML = renderRulesetHubPager();
    if (grid) {
      grid.innerHTML = getFilteredRulesetHubEntries().map((entry) => renderRulesetHubCard(entry)).join("");
    }
  }

  function rulesetHubSummaryText() {
    const filtered = getRulesetHubFilteredList().length;
    return `当前显示 ${getFilteredRulesetHubEntries().length} / ${filtered} 个匹配结果，共 ${rulesetHubTotalCount()} 项。`;
  }

  function renderRulesetHubPager() {
    const page = Math.min(Math.max(Number(state.ui.rulesetHubPage) || 1, 1), rulesetHubTotalPages());
    const total = rulesetHubTotalPages();
    return `
      ${iconButton("left", "上一页", `data-action="prev-ruleset-hub-page" ${page <= 1 ? "disabled" : ""}`)}
      <span class="badge">${page} / ${total}</span>
      ${iconButton("right", "下一页", `data-action="next-ruleset-hub-page" ${page >= total ? "disabled" : ""}`)}
    `;
  }

  function setRulesetHubPage(page) {
    state.ui.rulesetHubPage = Math.min(Math.max(Number(page) || 1, 1), rulesetHubTotalPages());
    refreshRulesetHubPanel();
    persistState();
  }

  function rulesetHubTotalPages() {
    return Math.max(1, Math.ceil(getRulesetHubFilteredList().length / RULESET_HUB_PAGE_SIZE));
  }

  function rulesetHubTotalCount() {
    return state.rulesetHub?.list?.length || DEFAULT_RULESET_HUB.list.length;
  }

  function rulesetHubBaseUrl(type) {
    return state.rulesetHub?.[type] || DEFAULT_RULESET_HUB[type] || "";
  }

  function hubRulesetUrl(entry, format) {
    const suffix = format === "source" ? ".json" : ".srs";
    return `${rulesetHubBaseUrl(entry.type)}${entry.name}${suffix}`;
  }

  function hubRulesetTag(entry, format) {
    const base = sanitizeTag(`${entry.type}-${entry.name}`);
    return format === "source" ? uniqueAcross(`${base}-json`, [], "tag", "") : base;
  }

  function findHubRuleset(entry, format) {
    const url = hubRulesetUrl(entry, format);
    const tag = hubRulesetTag(entry, format);
    return state.ruleSets.find((ruleSet) => ruleSet.url === url || ruleSet.tag === tag);
  }

  function hubRulesetFormatLabel(format) {
    return format === "source" ? "JSON" : "SRS";
  }

  function labelFor(options, value) {
    return options.find((item) => item.value === value)?.label || value || "";
  }

  function describeInbounds() {
    const parts = [];
    if (state.settings.enableMixed) parts.push(`mixed :${state.settings.mixedPort}`);
    if (state.settings.enableTun) parts.push(`TUN ${targetsSingBox115() ? "sing-tun" : state.settings.tunStack}`);
    return parts.length ? parts.join(" + ") : "未启用";
  }

  function describeExperimental() {
    const parts = [];
    if (state.settings.enableClashApi) parts.push("Clash API");
    if (state.settings.enableCacheFile) parts.push("cache_file");
    if (state.settings.enableNtp) parts.push("NTP");
    return parts.length ? parts.join(" + ") : "未启用";
  }

  function valueOf(id) {
    return document.getElementById(id)?.value?.trim() || "";
  }

  function checkedOf(id) {
    return Boolean(document.getElementById(id)?.checked);
  }

  function numberOr(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : fallback;
  }

  function arrayToText(value) {
    if (Array.isArray(value)) return value.join(",");
    return value || "";
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function unique(values) {
    return Array.from(new Set(values));
  }

  function shorten(value, length) {
    const text = String(value || "");
    return text.length > length ? `${text.slice(0, length - 1)}…` : text;
  }

  function formatDateTime(value) {
    if (!value) return "";
    try {
      return new Date(value).toLocaleString();
    } catch (error) {
      return "";
    }
  }

  function safeFileName(value) {
    return String(value || "config")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, "-")
      .slice(0, 80) || "config";
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function escapeAttr(value) {
    return escapeHtml(value);
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
    return Promise.resolve();
  }

  // fetch() that goes through the desktop client when embedded there.
  function appFetch(url, options = {}) {
    if (embedHost && /^https?:/i.test(String(url))) return embedHost.fetch(String(url), options);
    return fetch(url, options);
  }

  function showToast(message) {
    const existing = document.querySelector(".toast");
    if (existing) existing.remove();
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2800);
  }

  if (window.__SINGBOX_WEBCONFIG_TEST__) {
    window.__SINGBOX_WEBCONFIG_TEST_API__ = {
      getPreviewJson: () => previewJson,
      highlightJson,
      importText,
      fetchSubscriptionFromInputs,
      fetchSubscriptionById,
      subscriptionFetchUrl,
      normalizeState,
      updateAllSubscriptions,
      loadSubStoreCatalog,
      addSubStoreSubscriptions,
      assignNodesToGroup,
      getLastSyncReport: () => clone(lastSyncReport),
      getSubStoreCatalog: () => clone(subStoreCatalog),
      buildConfig,
      parseMihomoYaml,
      applyDnsPreset,
      updateRulesetHub,
      importRulesetHubPayload,
      saveCurrentDnsPreset,
      portableDnsPreset,
      importDnsPresetPayload,
      filteredDnsPresets,
      renderDns,
      renderRules,
      renderLabs,
      renderMcp,
      buildDnsGraph,
      targetForCoreVersion,
      deleteNode(id) {
        deleteById("nodes", id);
      },
      deleteGroup(id) {
        deleteById("groups", id);
      },
      deleteSelectedNodes(ids) {
        state.ui.selectedNodeIds = ids;
        deleteSelectedNodes();
      },
      replaceGroups(items) {
        state.groups = items.map(normalizeGroup);
        refreshPreview();
      },
      validateConfig,
      replaceRuleSets(items) {
        state.ruleSets = Array.isArray(items) ? items.map(normalizeRuleSet) : [];
        refreshPreview();
      },
      getState() {
        return clone(state);
      },
      setSubscriptionProxy(value) {
        state.subscriptionProxy = value;
      },
      setSubStoreBackend(value) {
        state.subStoreBackend = value;
      },
      deleteSubscription(id) {
        deleteById("subscriptions", id);
      },
      addNodeFolder(name) {
        const folder = normalizeNodeFolder({ name });
        state.nodeFolders.push(folder);
        return folder.id;
      },
      updateNode(id, values) {
        const node = state.nodes.find((item) => item.id === id);
        if (node) Object.assign(node, values);
      },
      updateSettings(values) {
        state.settings = { ...state.settings, ...values };
        refreshPreview();
      },
      updateMeta(values) {
        state.meta = { ...state.meta, ...values };
        refreshPreview();
      },
      downloadConfig,
      downloadAndroidConfig,
      downloadIosConfig,
      exportState,
      ...editingApi(),
    };
  }

  // Editing API for the MCP tools (mcp/workshop-tools.js): the Node server
  // gets it through the test API above, the Sarrange client through
  // window.__SINGBOX_WORKSHOP__.editing when embedded. Settings and items go
  // through the same normalizers and reference fix-ups as the panels and
  // dialogs, and nothing here asks for confirmation.
  function editingApi() {
    const settingPanels = ["overview", "subscriptions", "nodes", "groups", "rules", "dns", "settings"];
    const editableKinds = ["nodes", "groups", "rules", "ruleSets", "nodeFolders"];

    function itemOf(kind, id) {
      if (!editableKinds.includes(kind)) throw new Error(`不支持的类型 ${kind}`);
      if (id) {
        const item = state[kind].find((entry) => entry.id === id);
        if (!item) throw new Error(`${kind} 中没有 id 为 ${id} 的项目`);
        return item;
      }
      if (kind === "nodes") return createNode();
      if (kind === "groups") return createGroup();
      if (kind === "rules") return createRule();
      if (kind === "ruleSets") return createRuleSet();
      return normalizeNodeFolder({});
    }

    function renderItemForm(kind, item) {
      if (kind === "nodes") {
        const previous = currentNodeId;
        currentNodeId = state.nodes.some((node) => node.id === item.id) ? item.id : null;
        try {
          renderNodeForm(item);
        } finally {
          currentNodeId = previous;
        }
      } else if (kind === "groups") {
        renderGroupForm(item);
      } else if (kind === "rules") {
        renderRuleForm(item);
      } else if (kind === "ruleSets") {
        renderRuleSetForm(item);
      } else {
        recordField("text", "文件夹名称", "name");
      }
    }

    // Dialog inputs that are not built with the field helpers.
    function extraItemFields(kind, item) {
      if (kind === "groups") {
        return [{ path: "members", kind: "list", label: "手动成员", options: allGroupMemberCandidates(item.id).map((tag) => ({ value: tag, label: tag })) }];
      }
      if (kind === "rules") {
        return [
          { path: "conditionValue", kind: "textarea", label: "条件值", help: "逗号或换行分隔；rule_set 条件填规则集 tag，原始 JSON 模式填 JSON 对象。" },
          { path: "actionOptions", kind: "textarea", label: "动作参数 JSON", help: "仅 route-options/resolve 等高级动作需要；留空使用安全默认。" },
        ];
      }
      if (kind === "ruleSets") {
        return [{ path: "inlineRules", kind: "textarea", label: "内联规则 JSON", help: 'inline 类型使用，例如 [{"domain_suffix":["example.com"]}]。' }];
      }
      return [];
    }

    return {
      getState: () => clone(state),
      buildConfig,
      validateConfig,
      importText,
      render,
      filteredDnsPresets,
      dnsPresetCatalog: () => clone(dnsPresetCatalog()),
      applyDnsPreset: (id) => applyDnsPreset(id),
      saveCurrentDnsPreset,
      updateRulesetHub,
      applyTemplate,
      buildAndroidConfig,
      buildIosConfig,
      describeSettings() {
        const seen = new Set();
        const fields = settingPanels.flatMap((panel) => collectFields(() => getPanelHtml(panel)).map((field) => ({ ...field, panel })));
        return fields.filter((field) => {
          if (/^(ui|temp|dialog)\./.test(field.path) || seen.has(field.path)) return false;
          seen.add(field.path);
          return true;
        });
      },
      defaultSettings() {
        return clone(createDefaultState().settings);
      },
      applyValues(values) {
        for (const [path, value] of Object.entries(values)) setPath(state, path, clone(value));
        state = normalizeState(state);
        render();
      },
      describeItem(kind, id, overrides = {}) {
        const item = { ...itemOf(kind, id), ...overrides };
        const fields = collectFields(() => renderItemForm(kind, item)).map((field) => ({ ...field, path: field.path.replace(/^dialog\./, "") }));
        return { item: clone(item), fields: [...fields, ...extraItemFields(kind, item)] };
      },
      saveItem(kind, id, values) {
        const previous = id ? itemOf(kind, id) : null;
        const base = previous || itemOf(kind);
        const merged = { ...clone(base), ...clone(values), id: base.id };
        let item;
        if (kind === "nodes") {
          item = normalizeNode(merged);
          item.tag = uniqueTag(item.tag || `${item.type}-${state.nodes.length + 1}`, item.id);
        } else if (kind === "groups") {
          item = normalizeGroup(merged);
          item.tag = uniqueGroupTag(item.tag || `GROUP-${state.groups.length + 1}`, item.id);
          for (const node of state.nodes) if (item.members.includes(node.tag)) delete node.pendingAssign;
        } else if (kind === "rules") {
          item = normalizeRule(merged);
        } else if (kind === "ruleSets") {
          item = normalizeRuleSet(merged);
          item.tag = uniqueRuleSetTag(item.tag || `ruleset-${state.ruleSets.length + 1}`, item.id);
        } else {
          item = normalizeNodeFolder(merged);
          if (previous?.name !== item.name) item.name = uniqueNodeFolderName(item.name);
        }

        if (previous) {
          state[kind][state[kind].indexOf(previous)] = item;
          if (kind === "nodes") renameNodeReferences(previous.tag, item.tag);
          if (kind === "ruleSets" && previous.tag !== item.tag) replaceRuleSetReferences(previous.tag, item.tag);
        } else {
          state[kind].push(item);
        }
        render();
        return clone(item);
      },
      deleteItems(kind, ids) {
        if (![...editableKinds, "subscriptions"].includes(kind)) throw new Error(`不支持的类型 ${kind}`);
        const wanted = new Set(ids);
        const removed = state[kind].filter((item) => wanted.has(item.id));
        let droppedReferences = 0;
        if (kind === "nodeFolders") {
          for (const folder of removed) removeNodeFolder(folder.id);
        } else {
          state[kind] = state[kind].filter((item) => !wanted.has(item.id));
          if (kind === "nodes") {
            state.ui.selectedNodeIds = getSelectedNodeIds();
            droppedReferences = pruneRemovedOutboundReferences(removed.map((node) => node.tag));
          } else if (kind === "groups") {
            droppedReferences = pruneRemovedOutboundReferences(removed.map((group) => group.tag));
          }
        }
        render();
        return { removed: removed.map((item) => item.id), droppedReferences };
      },
      moveItem(kind, id, index) {
        if (!["nodes", "groups", "rules", "ruleSets"].includes(kind)) throw new Error(`不支持排序的类型 ${kind}`);
        itemOf(kind, id);
        moveItemToIndex(kind, id, index);
      },
      // Fetch one subscription (added by URL when new), or all of them.
      async refreshSubscriptions({ url = "", name = "", id = "" } = {}) {
        let subscriptions = state.subscriptions;
        if (url) {
          let sub = state.subscriptions.find((item) => item.url === url);
          if (!sub) {
            sub = { id: uid("sub"), name: name || "订阅", url, createdAt: new Date().toISOString() };
            state.subscriptions.push(sub);
          }
          subscriptions = [sub];
        } else if (id) {
          subscriptions = state.subscriptions.filter((item) => item.id === id);
          if (!subscriptions.length) throw new Error(`没有 id 为 ${id} 的订阅`);
        }
        const results = [];
        for (const sub of [...subscriptions]) results.push({ id: sub.id, ...(await refreshSubscription(sub)) });
        lastSyncReport = { at: new Date().toISOString(), results };
        render();
        return clone(results);
      },
      searchRulesetHub(keyword, limit) {
        const matches = getRulesetHubFilteredList(keyword);
        return {
          total: rulesetHubTotalCount(),
          matched: matches.length,
          items: matches.slice(0, limit).map((entry) => ({ ...clone(entry), added: Boolean(findHubRuleset(entry, "binary") || findHubRuleset(entry, "source")) })),
        };
      },
      addHubRuleset(type, name, format, withRouteRule) {
        const added = addHubRuleset(type, name, format, withRouteRule);
        if (!added) throw new Error(`规则集中心没有 ${type}:${name}`);
        return { ruleSet: clone(added.ruleSet), routeCreated: added.routeCreated };
      },
      replaceState(next) {
        state = normalizeState(next);
        render();
      },
      resetState() {
        state = createDefaultState();
        render();
      },
    };
  }
})();
