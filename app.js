(function () {
  "use strict";

  const STORAGE_KEY = "singbox-webconfig-state-v1";
  const ALL_NODES_FOLDER = "all";
  const UNCATEGORIZED_FOLDER = "uncategorized";
  const RULESET_HUB_URL = "https://github.com/GUI-for-Cores/Ruleset-Hub/releases/download/latest/sing-full.json";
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

  const views = [
    { id: "overview", label: "总览", icon: "⌂", title: "工作台", eyebrow: "配置总览" },
    { id: "nodes", label: "节点", icon: "◈", title: "节点管理", eyebrow: "导入与自定义" },
    { id: "subscriptions", label: "订阅", icon: "⇣", title: "订阅链接", eyebrow: "来源管理" },
    { id: "groups", label: "分流组", icon: "◎", title: "分流组", eyebrow: "selector 与 urltest" },
    { id: "rules", label: "规则", icon: "☷", title: "规则与规则集", eyebrow: "可视化路由" },
    { id: "settings", label: "设置", icon: "⚙", title: "高级设置", eyebrow: "入站、DNS 与实验功能" },
  ];

  const outboundTypes = [
    { value: "shadowsocks", label: "Shadowsocks" },
    { value: "vmess", label: "VMess" },
    { value: "vless", label: "VLESS" },
    { value: "trojan", label: "Trojan" },
    { value: "hysteria2", label: "Hysteria2" },
    { value: "tuic", label: "TUIC" },
    { value: "socks", label: "SOCKS" },
    { value: "http", label: "HTTP" },
  ];

  const strategyOptions = [
    { value: "prefer_ipv4", label: "prefer_ipv4" },
    { value: "prefer_ipv6", label: "prefer_ipv6" },
    { value: "ipv4_only", label: "ipv4_only" },
    { value: "ipv6_only", label: "ipv6_only" },
  ];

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

  const defaultLocalRuleSetPaths = {
    "geosite-cn": "geosite-cn.srs",
    "geoip-cn": "geoip-cn.srs",
    "geosite-category-ads-all": "geosite-category-ads-all.srs",
    "geosite-geolocation-!cn": "geosite-geolocation-!cn.srs",
  };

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
      },
      nodes: [],
      nodeFolders: [],
      subscriptions: [],
      savedConfigs: [],
      savedTemplates: [],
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
        enableTun: true,
        tunStack: "mixed",
        tunMtu: 9000,
        strictRoute: true,
        autoRoute: true,
        tunUdpTimeout: "1m",
        endpointIndependentNat: true,
        tunAddress: "172.19.0.1/30, fdfe:dcba:9876::1/126",
        sniff: true,
        enableDns: true,
        dnsStrategy: "prefer_ipv4",
        localDns: "https://dns.alidns.com/dns-query",
        remoteDns: "tls://8.8.8.8",
        bootstrapDns: "223.5.5.5",
        dnsFinal: "remote",
        defaultDomainResolver: "bootstrap",
        ruleSetMode: "offline",
        localRuleSetBasePath: "rule-set",
        enableRemoteRuleSets: false,
        enableDnsHosts: true,
        dnsHosts: "dns.google=8.8.8.8,8.8.4.4",
        dnsTimeout: "3s",
        dnsCacheCapacity: 16384,
        dnsOptimistic: true,
        dnsOptimisticTimeout: "5m",
        dnsRejectIpv6: false,
        dnsRejectQueryTypes: "SVCB, HTTPS, PTR",
        dnsRejectNonAddressQueries: false,
        fakeIpRewriteTtl: 300,
        fakeIp: true,
        fakeIpV4: "198.18.0.0/15",
        fakeIpV6: "fc00::/18",
        dnsHijack: true,
        blockQuic: true,
        blockDnsPorts: true,
        blockWebRtc: true,
        privateDirect: true,
        fakeIpRoute: true,
        enableRouteOptions: true,
        enableResolveAction: true,
        enableClashApi: true,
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
        enableNtp: true,
        ntpServer: "time.apple.com",
        ntpInterval: "30m",
        autoDetectInterface: true,
      },
    };
  }

  let state = normalizeState(loadState() || createDefaultState());
  let currentNodeId = null;
  let currentGroupId = null;
  let currentRuleId = null;
  let currentRuleSetId = null;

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
    resetButton: document.getElementById("resetButton"),
    fileInput: document.getElementById("fileInput"),
    stateInput: document.getElementById("stateInput"),
    importStateButton: document.getElementById("importStateButton"),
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
    render();
    bindGlobalEvents();
  }

  function render() {
    renderNavigation();
    renderCurrentView();
    refreshPreview();
    refreshCounts();
    persistState();
  }

  function renderNavigation() {
    els.navList.innerHTML = views
      .map((view) => {
        const count = getViewCount(view.id);
        return `
          <button class="nav-button ${state.ui.currentView === view.id ? "active" : ""}" data-view="${view.id}">
            <span class="nav-icon" aria-hidden="true">${view.icon}</span>
            <span class="nav-label">${escapeHtml(view.label)}</span>
            <span class="nav-meta">${count}</span>
          </button>
        `;
      })
      .join("");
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
    els.contentGrid.classList.toggle("preview-collapsed", state.ui.previewCollapsed);
  }

  function getPanelHtml(panelId) {
    if (panelId === "overview") return renderOverview();
    if (panelId === "nodes") return renderNodes();
    if (panelId === "subscriptions") return renderSubscriptions();
    if (panelId === "groups") return renderGroups();
    if (panelId === "rules") return renderRules();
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
              ["1.14+", "1.14+ 推荐"],
              ["1.13+", "1.13+"],
              ["1.12+", "1.12+"],
            ])}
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
            ${nodeTags.length ? tagsRow("节点", nodeTags) : emptyState("还没有节点。可以导入 ss/vmess/vless/trojan/hysteria2/tuic 分享链接。")}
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
          <button class="icon-button" title="复制 JSON" aria-label="复制 JSON" data-action="copy-saved-config" data-id="${escapeAttr(item.id)}">⧉</button>
          <button class="icon-button" title="下载 JSON" aria-label="下载 JSON" data-action="download-saved-config" data-id="${escapeAttr(item.id)}">↧</button>
          <button class="danger-button" data-action="delete-saved-config" data-id="${escapeAttr(item.id)}">删除</button>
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
          <button class="danger-button" data-action="delete-saved-template" data-id="${escapeAttr(item.id)}">删除</button>
        </div>
      </article>
    `;
  }

  function renderNodes() {
    const visibleNodes = getVisibleNodes();
    const selectedCount = getSelectedNodeIds().length;
    const hasSelection = selectedCount > 0;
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
                ${selectField("当前文件夹", "ui.nodeFolderFilter", state.ui.nodeFolderFilter, nodeFolderFilterOptions(), "nodeFolderFilter")}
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
                    ? state.nodeFolders.map((folder) => renderNodeFolderRow(folder)).join("")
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
                      <span class="badge">${selectedCount}</span>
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
                    ? visibleNodes.map((node) => renderNodeRow(node)).join("")
                    : emptyState(state.nodes.length ? "当前文件夹没有节点。" : "没有节点。添加节点后 PROXY/AUTO 会自动包含它们。")
                }
              </div>
            </div>
            <div class="subpanel">
              <h4>粘贴分享链接或订阅内容</h4>
              <div class="field">
                <label for="importText">导入文本</label>
                <textarea id="importText" placeholder="支持分享链接、base64 订阅、sing-box JSON、mihomo/Clash YAML"></textarea>
                <small>可粘贴 ss/vmess/vless/trojan/hysteria2/tuic 链接，或包含 proxies: 的 mihomo YAML。浏览器无法跨域抓取的订阅，可以先复制订阅内容再粘贴。</small>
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

  function renderNodeFolderRow(folder) {
    const count = nodeFolderCount(folder.id);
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
          <button class="danger-button" data-action="delete-node-folder" data-id="${escapeAttr(folder.id)}">删除</button>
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
              <p>订阅链接会保存在工坊状态中；可尝试浏览器抓取，失败时请粘贴订阅返回内容。</p>
            </div>
            <button class="primary-button" data-action="add-subscription">新增订阅</button>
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

        <section>
          <div class="data-list">
            ${
              state.subscriptions.length
                ? state.subscriptions.map((sub) => renderSubscriptionRow(sub)).join("")
                : emptyState("还没有订阅。保存 URL 后可以随时复制、抓取或导出工坊状态。")
            }
          </div>
        </section>
      </div>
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
              <p>规则按顺序匹配，可上下移动。sing-box 1.11+ 会使用 action 字段。</p>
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
            ${checkboxField("启用 TUN", "settings.enableTun", state.settings.enableTun, "", "创建虚拟网卡接管系统流量。")}
            ${selectField("TUN stack", "settings.tunStack", state.settings.tunStack, [
              ["mixed", "mixed"],
              ["system", "system"],
              ["gvisor", "gvisor"],
            ], "", "选择 TUN 使用的网络栈。")}
            ${numberField("TUN MTU", "settings.tunMtu", state.settings.tunMtu, "", "虚拟网卡最大包大小，异常时可降到 1500。")}
            ${textField("TUN 地址", "settings.tunAddress", state.settings.tunAddress, "", "", "分配给 TUN 虚拟网卡的地址段。")}
            ${textField("UDP 超时", "settings.tunUdpTimeout", state.settings.tunUdpTimeout, "", "", "UDP 会话无数据后的清理时间。")}
            ${checkboxField("auto_route", "settings.autoRoute", state.settings.autoRoute, "", "自动把系统流量路由进 TUN。")}
            ${checkboxField("strict_route", "settings.strictRoute", state.settings.strictRoute, "", "避免 sing-box 自身连接绕回 TUN。")}
            ${checkboxField("endpoint_independent_nat", "settings.endpointIndependentNat", state.settings.endpointIndependentNat, "", "提升 UDP、游戏和 P2P 的 NAT 兼容性。")}
            ${checkboxField("流量嗅探", "settings.sniff", state.settings.sniff, "", "从 TLS/HTTP 中识别真实域名用于分流。")}
          </div>
        </section>

        <section>
          <div class="section-heading">
            <div>
              <h3>DNS</h3>
              <p>内置国内外 DNS 分流、Fake-IP、DNS hijack 和策略选择。</p>
            </div>
          </div>
          <div class="field-grid three">
            ${checkboxField("启用 DNS", "settings.enableDns", state.settings.enableDns, "", "使用 sing-box 内置 DNS 处理解析。")}
            ${selectField("解析策略", "settings.dnsStrategy", state.settings.dnsStrategy, strategyOptions.map((item) => [item.value, item.label]), "", "控制优先返回 IPv4 还是 IPv6。")}
            ${selectField("默认 DNS", "settings.dnsFinal", state.settings.dnsFinal, [
              ["remote", "remote"],
              ["local", "local"],
              ["bootstrap", "bootstrap"],
            ], "", "DNS 规则未命中时使用的服务器。")}
            ${selectField("域名解析器", "settings.defaultDomainResolver", state.settings.defaultDomainResolver, [
              ["bootstrap", "bootstrap"],
              ["local", "local"],
              ["remote", "remote"],
              ["", "关闭"],
            ], "", "路由规则需要解析域名时使用的 DNS。")}
            ${textField("国内 DNS", "settings.localDns", state.settings.localDns, "", "", "通常用于国内域名解析。")}
            ${textField("远程 DNS", "settings.remoteDns", state.settings.remoteDns, "", "", "通常用于代理域名解析。")}
            ${textField("Bootstrap DNS", "settings.bootstrapDns", state.settings.bootstrapDns, "", "", "用于解析 DNS 服务器自身域名。")}
            ${checkboxField("启用 hosts 自举", "settings.enableDnsHosts", state.settings.enableDnsHosts, "", "预置 DNS 域名到 IP，避免自举循环。")}
            ${textField("hosts 映射", "settings.dnsHosts", state.settings.dnsHosts, "", "", "格式如 dns.google=8.8.8.8,8.8.4.4。")}
            ${textField("DNS 超时", "settings.dnsTimeout", state.settings.dnsTimeout, "", "", "单次 DNS 查询等待上限。")}
            ${numberField("DNS 缓存容量", "settings.dnsCacheCapacity", state.settings.dnsCacheCapacity, "", "DNS 缓存最多保存的记录数。")}
            ${checkboxField("乐观 DNS 缓存", "settings.dnsOptimistic", state.settings.dnsOptimistic, "", "缓存过期时先返回旧结果提升响应速度。")}
            ${textField("乐观缓存时长", "settings.dnsOptimisticTimeout", state.settings.dnsOptimisticTimeout, "", "", "旧缓存可继续临时使用的时间。")}
            ${checkboxField("拒绝 IPv6 DNS", "settings.dnsRejectIpv6", state.settings.dnsRejectIpv6, "", "拒绝 AAAA/IPv6 解析，避免 IPv6 泄露或不可达。")}
            ${textField("拒绝查询类型", "settings.dnsRejectQueryTypes", state.settings.dnsRejectQueryTypes, "", "", "拒绝 SVCB/HTTPS/PTR 等不需要的查询。")}
            ${checkboxField("拒绝非 A/AAAA", "settings.dnsRejectNonAddressQueries", state.settings.dnsRejectNonAddressQueries, "", "只允许地址查询，减少额外 DNS 暴露。")}
            ${checkboxField("启用 Fake-IP", "settings.fakeIp", state.settings.fakeIp, "", "给域名返回假 IP，再由路由接管连接。")}
            ${textField("Fake-IP IPv4", "settings.fakeIpV4", state.settings.fakeIpV4, "", "", "Fake-IP 使用的 IPv4 地址池。")}
            ${textField("Fake-IP IPv6", "settings.fakeIpV6", state.settings.fakeIpV6, "", "", "Fake-IP 使用的 IPv6 地址池。")}
            ${numberField("Fake-IP TTL", "settings.fakeIpRewriteTtl", state.settings.fakeIpRewriteTtl, "", "客户端缓存 Fake-IP 结果的秒数。")}
            ${checkboxField("DNS hijack", "settings.dnsHijack", state.settings.dnsHijack, "", "劫持应用 DNS 请求到 sing-box DNS。")}
            ${checkboxField("阻断 QUIC", "settings.blockQuic", state.settings.blockQuic, "", "阻止 QUIC，让浏览器回退到 HTTPS/TCP。")}
            ${checkboxField("阻断 DNS 特殊端口", "settings.blockDnsPorts", state.settings.blockDnsPorts, "", "拦截 DoT/mDNS 等绕过内置 DNS 的流量。")}
            ${checkboxField("阻断 WebRTC/STUN", "settings.blockWebRtc", state.settings.blockWebRtc, "", "阻止 STUN/DTLS，降低真实 IP 泄露风险。")}
            ${checkboxField("私有 IP 直连", "settings.privateDirect", state.settings.privateDirect, "", "局域网和内网地址直接连接。")}
            ${checkboxField("Fake-IP 网段代理", "settings.fakeIpRoute", state.settings.fakeIpRoute, "", "把 Fake-IP 地址段转发到默认代理。")}
            ${checkboxField("UDP route-options", "settings.enableRouteOptions", state.settings.enableRouteOptions, "", "给 UDP 启用连接优化和禁用域名反解。")}
            ${checkboxField("显式 resolve 动作", "settings.enableResolveAction", state.settings.enableResolveAction, "", "在路由链后段显式触发 DNS 解析。")}
            ${selectField("规则集输出", "settings.ruleSetMode", ruleSetMode(), [
              ["offline", "离线安全"],
              ["local", "本地规则集"],
              ["remote", "远程规则集"],
            ], "", "选择跳过、本地读取或远程下载规则集。")}
            ${textField("本地规则集目录", "settings.localRuleSetBasePath", state.settings.localRuleSetBasePath, "", "", "本地 .srs 文件所在目录。")}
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
            ${checkboxField("启用 NTP", "settings.enableNtp", state.settings.enableNtp, "", "让 sing-box 定时同步时间。")}
            ${textField("NTP 服务器", "settings.ntpServer", state.settings.ntpServer, "", "", "用于校准时间的服务器。")}
            ${textField("NTP 间隔", "settings.ntpInterval", state.settings.ntpInterval, "", "", "两次时间同步之间的间隔。")}
            ${checkboxField("自动检测网卡", "settings.autoDetectInterface", state.settings.autoDetectInterface, "", "自动选择当前可用的出口网卡。")}
          </div>
        </section>
      </div>
    `;
  }

  function renderNodeRow(node) {
    const detail = [
      node.folderId ? `文件夹: ${nodeFolderName(node.folderId)}` : "未分类",
      node.server ? `${node.server}:${node.serverPort || ""}` : "",
      node.transportType && node.transportType !== "tcp" ? node.transportType : "",
      node.detour ? `链: ${node.detour}` : "",
      node.tlsEnabled ? "TLS" : "",
      node.source ? `来源: ${node.source}` : "",
    ].filter(Boolean);
    const checked = getSelectedNodeIds().includes(node.id);

    return `
      <article class="data-row" data-id="${escapeAttr(node.id)}">
        <div>
          <div class="row-title">
            <input class="node-select" type="checkbox" data-node-select="${escapeAttr(node.id)}" aria-label="选择 ${escapeAttr(node.tag)}" ${checked ? "checked" : ""} />
            <span class="badge blue">${escapeHtml(labelFor(outboundTypes, node.type))}</span>
            <strong>${escapeHtml(node.tag)}</strong>
          </div>
          <div class="row-meta">${detail.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          <button class="icon-button" title="编辑" aria-label="编辑" data-action="edit-node" data-id="${escapeAttr(node.id)}">✎</button>
          <button class="icon-button" title="复制" aria-label="复制" data-action="clone-node" data-id="${escapeAttr(node.id)}">⧉</button>
          <button class="danger-button" data-action="delete-node" data-id="${escapeAttr(node.id)}">删除</button>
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
            <span class="badge green">URL</span>
            <strong>${escapeHtml(sub.name || "未命名订阅")}</strong>
          </div>
          <div class="row-meta">
            <span>${escapeHtml(shorten(sub.url, 84))}</span>
            ${created ? `<span>${escapeHtml(created)}</span>` : ""}
          </div>
        </div>
        <div class="row-actions">
          <button class="ghost-button" data-action="fetch-subscription-id" data-id="${escapeAttr(sub.id)}">抓取</button>
          <button class="icon-button" title="复制 URL" aria-label="复制 URL" data-action="copy-subscription" data-id="${escapeAttr(sub.id)}">⧉</button>
          <button class="danger-button" data-action="delete-subscription" data-id="${escapeAttr(sub.id)}">删除</button>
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
          <button class="icon-button" title="上移" aria-label="上移" data-action="move-group" data-id="${escapeAttr(group.id)}" data-direction="-1">↑</button>
          <button class="icon-button" title="下移" aria-label="下移" data-action="move-group" data-id="${escapeAttr(group.id)}" data-direction="1">↓</button>
          <button class="icon-button" title="编辑" aria-label="编辑" data-action="edit-group" data-id="${escapeAttr(group.id)}">✎</button>
          <button class="danger-button" data-action="delete-group" data-id="${escapeAttr(group.id)}">删除</button>
        </div>
      </article>
    `;
  }

  function renderRuleSetRow(ruleSet) {
    const meta = [
      ruleSet.enabled ? "已启用" : "已停用",
      ruleSet.format || "source",
      ruleSet.type === "remote" ? shorten(ruleSet.url, 72) : ruleSet.type === "local" ? ruleSet.path : "inline",
    ].filter(Boolean);

    return `
      <article class="data-row" data-id="${escapeAttr(ruleSet.id)}">
        <div>
          <div class="row-title">
            <span class="badge ${ruleSet.type === "remote" ? "green" : "blue"}">${escapeHtml(ruleSet.type)}</span>
            <strong>${escapeHtml(ruleSet.tag)}</strong>
          </div>
          <div class="row-meta">${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          <button class="icon-button" title="编辑" aria-label="编辑" data-action="edit-ruleset" data-id="${escapeAttr(ruleSet.id)}">✎</button>
          <button class="icon-button" title="复制" aria-label="复制" data-action="clone-ruleset" data-id="${escapeAttr(ruleSet.id)}">⧉</button>
          <button class="danger-button" data-action="delete-ruleset" data-id="${escapeAttr(ruleSet.id)}">删除</button>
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
      <article class="data-row" data-id="${escapeAttr(rule.id)}">
        <div>
          <div class="row-title">
            <span class="badge ${rule.action === "reject" ? "red" : "blue"}">${escapeHtml(rule.action)}</span>
            <strong>${escapeHtml(rule.name || `规则 ${index + 1}`)}</strong>
          </div>
          <div class="row-meta">${meta.map((item) => `<span>${escapeHtml(item)}</span>`).join("")}</div>
        </div>
        <div class="row-actions">
          <button class="icon-button" title="上移" aria-label="上移" data-action="move-rule" data-id="${escapeAttr(rule.id)}" data-direction="-1">↑</button>
          <button class="icon-button" title="下移" aria-label="下移" data-action="move-rule" data-id="${escapeAttr(rule.id)}" data-direction="1">↓</button>
          <button class="icon-button" title="编辑" aria-label="编辑" data-action="edit-rule" data-id="${escapeAttr(rule.id)}">✎</button>
          <button class="danger-button" data-action="delete-rule" data-id="${escapeAttr(rule.id)}">删除</button>
        </div>
      </article>
    `;
  }

  function bindGlobalEvents() {
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("input", handleBoundInput);
    document.addEventListener("change", handleBoundInput);

    els.copyButton.addEventListener("click", copyConfig);
    els.formatButton.addEventListener("click", refreshPreview);
    els.downloadButton.addEventListener("click", downloadConfig);
    els.resetButton.addEventListener("click", resetState);
    els.importStateButton.addEventListener("click", () => els.stateInput.click());
    els.exportStateButton.addEventListener("click", exportState);
    els.collapsePreviewButton.addEventListener("click", () => {
      state.ui.previewCollapsed = !state.ui.previewCollapsed;
      render();
    });

    els.fileInput.addEventListener("change", handleImportFile);
    els.stateInput.addEventListener("change", handleStateFile);

    els.nodeForm.addEventListener("submit", saveNodeFromDialog);
    els.groupForm.addEventListener("submit", saveGroupFromDialog);
    els.ruleForm.addEventListener("submit", saveRuleFromDialog);
    els.ruleSetForm.addEventListener("submit", saveRuleSetFromDialog);
  }

  function bindPanelEvents() {
    // The document-level handlers read data-action/data-bind from freshly rendered panels.
  }

  function handleDocumentClick(event) {
    const button = event.target.closest("[data-action], .nav-button");
    if (!button) return;

    if (button.classList.contains("nav-button")) {
      state.ui.currentView = button.dataset.view;
      render();
      return;
    }

    const action = button.dataset.action;
    const id = button.dataset.id;

    const actions = {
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
      },
    };

    if (actions[action]) {
      actions[action]();
    }
  }

  function handleBoundInput(event) {
    const nodeSelect = event.target.closest("[data-node-select]");
    if (nodeSelect) {
      setNodeSelected(nodeSelect.dataset.nodeSelect, nodeSelect.checked);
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

    if (path.startsWith("ui.")) {
      render();
      return;
    }

    refreshPreview();
    refreshCounts();
    persistState();
  }

  function refreshPreview() {
    const config = buildConfig();
    const warnings = validateConfig(config);
    els.configPreview.textContent = JSON.stringify(config, null, 2);
    els.warningList.innerHTML = warnings.length
      ? warnings.map((warning) => `<div class="warning-item">${escapeHtml(warning)}</div>`).join("")
      : `<div class="warning-item ok">基础校验通过，JSON 可解析。</div>`;
    els.warningCount.textContent = String(warnings.length);
    els.profileSummary.textContent = `${state.meta.name} · ${state.nodes.length} 节点 · ${state.groups.filter((group) => group.enabled).length} 分组 · ${state.rules.filter((rule) => rule.enabled).length} 规则`;
  }

  function refreshCounts() {
    els.nodeCount.textContent = String(state.nodes.length);
    els.ruleCount.textContent = String(state.rules.filter((rule) => rule.enabled).length);
    renderNavigation();
  }

  function buildConfig() {
    const config = {
      log: {
        level: state.settings.logLevel || "info",
        timestamp: Boolean(state.settings.timestamp),
      },
      http_clients: buildHttpClients(),
      inbounds: buildInbounds(),
      outbounds: buildOutbounds(),
      route: buildRoute(),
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
        stack: state.settings.tunStack || "mixed",
      });
      if (state.settings.tunUdpTimeout) {
        inbounds[inbounds.length - 1].udp_timeout = state.settings.tunUdpTimeout;
      }
      if (state.settings.endpointIndependentNat) {
        inbounds[inbounds.length - 1].endpoint_independent_nat = true;
      }
    }

    return inbounds;
  }

  function buildOutbounds() {
    const nodeOutbounds = state.nodes.map(nodeToOutbound).filter(Boolean);
    const fixedOutbounds = [
      { type: "direct", tag: "DIRECT" },
    ];

    const groupOutbounds = state.groups
      .filter((group) => group.enabled)
      .map(groupToOutbound)
      .filter(Boolean);

    return [...nodeOutbounds, ...fixedOutbounds, ...groupOutbounds];
  }

  function buildHttpClients() {
    const hasRemoteRuleSets = ruleSetMode() === "remote" && activeRuleSets().some((ruleSet) => ruleSet.type === "remote");
    if (!hasRemoteRuleSets) return [];
    return [
      {
        tag: "rule-set-direct",
        version: 2,
      },
    ];
  }

  function buildRoute() {
    const rules = [];
    const inbounds = enabledInboundTags();

    if (state.settings.sniff && inbounds.length) {
      rules.push({
        inbound: inbounds,
        action: "sniff",
      });
    }

    if (state.settings.dnsHijack && state.settings.enableDns) {
      rules.push({
        protocol: "dns",
        action: "hijack-dns",
      });
    }

    if (state.settings.blockQuic) {
      rules.push({
        protocol: "quic",
        action: "reject",
      });
    }

    if (state.settings.blockDnsPorts) {
      rules.push({
        port: [853, 5353],
        action: "reject",
      });
    }

    if (state.settings.privateDirect) {
      rules.push({
        ip_is_private: true,
        action: "route",
        outbound: "DIRECT",
      });
    }

    if (state.settings.fakeIpRoute && state.settings.fakeIp) {
      rules.push({
        ip_cidr: [state.settings.fakeIpV4 || "198.18.0.0/15"],
        action: "route",
        outbound: routeOutboundOrFallback(state.settings.finalOutbound || "PROXY"),
      });
    }

    if (state.settings.blockWebRtc) {
      rules.push(
        {
          protocol: ["stun", "dtls"],
          action: "reject",
        },
        {
          type: "logical",
          mode: "or",
          rules: [
            {
              network: "udp",
              port: [3478, 5349, 5350, 19302, 10000],
            },
            {
              domain_regex: "^stun\\..+",
            },
            {
              domain_keyword: ["stun", "turn"],
            },
          ],
          action: "reject",
        },
      );
    }

    for (const rule of state.rules.filter((item) => item.enabled)) {
      const built = routeRuleToConfig(rule);
      if (built) rules.push(built);
    }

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

    if (state.settings.enableDns && state.settings.defaultDomainResolver) {
      route.default_domain_resolver = state.settings.defaultDomainResolver;
    }

    if (route.rule_set.some((ruleSet) => ruleSet.type === "remote")) {
      route.default_http_client = "rule-set-direct";
    }

    return route;
  }

  function buildDns() {
    const enabledRuleSetTags = activeRuleSetTags();
    const hosts = parseDnsHosts(state.settings.dnsHosts);
    const dnsServers = [];
    if (state.settings.enableDnsHosts && Object.keys(hosts).length) {
      dnsServers.push({
        tag: "hosts_fix",
        type: "hosts",
        predefined: hosts,
      });
    }
    const resolverTag = dnsServers.length ? "hosts_fix" : "bootstrap";
    dnsServers.push(
      dnsServerFromAddress("local", state.settings.localDns || "https://dns.alidns.com/dns-query", "DIRECT", resolverTag),
      dnsServerFromAddress("remote", state.settings.remoteDns || "tls://8.8.8.8", targetExists("PROXY") ? "PROXY" : "DIRECT", resolverTag),
      dnsServerFromAddress("bootstrap", state.settings.bootstrapDns || "223.5.5.5", "DIRECT", resolverTag),
    );
    const dns = {
      servers: dnsServers,
      rules: [],
      final: state.settings.dnsFinal || "remote",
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

    if (state.settings.dnsRejectIpv6) {
      dns.rules.push({
        ip_version: 6,
        action: "reject",
      });
    }

    const rejectQueryTypes = splitList(state.settings.dnsRejectQueryTypes);
    if (rejectQueryTypes.length) {
      dns.rules.push({
        query_type: rejectQueryTypes,
        action: "reject",
      });
    }

    if (enabledRuleSetTags.has("geosite-cn")) {
      dns.rules.push({
        rule_set: ["geosite-cn"],
        action: "route",
        server: "local",
      });
    }

    if (enabledRuleSetTags.has("geosite-geolocation-!cn")) {
      dns.rules.push({
        rule_set: ["geosite-geolocation-!cn"],
        action: "route",
        server: "remote",
      });
    }

    if (state.settings.fakeIp) {
      dns.servers.unshift({
        tag: "fakeip",
        type: "fakeip",
        inet4_range: state.settings.fakeIpV4 || "198.18.0.0/15",
        inet6_range: state.settings.fakeIpV6 || "fc00::/18",
      });
      dns.rules.push({
        query_type: ["A", "AAAA"],
        action: "route",
        server: "fakeip",
      });
      if (numberOr(state.settings.fakeIpRewriteTtl, 0) > 0) {
        dns.rules[dns.rules.length - 1].rewrite_ttl = numberOr(state.settings.fakeIpRewriteTtl, 300);
      }
    }

    if (state.settings.dnsRejectNonAddressQueries) {
      dns.rules.push({
        query_type: ["A", "AAAA"],
        invert: true,
        action: "reject",
      });
    }

    return dns;
  }

  function dnsServerFromAddress(tag, address, detour, domainResolver = "bootstrap") {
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

  function dnsNetworkServerFromUrl(tag, scheme, url, domainResolver = "bootstrap") {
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
      server.domain_resolver = domainResolver || "bootstrap";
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

  function nodeToOutbound(node) {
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
    } else if (node.type === "trojan" || node.type === "hysteria2") {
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
    }

    if (node.detour && node.detour !== "DIRECT" && node.detour !== node.tag) {
      base.detour = node.detour;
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

  function buildTls(node) {
    if (!node.tlsEnabled) return null;

    const tls = {
      enabled: true,
      server_name: node.serverName || node.server,
      insecure: Boolean(node.tlsInsecure),
    };

    const utlsFingerprint = normalizeUtlsFingerprint(node.utlsFingerprint);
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

  function groupToOutbound(group) {
    const outbounds = unique(resolveGroupMembers(group).filter((tag) => tag && tag !== group.tag));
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
    const mode = ruleSetMode();
    const outputType = ruleSet.type === "remote" && mode === "local" ? "local" : ruleSet.type || "remote";
    const base = {
      type: outputType,
      tag: ruleSet.tag,
      format: ruleSet.format || "binary",
    };

    if (outputType === "remote") {
      base.url = normalizeRuleSetUrl(ruleSet.url);
      base.http_client = "rule-set-direct";
      if (ruleSet.updateInterval) base.update_interval = ruleSet.updateInterval;
    } else if (outputType === "local") {
      base.path = ruleSet.path || localRuleSetPath(ruleSet);
    } else if (outputType === "inline") {
      base.rules = parseInlineRules(ruleSet.inlineRules);
      delete base.format;
    }

    removeEmpty(base);
    return base.tag ? base : null;
  }

  function activeRuleSets() {
    const mode = ruleSetMode();
    return state.ruleSets.filter((ruleSet) => {
      if (!ruleSet.enabled) return false;
      if (ruleSet.type !== "remote") return true;
      return mode === "remote" || mode === "local";
    });
  }

  function activeRuleSetTags() {
    return new Set(activeRuleSets().map((ruleSet) => ruleSet.tag));
  }

  function ruleSetMode() {
    if (["offline", "local", "remote"].includes(state.settings.ruleSetMode)) {
      return state.settings.ruleSetMode;
    }
    return state.settings.enableRemoteRuleSets ? "remote" : "offline";
  }

  function localRuleSetPath(ruleSet) {
    const base = String(state.settings.localRuleSetBasePath || "rule-set").trim().replace(/[\\\/]+$/g, "");
    const file = defaultLocalRuleSetPaths[ruleSet.tag] || `${sanitizeTag(ruleSet.tag || "ruleset")}.srs`;
    return base ? `${base}/${file}` : file;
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

  function validateConfig(config) {
    const warnings = [];
    const tags = config.outbounds.map((outbound) => outbound.tag).filter(Boolean);
    const duplicates = tags.filter((tag, index) => tags.indexOf(tag) !== index);
    const targetTags = new Set(tags);
    const ruleSetTags = new Set((config.route.rule_set || []).map((item) => item.tag));
    const disabledRemoteRuleSetTags = new Set(
      ruleSetMode() !== "offline"
        ? []
        : state.ruleSets.filter((ruleSet) => ruleSet.enabled && ruleSet.type === "remote").map((ruleSet) => ruleSet.tag),
    );

    if (!state.nodes.length) {
      warnings.push("尚未导入节点，PROXY/AUTO 分组只能回落到 DIRECT。");
    }

    if (!config.inbounds.length) {
      warnings.push("没有启用任何入站，客户端将无法接收本机流量。");
    }

    if (duplicates.length) {
      warnings.push(`存在重复 outbound tag: ${unique(duplicates).join(", ")}`);
    }

    for (const group of state.groups.filter((item) => item.enabled)) {
      const members = resolveGroupMembers(group);
      if (!members.length) {
        warnings.push(`分流组 ${group.tag} 没有成员，生成时会被跳过。`);
      }
      for (const member of members) {
        if (!targetTags.has(member) && !state.groups.some((item) => item.enabled && item.tag === member)) {
          warnings.push(`分流组 ${group.tag} 引用了不存在的成员 ${member}。`);
        }
      }
    }

    for (const rule of state.rules.filter((item) => item.enabled)) {
      if (rule.action === "route" && !targetTags.has(rule.outbound)) {
        warnings.push(`规则 ${rule.name || rule.id} 指向不存在的出站 ${rule.outbound}。`);
      }
      if (rule.conditionType === "rule_set") {
        for (const tag of splitList(rule.conditionValue)) {
          if (disabledRemoteRuleSetTags.has(tag)) continue;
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

    warnings.push(...validateSingBox114Compatibility(config));

    if (!targetTags.has(state.settings.finalOutbound)) {
      warnings.push(`最终出站 ${state.settings.finalOutbound} 不存在。`);
    }

    try {
      JSON.parse(JSON.stringify(config));
    } catch (error) {
      warnings.push(`配置无法序列化: ${error.message}`);
    }

    return unique(warnings);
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
        ${textField("flow", "dialog.flow", node.flow || "", "xtls-rprx-vision", "nodeFlow")}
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
      state.nodes[index] = node;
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
      method: valueOf("nodeMethod"),
      password: valueOf("nodePassword"),
      uuid: valueOf("nodeUuid"),
      security: valueOf("nodeSecurity") || "auto",
      alterId: Number(valueOf("nodeAlterId")) || 0,
      flow: valueOf("nodeFlow"),
      packetEncoding: valueOf("nodePacketEncoding") || "xudp",
      congestionControl: valueOf("nodeCongestion") || "bbr",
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
      uuid: "",
      password: "",
      method: "2022-blake3-aes-128-gcm",
      security: "auto",
      alterId: 0,
      flow: "",
      packetEncoding: "xudp",
      congestionControl: "bbr",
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
      multiplexEnabled: false,
      multiplexProtocol: "smux",
      multiplexMaxConnections: 4,
      source: "manual",
      folderId: defaultNodeFolderId(),
      ...overrides,
    };
  }

  function openGroupDialog(id) {
    currentGroupId = id || null;
    const group = id ? state.groups.find((item) => item.id === id) : createGroup();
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
      ${selectField("默认成员", "dialog.default", group.default || "", [["", "自动"], ...memberOptions.map((tag) => [tag, tag])], "groupDefault")}
      ${textField("测速 URL", "dialog.url", group.url || "https://www.gstatic.com/generate_204", "urltest 使用", "groupUrl")}
      ${textField("测速间隔", "dialog.interval", group.interval || "10m", "例如 10m", "groupInterval")}
      ${numberField("容差 ms", "dialog.tolerance", group.tolerance || 50, "groupTolerance")}
      ${checkboxField("切换时中断旧连接", "dialog.interrupt", Boolean(group.interruptExistConnections), "groupInterrupt")}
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
      members: Array.from(els.groupFormFields.querySelectorAll("[data-member]:checked")).map((item) => item.dataset.member),
      default: valueOf("groupDefault"),
      url: valueOf("groupUrl"),
      interval: valueOf("groupInterval"),
      tolerance: Number(valueOf("groupTolerance")) || 50,
      interruptExistConnections: checkedOf("groupInterrupt"),
    };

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
      ], "ruleSetType")}
      ${checkboxField("启用", "dialog.enabled", ruleSet.enabled !== false, "ruleSetEnabled")}
      ${selectField("格式", "dialog.format", ruleSet.format || "binary", [
        ["binary", "binary SRS"],
        ["source", "source JSON"],
      ], "ruleSetFormat")}
      ${textField("URL", "dialog.url", ruleSet.url || "", "remote 使用", "ruleSetUrl")}
      ${textField("本地路径", "dialog.path", ruleSet.path || "", "local 使用", "ruleSetPath")}
      ${selectField("下载 HTTP client", "dialog.downloadDetour", ruleSet.downloadDetour || "DIRECT", outboundTargetOptions(), "ruleSetDetour")}
      ${textField("更新间隔", "dialog.updateInterval", ruleSet.updateInterval || "1d", "例如 1d", "ruleSetUpdateInterval")}
      <div class="field full">
        <label for="ruleSetInline">内联规则 JSON</label>
        <textarea id="ruleSetInline" placeholder='[{"domain_suffix":["example.com"]}]'>${escapeHtml(ruleSet.inlineRules || "")}</textarea>
        <small>remote 类型会使用 sing-box 1.14 的 http_client 下载，默认直连并缓存。</small>
      </div>
    `;
  }

  function saveRuleSetFromDialog(event) {
    event.preventDefault();
    const ruleSet = {
      ...(currentRuleSetId ? state.ruleSets.find((item) => item.id === currentRuleSetId) : createRuleSet()),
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
    } else {
      state.ruleSets.push(ruleSet);
    }

    els.ruleSetDialog.close();
    render();
    showToast("规则集已保存");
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

  function importText(text, source) {
    const before = state.nodes.length;
    const parsed = parseImportText(text, source);
    const usedTags = new Set(state.nodes.map((node) => node.tag));
    const importedTagMap = new Map();

    for (const node of parsed.nodes) {
      node.id = uid("node");
      const originalTag = node.tag || `${node.type}-${usedTags.size + 1}`;
      node.tag = uniqueTagFromSet(originalTag, usedTags);
      usedTags.add(node.tag);
      importedTagMap.set(originalTag, node.tag);
    }

    for (const node of parsed.nodes) {
      if (node.detour && importedTagMap.has(node.detour)) {
        node.detour = importedTagMap.get(node.detour);
      }
      node.source = source || node.source || "import";
      state.nodes.push(normalizeNode(node));
    }

    const existingRuleSetTags = new Set(state.ruleSets.map((item) => item.tag));
    for (const ruleSet of parsed.ruleSets || []) {
      if (!existingRuleSetTags.has(ruleSet.tag)) {
        state.ruleSets.push({ ...createRuleSet(ruleSet), id: uid("ruleset") });
      }
    }

    return { added: state.nodes.length - before };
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
      .split(/\r?\n|\s+(?=(?:ss|vmess|vless|trojan|hysteria2|hy2|tuic|socks|http):\/\/)/)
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
      }))
      .filter((entry) => entry.node);
    const tagMap = new Map(entries.map((entry) => [entry.name, entry.node.tag]).filter(([name]) => name));
    for (const entry of entries) {
      if (entry.node.detour && tagMap.has(entry.node.detour)) {
        entry.node.detour = tagMap.get(entry.node.detour);
      }
    }
    return entries.map((entry) => entry.node);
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
    const lower = unquoted.toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
    if (["null", "~"].includes(lower)) return null;
    if (/^-?\d+(\.\d+)?$/.test(unquoted)) return Number(unquoted);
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
    const tlsEnabled = toBoolean(pick(proxy, ["tls"])) || Object.keys(realityOpts).length > 0 || ["trojan", "hysteria2", "tuic"].includes(type);
    const server = valueToText(pick(proxy, ["server", "address"]));
    const port = Number(pick(proxy, ["port", "server-port", "server_port"])) || defaultMihomoPort(type, tlsEnabled);

    const node = createNode({
      tag: valueToText(pick(proxy, ["name", "tag"])) || `${labelFor(outboundTypes, type)}-${server || "node"}`,
      type,
      server,
      serverPort: port,
      detour: valueToText(pick(proxy, ["dialer-proxy", "dialerProxy", "detour"])),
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
      node.flow = valueToText(pick(proxy, ["flow"]));
      node.packetEncoding = valueToText(pick(proxy, ["packet-encoding", "packetEncoding"])) || "xudp";
    } else if (type === "trojan" || type === "hysteria2") {
      node.password = valueToText(pick(proxy, ["password"]));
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
    };
    return map[value] || "";
  }

  function defaultMihomoPort(type, tlsEnabled) {
    if (tlsEnabled || ["trojan", "hysteria2", "tuic"].includes(type)) return 443;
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
        password: type === "trojan" || type === "hysteria2" ? decodeURIComponent(url.username || "") : decodeURIComponent(url.password || ""),
        username: type === "socks" || type === "http" ? decodeURIComponent(url.username || "") : "",
        transportType: normalizeTransportType(params.get("type") || params.get("transport") || "tcp"),
        path: params.get("path") || "",
        host: params.get("host") || "",
        serviceName: params.get("serviceName") || params.get("service_name") || "",
        tlsEnabled: isTlsEnabled(params, type),
        serverName: params.get("sni") || params.get("serverName") || params.get("peer") || "",
        tlsInsecure: ["1", "true"].includes((params.get("insecure") || params.get("allowInsecure") || "").toLowerCase()),
        flow: params.get("flow") || "",
        packetEncoding: params.get("packetEncoding") || params.get("packet_encoding") || "xudp",
        alpn: params.get("alpn") || "",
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
      uuid: outbound.uuid || "",
      password: outbound.password || "",
      method: outbound.method || "2022-blake3-aes-128-gcm",
      security: outbound.security || "auto",
      alterId: outbound.alter_id || 0,
      flow: outbound.flow || "",
      packetEncoding: outbound.packet_encoding || "xudp",
      congestionControl: outbound.congestion_control || "bbr",
      username: outbound.username || "",
      transportType: outbound.transport?.type || "tcp",
      path: outbound.transport?.path || "",
      host: outbound.transport?.headers?.Host || arrayToText(outbound.transport?.host) || "",
      serviceName: outbound.transport?.service_name || "",
      tlsEnabled: Boolean(outbound.tls?.enabled || outbound.tls),
      serverName: outbound.tls?.server_name || "",
      tlsInsecure: Boolean(outbound.tls?.insecure),
      utlsFingerprint: outbound.tls?.utls?.fingerprint || "",
      alpn: arrayToText(outbound.tls?.alpn),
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
    fetchSubscription(url);
  }

  function fetchSubscriptionById(id) {
    const sub = state.subscriptions.find((item) => item.id === id);
    if (!sub) return;
    fetchSubscription(sub.url);
  }

  async function fetchSubscription(url) {
    try {
      showToast("正在抓取订阅");
      const response = await fetch(url, {
        headers: {
          Accept: "text/plain, application/json;q=0.9, */*;q=0.8",
        },
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const text = await response.text();
      const result = importText(text, url);
      render();
      showToast(`订阅抓取完成，导入 ${result.added} 个节点`);
    } catch (error) {
      showToast(`抓取失败：${error.message}。可复制订阅内容后粘贴导入。`);
    }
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
    try {
      showToast("正在更新规则集中心");
      const response = await fetch(RULESET_HUB_URL, { cache: "no-store" });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      const hub = await response.json();
      state.rulesetHub = normalizeRulesetHub({ ...hub, updatedAt: new Date().toISOString() });
      state.ui.rulesetHubPage = 1;
      render();
      showToast(`规则集中心已更新：${state.rulesetHub.list.length} 项`);
    } catch (error) {
      showToast(`规则集中心更新失败：${error.message || error}`);
    }
  }

  function addHubRulesetFromButton(button, withRouteRule) {
    const entry = findRulesetHubEntry(button.dataset.rulesetType, button.dataset.rulesetName);
    if (!entry) {
      showToast("规则集中心条目不存在");
      return;
    }

    const format = button.dataset.format === "source" ? "source" : "binary";
    const ruleSet = ensureHubRuleset(entry, format);
    let routeCreated = false;

    if (withRouteRule) {
      routeCreated = ensureRouteRuleForRuleset(ruleSet, entry);
    }

    render();
    showToast(routeCreated ? "规则集和路由规则已添加" : "规则集已添加");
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
    for (const node of state.nodes) {
      let tag = sanitizeTag(node.tag || node.type);
      let next = tag;
      let counter = 2;
      while (seen.has(next)) {
        next = `${tag}-${counter++}`;
      }
      node.tag = next;
      seen.add(next);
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

    state.nodeFolders = state.nodeFolders.filter((item) => item.id !== id);
    for (const node of state.nodes) {
      if (node.folderId === id) node.folderId = "";
    }
    if (state.ui.nodeFolderFilter === id) state.ui.nodeFolderFilter = ALL_NODES_FOLDER;
    state.ui.selectedNodeIds = getSelectedNodeIds();
    render();
    showToast("文件夹已删除");
  }

  function selectVisibleNodes() {
    const visibleIds = getVisibleNodes().map((node) => node.id);
    state.ui.selectedNodeIds = unique([...getSelectedNodeIds(), ...visibleIds]);
    render();
  }

  function clearNodeSelection() {
    state.ui.selectedNodeIds = [];
    render();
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
    state.nodes = state.nodes.filter((node) => !selected.has(node.id));
    state.ui.selectedNodeIds = [];
    render();
    showToast("节点已删除");
  }

  function setNodeSelected(id, selected) {
    const ids = new Set(getSelectedNodeIds());
    if (selected) {
      ids.add(id);
    } else {
      ids.delete(id);
    }
    state.ui.selectedNodeIds = Array.from(ids);
    render();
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

  function copyConfig() {
    copyText(els.configPreview.textContent).then(() => showToast("配置已复制"));
  }

  function downloadConfig() {
    downloadJson("config.json", JSON.parse(els.configPreview.textContent));
  }

  function exportState() {
    downloadJson("singbox-webconfig-state.json", state);
  }

  function downloadJson(filename, value) {
    const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    URL.revokeObjectURL(link.href);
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

  function textField(label, bind, value, placeholder = "", id = "", help = "") {
    return `
      <div class="field">
        <label ${id ? `for="${escapeAttr(id)}"` : ""}>${fieldLabel(label, help)}</label>
        <input ${id ? `id="${escapeAttr(id)}"` : ""} type="text" value="${escapeAttr(value || "")}" placeholder="${escapeAttr(placeholder)}" data-bind="${escapeAttr(bind)}" />
      </div>
    `;
  }

  function numberField(label, bind, value, id = "", help = "") {
    return `
      <div class="field">
        <label ${id ? `for="${escapeAttr(id)}"` : ""}>${fieldLabel(label, help)}</label>
        <input ${id ? `id="${escapeAttr(id)}"` : ""} type="number" value="${escapeAttr(value ?? "")}" data-bind="${escapeAttr(bind)}" data-value-type="number" />
      </div>
    `;
  }

  function selectField(label, bind, value, options, id = "", help = "") {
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
            <span class="badge">${escapeHtml(label)}</span>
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
            <span class="badge">${escapeHtml(label)}</span>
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
      members.push(...state.nodes.map((node) => node.tag));
    }
    members.push(...(group.members || []));
    if (!members.length && group.tag !== "DIRECT") members.push("DIRECT");
    return unique(members.filter((member) => member && member !== "REJECT"));
  }

  function rulesUsingOutbound(tag) {
    return state.rules.filter((rule) => rule.enabled && rule.action === "route" && rule.outbound === tag);
  }

  function targetExists(tag) {
    return Boolean(outboundTargetOptions().some(([value]) => value === tag));
  }

  function routeOutboundOrFallback(tag) {
    return targetExists(tag) ? tag : "DIRECT";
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

  function isTlsEnabled(params, type) {
    const security = (params.get("security") || params.get("tls") || "").toLowerCase();
    if (["tls", "reality"].includes(security)) return true;
    if (["trojan", "hysteria2"].includes(type)) return true;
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
      savedConfigs: Array.isArray(next.savedConfigs) ? next.savedConfigs.map(normalizeSavedConfig).filter(Boolean) : [],
      savedTemplates: Array.isArray(next.savedTemplates) ? next.savedTemplates.map(normalizeSavedTemplate).filter(Boolean) : [],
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

    const nodeIds = new Set(merged.nodes.map((node) => node.id));
    merged.ui.selectedNodeIds = unique(Array.isArray(merged.ui.selectedNodeIds) ? merged.ui.selectedNodeIds : []).filter((id) => nodeIds.has(id));

    delete merged.settings.sniffOverrideDestination;
    delete merged.settings.includeDnsOutbound;

    if (!next.settings || !Object.prototype.hasOwnProperty.call(next.settings, "ruleSetMode")) {
      merged.settings.ruleSetMode = merged.settings.enableRemoteRuleSets ? "remote" : "offline";
    }
    if (!["offline", "local", "remote"].includes(merged.settings.ruleSetMode)) {
      merged.settings.ruleSetMode = "offline";
    }
    merged.settings.enableRemoteRuleSets = merged.settings.ruleSetMode === "remote";

    if (!["services", "legacy"].includes(merged.settings.apiMode)) {
      merged.settings.apiMode = "services";
    }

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
      uuid: "",
      password: "",
      method: "2022-blake3-aes-128-gcm",
      security: "auto",
      alterId: 0,
      flow: "",
      packetEncoding: "xudp",
      congestionControl: "bbr",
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

  function persistState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // Local storage can be unavailable in private windows.
    }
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

  function nodeFolderFilterOptions() {
    return [
      [ALL_NODES_FOLDER, `全部节点 (${state.nodes.length})`],
      [UNCATEGORIZED_FOLDER, `未分类 (${nodeFolderCount("")})`],
      ...state.nodeFolders.map((folder) => [folder.id, `${folder.name} (${nodeFolderCount(folder.id)})`]),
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

  function getRulesetHubFilteredList() {
    const keyword = String(state.ui.rulesetHubKeyword || "").trim().toLowerCase();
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
      <button class="icon-button" data-action="prev-ruleset-hub-page" title="上一页" aria-label="上一页" ${page <= 1 ? "disabled" : ""}>←</button>
      <span class="badge">${page} / ${total}</span>
      <button class="icon-button" data-action="next-ruleset-hub-page" title="下一页" aria-label="下一页" ${page >= total ? "disabled" : ""}>→</button>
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
    if (state.settings.enableTun) parts.push(`TUN ${state.settings.tunStack}`);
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
      importText,
      buildConfig,
      parseMihomoYaml,
      updateSettings(values) {
        state.settings = { ...state.settings, ...values };
        refreshPreview();
      },
    };
  }
})();
