(function () {
  "use strict";

  window.__DNS_WIKI_DATA__ = {
    title: "sing-box 1.14 DNS 配置 Wiki",
    description: "围绕 hosts_fix、local-dns、fakeip、ggdns 与 backup-dns 架构，说明 DNS 配置、规则动作、路由联动和排错方法。",
    version: "适用 sing-box 1.14.x，含 1.15.x 补充",
    updated: "2026-07-11",
    sections: [
      {
        id: "architecture",
        title: "架构总览",
        lead: "这套架构把 DNS 自举、本地解析、代理解析、Fake-IP 和响应检查拆成独立职责，启动时更容易定位循环、污染和规则集问题。",
        html: `
          <div class="wiki-flow" aria-label="DNS 请求处理流程">
            <div class="wiki-flow-step"><strong>1. 接收查询</strong><span>系统代理或 TUN 流量经 <code>hijack-dns</code> 进入 sing-box DNS。</span></div>
            <div class="wiki-flow-step"><strong>2. 匹配规则</strong><span>按顺序检查查询类型、规则集、域名条件和响应条件。</span></div>
            <div class="wiki-flow-step"><strong>3. 选择服务器</strong><span>本地域名走 <code>local-dns</code>，代理域名走 <code>fakeip</code>，真实解析走 <code>ggdns</code>。</span></div>
            <div class="wiki-flow-step"><strong>4. 自举连接</strong><span><code>hosts_fix</code> 直接提供 DoH 域名 IP，避免 DNS 服务器解析自身造成循环。</span></div>
            <div class="wiki-flow-step"><strong>5. 返回或检查</strong><span><code>route</code> 直接返回结果；<code>evaluate</code> 保存结果供后续 <code>match_response</code> 检查。</span></div>
          </div>
          <div class="wiki-note">
            <strong>最重要的三个引用关系</strong>
            <p>DNS rule 的 <code>server</code> 必须指向 <code>dns.servers[].tag</code>；网络 DNS server 的 <code>domain_resolver</code> 也必须指向有效 DNS tag；DNS rule 的 <code>rule_set</code> 必须存在于 <code>route.rule_set</code>。</p>
          </div>
        `,
      },
      {
        id: "route-safety",
        title: "DNS 劫持、NTP 与端口防火墙",
        lead: "路由层需要先接管 DNS 和 NTP，再处理泄漏防护与端口拒绝；顺序错误可能造成误拦或绕过。",
        html: `
          <pre><code>[
  {
    "type": "logical",
    "mode": "or",
    "rules": [{ "port": 53 }, { "protocol": "dns" }],
    "action": "hijack-dns"
  },
  {
    "type": "logical",
    "mode": "or",
    "rules": [{ "protocol": "ntp" }, { "network": "udp", "port": 123 }],
    "action": "route",
    "outbound": "DIRECT"
  },
  {
    "network": "tcp",
    "port_range": ["6881:6889"],
    "action": "reject"
  }
]</code></pre>
          <p>DNS 劫持默认同时匹配端口 53 和协议识别结果，避免只依赖嗅探。NTP 例外也同时匹配协议与 UDP/123，并且必须显式写入 <code>action: "route"</code>。</p>
          <div class="wiki-note">
            <strong>默认防火墙采用最小干预</strong>
            <p>只启用 BT/PT、木马/后门和 VPN 隧道三类高风险端口。TCP/UDP 80/443、DNS、NTP、QUIC、STUN/TURN、语音和游戏端口不会被默认加入。VPN 分类可能影响合法 VPN 客户端，因此可以独立关闭。</p>
          </div>
          <p>推荐顺序为：sniff → DNS hijack → STUN/DTLS 防护 → NTP → DoH/DoT/mDNS、QUIC 处理 → 私有/模式/Fake-IP → 用户规则 → 高危端口防火墙 → route-options → resolve → final。全局端口防火墙位于普通用户规则之前。</p>
        `,
      },
      {
        id: "complete-example",
        title: "完整架构示例",
        lead: "下面示例展示五个 DNS server、查询规则、evaluate 响应检查，以及与 route/cache_file 的必要联动。",
        html: `
          <pre><code>{
  "dns": {
    "servers": [
      {
        "type": "hosts",
        "tag": "hosts_fix",
        "predefined": {
          "dns.google": ["8.8.8.8", "8.8.4.4"],
          "cloudflare-dns.com": ["1.1.1.1", "1.0.0.1"]
        }
      },
      {
        "type": "local",
        "tag": "local-dns"
      },
      {
        "type": "fakeip",
        "tag": "fakeip",
        "inet4_range": "198.18.0.0/15",
        "inet6_range": "fc00::/18"
      },
      {
        "type": "https",
        "tag": "ggdns",
        "server": "dns.google",
        "path": "/dns-query",
        "detour": "PROXY",
        "domain_resolver": "hosts_fix"
      },
      {
        "type": "https",
        "tag": "backup-dns",
        "server": "cloudflare-dns.com",
        "path": "/dns-query",
        "detour": "PROXY",
        "domain_resolver": "hosts_fix"
      }
    ],
    "rules": [
      {
        "ip_version": 6,
        "action": "reject"
      },
      {
        "query_type": ["SVCB", "HTTPS", "PTR"],
        "action": "reject"
      },
      {
        "rule_set": ["private", "cn", "microsoft-cn", "apple-cn", "games-cn"],
        "action": "route",
        "server": "local-dns"
      },
      {
        "rule_set": ["Google", "fcm", "Android", "proxy", "gfw", "ai"],
        "action": "route",
        "server": "fakeip",
        "rewrite_ttl": 300
      },
      {
        "rule_set": ["httpDNS", "DNSreject", "ads"],
        "action": "reject"
      },
      {
        "rule_set": ["games", "networktest", "fakeip-filter"],
        "action": "evaluate",
        "server": "ggdns"
      },
      {
        "rule_set": ["games", "networktest", "fakeip-filter"],
        "match_response": true,
        "ip_is_private": true,
        "action": "reject"
      },
      {
        "query_type": ["A", "AAAA"],
        "invert": true,
        "action": "reject"
      }
    ],
    "final": "ggdns",
    "strategy": "prefer_ipv4",
    "timeout": "3s",
    "cache_capacity": 16384,
    "optimistic": {
      "enabled": true,
      "timeout": "5m"
    }
  },
  "route": {
    "default_domain_resolver": "local-dns",
    "rules": [
      {
        "type": "logical",
        "mode": "or",
        "rules": [{ "port": 53 }, { "protocol": "dns" }],
        "action": "hijack-dns"
      },
      {
        "ip_cidr": ["198.18.0.0/15"],
        "action": "route",
        "outbound": "PROXY"
      }
    ]
  },
  "experimental": {
    "cache_file": {
      "enabled": true,
      "store_dns": true,
      "store_fakeip": true
    }
  }
}</code></pre>
          <div class="wiki-warning">
            <strong>示例里的规则集名称不是内置魔法值</strong>
            <p><code>private</code>、<code>Google</code>、<code>games</code> 等 tag 必须由你的 <code>route.rule_set</code> 实际定义，名称区分大小写。未加载的规则集不能被 DNS rule 引用。</p>
          </div>
        `,
      },
      {
        id: "top-level",
        title: "dns 顶层字段",
        lead: "顶层字段决定服务器列表、规则顺序、默认解析策略和缓存行为。",
        html: `
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>字段</th><th>作用</th><th>建议</th></tr></thead>
              <tbody>
                <tr><td><code>servers</code></td><td>DNS server 列表，每个 server 通过唯一 <code>tag</code> 被规则引用。</td><td>至少配置一个可用 server。</td></tr>
                <tr><td><code>rules</code></td><td>从上到下匹配 DNS 请求；部分 action 会终止匹配，<code>evaluate</code> 不会。</td><td>拒绝规则放前面，兜底规则放后面。</td></tr>
                <tr><td><code>final</code></td><td>所有规则未命中时使用的 DNS server tag；为空时使用第一个 server。</td><td>本架构使用 <code>ggdns</code>。</td></tr>
                <tr><td><code>strategy</code></td><td>默认域名解析策略：<code>prefer_ipv4</code>、<code>prefer_ipv6</code>、<code>ipv4_only</code>、<code>ipv6_only</code>。</td><td>多数桌面网络使用 <code>prefer_ipv4</code>。</td></tr>
                <tr><td><code>disable_cache</code></td><td>完全关闭 DNS 缓存。</td><td>通常保持 false；与 optimistic 冲突。</td></tr>
                <tr><td><code>disable_expire</code></td><td>不让缓存按 TTL 过期。</td><td>通常不启用；与 optimistic 冲突。</td></tr>
                <tr><td><code>cache_capacity</code></td><td>LRU 缓存容量，低于 1024 的值会被忽略。</td><td>桌面模板可用 4096 到 16384。</td></tr>
                <tr><td><code>optimistic</code></td><td>1.14+ 乐观缓存。过期记录在允许窗口内先返回旧值，同时后台刷新。</td><td>可使用对象设置 <code>enabled</code> 和 <code>timeout</code>。</td></tr>
                <tr><td><code>timeout</code></td><td>1.14+ 每次 DNS 查询的默认超时。</td><td>常用 <code>3s</code> 到 <code>10s</code>。</td></tr>
                <tr><td><code>reverse_mapping</code></td><td>保存 IP 到域名的反向映射，供需要域名信息的平台/功能使用。</td><td>仅在明确需要时开启。</td></tr>
                <tr><td><code>client_subnet</code></td><td>为查询追加 EDNS Client Subnet，可影响 CDN 地域结果。</td><td>可能暴露网络位置，默认留空。</td></tr>
              </tbody>
            </table>
          </div>
          <div class="wiki-danger">
            <strong>1.14 不应继续生成的字段</strong>
            <p><code>dns.independent_cache</code> 已弃用；旧的顶层 <code>dns.fakeip</code> 应迁移为 <code>type: "fakeip"</code> 的 DNS server。不要为了继续使用旧字段而长期依赖兼容环境变量。</p>
          </div>
        `,
      },
      {
        id: "server-types",
        title: "DNS server 类型与通用字段",
        lead: "1.14 使用按类型拆分的新 server 格式，不再用一个 legacy address 字符串承载所有协议。",
        html: `
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>类型</th><th>用途</th><th>本架构</th></tr></thead>
              <tbody>
                <tr><td><code>local</code></td><td>调用系统、本机或平台提供的本地解析能力。</td><td><code>local-dns</code></td></tr>
                <tr><td><code>hosts</code></td><td>返回预定义或 hosts 文件中的记录，适合自举和固定映射。</td><td><code>hosts_fix</code></td></tr>
                <tr><td><code>udp</code> / <code>tcp</code></td><td>传统明文 DNS。</td><td>可替换本地或备用 DNS。</td></tr>
                <tr><td><code>tls</code></td><td>DNS over TLS。</td><td>可替换远程 DNS。</td></tr>
                <tr><td><code>https</code></td><td>DNS over HTTPS。</td><td><code>ggdns</code>、<code>backup-dns</code></td></tr>
                <tr><td><code>quic</code> / <code>h3</code></td><td>DoQ 或 HTTP/3 DNS。</td><td>需要网络和出站支持。</td></tr>
                <tr><td><code>dhcp</code></td><td>从指定接口的 DHCP 获取 DNS。</td><td>特殊局域网场景。</td></tr>
                <tr><td><code>mdns</code></td><td>处理 mDNS 与 <code>.local</code> 域名。</td><td>局域网设备发现。</td></tr>
                <tr><td><code>fakeip</code></td><td>从保留地址池分配假 IP，让后续连接可被透明路由。</td><td><code>fakeip</code></td></tr>
                <tr><td><code>tailscale</code></td><td>对接 Tailscale MagicDNS。</td><td>按需使用。</td></tr>
                <tr><td><code>resolved</code></td><td>对接 systemd-resolved 的 split DNS。</td><td>Linux 按需使用。</td></tr>
              </tbody>
            </table>
          </div>
          <h4>网络 DNS server 常用字段</h4>
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>字段</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td><code>type</code></td><td>协议类型，例如 <code>https</code>、<code>tls</code>、<code>udp</code>。</td></tr>
                <tr><td><code>tag</code></td><td>唯一标识，供 <code>final</code>、DNS rule 和 <code>domain_resolver</code> 引用。</td></tr>
                <tr><td><code>server</code></td><td>服务器 IP 或域名。使用域名时必须考虑自举解析。</td></tr>
                <tr><td><code>server_port</code></td><td>覆盖协议默认端口。</td></tr>
                <tr><td><code>path</code></td><td>DoH/H3 请求路径，常用 <code>/dns-query</code>。</td></tr>
                <tr><td><code>detour</code></td><td>连接该 DNS server 时使用的 outbound tag。</td></tr>
                <tr><td><code>domain_resolver</code></td><td>解析 <code>server</code> 域名本身所使用的 DNS server tag。</td></tr>
              </tbody>
            </table>
          </div>
          <div class="wiki-warning">
            <strong>DIRECT 不应写成空 detour</strong>
            <p>当 DNS 服务器需要直连时直接省略 <code>detour</code>。写入空 direct outbound 或无意义的 DIRECT detour，可能出现 <code>detour to an empty direct outbound makes no sense</code>。</p>
          </div>
        `,
      },
      {
        id: "architecture-servers",
        title: "五个架构服务器",
        lead: "每个 tag 只负责一类任务，能减少循环依赖，也方便从日志中识别故障点。",
        html: `
          <h4><code>hosts_fix</code>：DNS 自举</h4>
          <p><code>type: "hosts"</code> 的 <code>predefined</code> 保存 DoH 域名到 IP 的固定映射。连接 <code>dns.google</code> 前不再发起额外 DNS 查询，从根源上切断“代理需要 DNS、DNS 又需要代理”的循环。</p>
          <pre><code>{
  "type": "hosts",
  "tag": "hosts_fix",
  "predefined": {
    "dns.google": ["8.8.8.8", "8.8.4.4"],
    "cloudflare-dns.com": ["1.1.1.1", "1.0.0.1"]
  }
}</code></pre>

          <h4><code>local-dns</code>：本地和局域网解析</h4>
          <p><code>type: "local"</code> 使用系统可用的本地解析能力，适合国内 CDN、路由器域名、公司内网和局域网服务。它也适合作为 <code>route.default_domain_resolver</code>，避免代理节点初始化依赖远程 DNS。</p>

          <h4><code>fakeip</code>：透明代理地址池</h4>
          <p>Fake-IP server 返回保留网段中的地址，而不是目标真实地址。常见 IPv4 网段为 <code>198.18.0.0/15</code>。它必须与 route 中的 Fake-IP 网段代理规则、DNS hijack 和 cache file 配合。</p>

          <h4><code>ggdns</code>：代理主 DNS</h4>
          <p>主远程 DoH 通过 <code>PROXY</code> 出站访问，使用 <code>hosts_fix</code> 解析自身域名。它承担默认真实解析和 <code>evaluate</code> 查询。</p>

          <h4><code>backup-dns</code>：备用远程 DNS</h4>
          <p>备用 DNS 不会自动在主 DNS 超时时接管，除非规则或 <code>final</code> 明确选择它。它的价值是提供可切换的独立 server tag，而不是自动 failover 机制。</p>
        `,
      },
      {
        id: "rule-fields",
        title: "DNS rule 匹配字段",
        lead: "DNS rule 的条件和 route rule 相似，但额外区分“查询匹配”和“已解析响应匹配”。规则顺序非常重要。",
        html: `
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>分类</th><th>字段</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td>逻辑</td><td><code>type</code>、<code>mode</code>、<code>rules</code></td><td>构造 logical and/or 子规则；<code>evaluate</code> 只能用于顶层规则。</td></tr>
                <tr><td>查询</td><td><code>ip_version</code></td><td>4 对应 A，6 对应 AAAA。</td></tr>
                <tr><td>查询</td><td><code>query_type</code></td><td>匹配 A、AAAA、HTTPS、SVCB、PTR 等记录类型，也可使用数值类型。</td></tr>
                <tr><td>连接</td><td><code>inbound</code>、<code>network</code>、<code>auth_user</code>、<code>protocol</code></td><td>按来源入站、TCP/UDP、认证用户或嗅探协议匹配。</td></tr>
                <tr><td>域名</td><td><code>domain</code>、<code>domain_suffix</code>、<code>domain_keyword</code>、<code>domain_regex</code></td><td>按完整域名、后缀、关键词或正则匹配原始查询。</td></tr>
                <tr><td>来源</td><td><code>source_ip_cidr</code>、<code>source_ip_is_private</code>、<code>source_port</code>、<code>source_port_range</code></td><td>按 DNS 客户端来源匹配。</td></tr>
                <tr><td>目标</td><td><code>port</code>、<code>port_range</code></td><td>按目标端口匹配。</td></tr>
                <tr><td>进程</td><td><code>process_name</code>、<code>process_path</code>、<code>process_path_regex</code></td><td>桌面平台按发起查询的进程匹配。</td></tr>
                <tr><td>应用/用户</td><td><code>package_name</code>、<code>package_name_regex</code>、<code>user</code>、<code>user_id</code></td><td>Android 包名或 Linux 用户条件。</td></tr>
                <tr><td>网络状态</td><td><code>clash_mode</code>、<code>network_type</code>、<code>network_is_expensive</code>、<code>network_is_constrained</code></td><td>按 Clash 模式、Wi-Fi/蜂窝网络和受限网络匹配。</td></tr>
                <tr><td>接口/设备</td><td><code>interface_address</code>、<code>network_interface_address</code>、<code>default_interface_address</code>、<code>source_mac_address</code>、<code>source_hostname</code></td><td>部分字段依赖平台和邻居解析能力。</td></tr>
                <tr><td>系统 DNS（1.15+）</td><td><code>dns_server_address</code>、<code>dns_search_domain</code></td><td>匹配系统、DHCP 或 VPN 下发的 DNS 服务器地址与搜索域，1.15.0-alpha.8 起在 route rule 与 DNS rule 中可用；可通过规则页的原始 JSON 条件添加。</td></tr>
                <tr><td>DNS 偏好</td><td><code>preferred_by</code></td><td>匹配 hosts、local、mdns、tailscale、resolved 等 server 偏好的域名。</td></tr>
                <tr><td>Wi-Fi</td><td><code>wifi_ssid</code>、<code>wifi_bssid</code></td><td>按当前无线网络匹配，支持范围取决于平台。</td></tr>
                <tr><td>规则集</td><td><code>rule_set</code>、<code>rule_set_ip_cidr_match_source</code></td><td>引用 route.rule_set；后者让规则集中的 IP CIDR 匹配来源 IP。</td></tr>
                <tr><td>控制</td><td><code>invert</code></td><td>反转整条规则的匹配结果。</td></tr>
                <tr><td>响应</td><td><code>match_response</code></td><td>改为匹配前面 <code>evaluate</code> 保存的响应。</td></tr>
                <tr><td>响应</td><td><code>ip_cidr</code>、<code>ip_is_private</code>、<code>ip_accept_any</code></td><td>检查响应地址；1.14 应配合 <code>match_response: true</code> 使用。</td></tr>
                <tr><td>响应</td><td><code>response_rcode</code>、<code>response_answer</code>、<code>response_ns</code>、<code>response_extra</code></td><td>检查响应码以及 answer、NS、extra 记录。</td></tr>
                <tr><td>动作</td><td><code>action</code></td><td>1.14 配置中必填，选择 route/evaluate/respond/route-options/reject/predefined。</td></tr>
              </tbody>
            </table>
          </div>
          <div class="wiki-danger">
            <strong>1.14 地址过滤迁移</strong>
            <p>旧式把 <code>ip_cidr</code>、<code>ip_is_private</code> 直接当地址过滤字段的写法已弃用。新写法先用顶层 <code>evaluate</code> 获取响应，再由后续 <code>match_response: true</code> 规则检查响应。</p>
          </div>
        `,
      },
      {
        id: "rule-actions",
        title: "DNS rule action",
        lead: "从 1.11 起 DNS 动作逐步从旧字段迁移到 action；1.14 新增 evaluate、respond、单次超时和乐观缓存控制。",
        html: `
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>action</th><th>是否终止</th><th>用途</th></tr></thead>
              <tbody>
                <tr><td><code>route</code></td><td>是</td><td>把查询交给指定 <code>server</code> 并返回结果。</td></tr>
                <tr><td><code>evaluate</code></td><td>否</td><td>向指定 server 查询并保存响应，供后续响应规则匹配。</td></tr>
                <tr><td><code>respond</code></td><td>是</td><td>直接返回前面 evaluate 保存的响应，不再发起查询。</td></tr>
                <tr><td><code>route-options</code></td><td>否</td><td>为后续 DNS 路由设置缓存、TTL、超时和 client subnet 选项。</td></tr>
                <tr><td><code>reject</code></td><td>是</td><td>以 REFUSED 拒绝或直接 drop 请求。</td></tr>
                <tr><td><code>predefined</code></td><td>是</td><td>返回预定义 rcode 和 DNS 记录。</td></tr>
              </tbody>
            </table>
          </div>
          <h4>route / evaluate / route-options 共享选项</h4>
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>字段</th><th>说明</th></tr></thead>
              <tbody>
                <tr><td><code>server</code></td><td>route/evaluate 必填，目标 DNS server tag。</td></tr>
                <tr><td><code>disable_cache</code></td><td>本次查询不读取也不保存缓存。</td></tr>
                <tr><td><code>disable_optimistic_cache</code></td><td>1.14+，仅对本次查询禁用乐观缓存。</td></tr>
                <tr><td><code>rewrite_ttl</code></td><td>重写返回记录 TTL，Fake-IP 常用 300 秒。</td></tr>
                <tr><td><code>timeout</code></td><td>1.14+，覆盖顶层 <code>dns.timeout</code>。</td></tr>
                <tr><td><code>client_subnet</code></td><td>覆盖顶层 EDNS Client Subnet。</td></tr>
                <tr><td><code>strategy</code></td><td>DNS rule action 中已于 1.14 弃用，计划在 1.16 移除。</td></tr>
              </tbody>
            </table>
          </div>
          <h4>reject 选项</h4>
          <p><code>method: "default"</code> 返回 REFUSED；<code>method: "drop"</code> 丢弃请求。<code>no_drop</code> 可禁止高频触发时临时切换为 drop。</p>
          <h4>predefined 选项</h4>
          <p><code>rcode</code> 支持 NOERROR、FORMERR、SERVFAIL、NXDOMAIN、NOTIMP、REFUSED；<code>answer</code>、<code>ns</code>、<code>extra</code> 使用文本 DNS 记录格式。</p>
        `,
      },
      {
        id: "ruleset-routing",
        title: "规则集与 DNS 分流",
        lead: "规则集负责描述域名集合，DNS rule 决定这些集合使用哪个解析动作。它们与普通 route 分流有关联，但不是同一条规则。",
        html: `
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>规则组</th><th>示例 tag</th><th>DNS 行为</th><th>原因</th></tr></thead>
              <tbody>
                <tr><td>本地/国内</td><td><code>private</code>、<code>cn</code>、<code>microsoft-cn</code>、<code>apple-cn</code>、<code>games-cn</code></td><td><code>route local-dns</code></td><td>获得内网结果或国内 CDN 地址。</td></tr>
                <tr><td>代理/Fake-IP</td><td><code>Google</code>、<code>fcm</code>、<code>Android</code>、<code>proxy</code>、<code>gfw</code>、<code>ai</code></td><td><code>route fakeip</code></td><td>让连接进入 Fake-IP 路由并走代理。</td></tr>
                <tr><td>广告/绕过</td><td><code>httpDNS</code>、<code>DNSreject</code>、<code>ads</code></td><td><code>reject</code></td><td>阻断广告和应用内置 HTTP DNS 绕过。</td></tr>
                <tr><td>真实 IP 需求</td><td><code>games</code>、<code>networktest</code>、<code>fakeip-filter</code></td><td><code>evaluate ggdns</code></td><td>游戏、网络检测等场景可能不兼容 Fake-IP。</td></tr>
              </tbody>
            </table>
          </div>
          <div class="wiki-note">
            <strong>规则页类型是唯一真相源</strong>
            <p>remote 规则集始终输出 URL/http_client，local 始终输出 path，inline 始终输出 rules。DNS 页只从规则页已经添加的 tag 中选择，不会改变规则集类型。</p>
          </div>
          <p>DNS 分流只决定“域名如何解析”。连接最终走 DIRECT、PROXY、AI 或 MEDIA，仍由 <code>route.rules</code> 和 outbound 分组决定。两边应使用相同的规则集意图，否则可能出现 DNS 走本地、连接却走代理，或 DNS 返回 Fake-IP 但 route 没有接管 Fake-IP 网段。</p>
        `,
      },
      {
        id: "fakeip-linkage",
        title: "Fake-IP 的四层联动",
        lead: "Fake-IP 不是单独打开一个 server 就能工作，它同时依赖 DNS、路由、入口劫持和持久化。",
        html: `
          <ol>
            <li><strong>DNS server：</strong>定义 <code>type: "fakeip"</code> 和地址池。</li>
            <li><strong>DNS rule：</strong>把需要代理的 A/AAAA 查询 route 到 <code>fakeip</code>。</li>
            <li><strong>route rule：</strong>把 <code>198.18.0.0/15</code> 等 Fake-IP 网段 route 到代理出站。</li>
            <li><strong>cache file：</strong>启用 <code>store_fakeip</code> 保存域名与假 IP 映射，避免重启后映射丢失。</li>
          </ol>
          <div class="wiki-warning">
            <strong>常见断链</strong>
            <p>只生成 Fake-IP DNS server、但没有 Fake-IP DNS rule 时不会返回假 IP；返回了假 IP、但 route 没有代理该网段时连接会失败；系统 DNS 没有被 hijack 时，应用可能完全绕过这套逻辑。</p>
          </div>
          <p>游戏通常对 UDP、真实 IP 校验、NAT 类型和系统代理支持更敏感。需要真实 IP 的游戏规则应进入 <code>evaluate</code>/<code>ggdns</code> 或 Fake-IP 过滤组，而不是统一返回 Fake-IP。</p>
        `,
      },
      {
        id: "cache-performance",
        title: "缓存、超时与性能",
        lead: "DNS 性能问题通常不是“换一个 DNS 地址”就能解决，缓存策略和远程链路同样重要。",
        html: `
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>设置</th><th>影响</th><th>建议</th></tr></thead>
              <tbody>
                <tr><td><code>cache_capacity</code></td><td>容量过小会频繁淘汰，过大则增加内存占用。</td><td>桌面端 4096-16384。</td></tr>
                <tr><td><code>optimistic</code></td><td>降低过期缓存刷新造成的首包等待。</td><td>网络稳定时开启，timeout 不宜无限长。</td></tr>
                <tr><td><code>dns.timeout</code></td><td>控制所有查询的默认等待时间。</td><td>代理 DoH 常用 3s-10s。</td></tr>
                <tr><td>action <code>timeout</code></td><td>对特定规则覆盖全局超时。</td><td>网络检测可更短，慢速远程 DNS 可更长。</td></tr>
                <tr><td><code>rewrite_ttl</code></td><td>控制客户端缓存响应的时间。</td><td>Fake-IP 常用 300；真实 DNS 谨慎重写。</td></tr>
                <tr><td><code>store_dns</code></td><td>把 DNS 缓存持久化到 cache file。</td><td>桌面长期运行配置可开启。</td></tr>
                <tr><td><code>store_fakeip</code></td><td>保存 Fake-IP 映射。</td><td>使用 Fake-IP 时建议开启。</td></tr>
                <tr><td><code>buffer_size</code>（1.15+）</td><td>cache file 写缓冲大小，默认 1MB，减少频繁落盘。</td><td>通常保持默认；低存储寿命设备可适当调大。</td></tr>
                <tr><td><code>flush_interval</code>（1.15+）</td><td>定时把写缓冲刷入磁盘，默认不启用。</td><td>担心异常退出丢失缓存时设为数分钟。</td></tr>
              </tbody>
            </table>
          </div>
          <p><code>optimistic</code> 与顶层 <code>disable_cache</code>、<code>disable_expire</code> 冲突。需要对某一类查询关闭乐观缓存时，使用 action 的 <code>disable_optimistic_cache</code>，不要关闭全局缓存。</p>
        `,
      },
      {
        id: "bootstrap-startup",
        title: "启动、自举与远程下载",
        lead: "很多“配置校验通过但启动失败”的问题发生在运行时初始化：DNS server 要联网，远程规则集也要联网。",
        html: `
          <h4>DNS 自举顺序</h4>
          <ol>
            <li>读取 <code>hosts_fix</code> 中的 dns.google/cloudflare-dns.com 地址。</li>
            <li>通过 <code>detour</code> 指定的出站连接 DoH 服务器。</li>
            <li>如果 detour 是代理组，代理组必须至少有一个实际可用成员。</li>
            <li>DoH 初始化完成后，才能承担 final 或 evaluate 查询。</li>
          </ol>
          <h4>远程规则集初始化</h4>
          <p>远程 rule-set 会在服务初始化阶段下载。下载地址不可达、代理出口错误或 DNS 无法解析时，sing-box 会直接退出。1.14 推荐通过 <code>http_client</code> 管理下载连接，不再使用已弃用的 <code>download_detour</code>。</p>
          <div class="wiki-note">
            <strong>启动安全优先级</strong>
            <p>第一次测试配置时可暂时停用不需要的 remote 规则集；确认 DNS 和代理节点能工作后再逐个启用。local 规则集必须确认 path 对应文件存在，inline 必须包含有效规则。</p>
          </div>
        `,
      },
      {
        id: "errors",
        title: "常见错误与对应处理",
        lead: "下面这些错误都曾出现在 1.12-1.14 迁移或运行时初始化阶段。",
        html: `
          <div class="wiki-table-wrap">
            <table>
              <thead><tr><th>错误/现象</th><th>原因</th><th>处理</th></tr></thead>
              <tbody>
                <tr><td><code>legacy DNS fakeip options is deprecated</code></td><td>仍在使用顶层 <code>dns.fakeip</code>。</td><td>迁移为 <code>dns.servers[]</code> 中的 <code>type: "fakeip"</code>。</td></tr>
                <tr><td><code>legacy inbound fields ... removed</code></td><td>inbound 中仍有 sniff/domain_strategy 等旧字段。</td><td>把 sniff、resolve 等行为迁移到 route rule action。</td></tr>
                <tr><td><code>detour to an empty direct outbound makes no sense</code></td><td>DNS server 或下载器写入了无意义的 DIRECT detour。</td><td>直连时省略 <code>detour</code>。</td></tr>
                <tr><td>远程规则集下载失败导致退出</td><td>启动阶段访问 GitHub/CDN 失败，或下载连接走了错误代理。</td><td>停用该 remote 规则集，或检查 http_client、DNS 和代理节点。</td></tr>
                <tr><td>DNS rule server 不存在</td><td>规则引用了未生成或被关闭的 DNS tag。</td><td>核对 <code>server</code>、<code>final</code>、<code>domain_resolver</code>。</td></tr>
                <tr><td><code>match_response</code> 不生效</td><td>前面没有顶层 <code>evaluate</code>，或 evaluate 被更早的 route/reject 截断。</td><td>把 evaluate 放在响应规则之前，并检查规则顺序。</td></tr>
                <tr><td>浏览器正常、游戏网络错误</td><td>游戏不使用系统 HTTP 代理、依赖 UDP，或不兼容 Fake-IP。</td><td>使用真实解析并检查游戏分流；强制代理的 STUN/DTLS 需验证节点 UDP 和 NAT。1.14+ 使用 udp_mapping / udp_filtering，旧 endpoint_independent_nat 已无效。</td></tr>
                <tr><td>出现 Failed to fetch</td><td>WebUI 抓订阅受 CORS 限制，或远程资源无法访问。</td><td>区分浏览器 CORS 与 sing-box 运行日志，必要时粘贴内容导入。</td></tr>
              </tbody>
            </table>
          </div>
        `,
      },
      {
        id: "profiles",
        title: "推荐配置模式",
        lead: "不同阶段使用不同模式，比一开始启用所有远程能力更容易验证。",
        html: `
          <h4>严格防泄漏预设</h4>
          <p>国内域名通过直连 DoH 获取国内 CDN，其他 A/AAAA 默认返回 Fake-IP；拒绝非地址查询、已知 DoH/HTTPDNS、DoT、mDNS、STUN/DTLS 和 QUIC。适合浏览器与隐私优先场景，但可能影响游戏、语音和依赖 SRV/TXT/HTTPS 记录的应用。预设默认使用 remote 规则集，并通过 DNS-PROXY 下载。</p>
          <h4>游戏兼容预设</h4>
          <p>关闭 Fake-IP，国内域名使用直连 DoH，其余域名通过代理 DoH 返回真实 IP；保留 SVCB、HTTPS、TXT、SRV 等查询，并把 STUN/DTLS 强制路由到不含 DIRECT 的 DNS-PROXY。它不依赖完整游戏域名列表，但要求代理节点支持 UDP。预设默认使用 remote 规则集，避免缺少本地 SRS 时启动失败。</p>
          <h4>游戏优化2.0 预设</h4>
          <p>STUN/DTLS 优先强制送往 DNS-PROXY，普通游戏流量继续遵循已有分流；保留真实 IP 解析、QUIC 和用户规则之后的高危端口拦截。清除内置 DNS 查询的 ECS，路由出口缺失时拒绝连接，空分组不回退直连。无需填写游戏或加速器名单；节点需要支持 UDP，依赖 STUN/DTLS 的游戏或语音仍可能受代理连通性影响。</p>
          <h4>自定义预设库</h4>
          <p>DNS 页可以把当前 DNS/TUN 联动设置保存为自定义预设，并按名称、说明、Fake-IP、STUN 等特征搜索。单个预设或全部自定义预设可导出为 JSON 后在其他浏览器导入。预设文件不会包含节点、订阅或代理密码，但会携带所引用规则集的描述，方便恢复 DNS 架构。</p>
          <h4>remote 规则集</h4>
          <p>使用 1.14 <code>http_client</code> 下载和更新，必须填写 URL。每个 remote 规则集都可以选择 DIRECT、具体节点或分流组作为下载出站；使用相同出站的规则集会复用同一个 client。需要排错时直接在规则页停用，不会被自动转换成本地文件。</p>
          <h4>local 规则集</h4>
          <p>直接读取 path 指向的本地 SRS/JSON 文件；文件不存在会导致启动失败，因此应在规则页明确填写并检查路径。</p>
          <h4>inline 规则集</h4>
          <p>规则内容直接写入配置，适合少量自定义域名/CIDR，不需要下载或本地文件。</p>
          <h4>真实 IP 优先</h4>
          <p>关闭 Fake-IP 兜底，以 <code>ggdns</code> 为 final；只对明确的代理规则集使用 Fake-IP，游戏和网络检测使用 evaluate。</p>
        `,
      },
      {
        id: "checklist",
        title: "生成前检查清单",
        lead: "配置通过 JSON 校验不代表运行时一定可用，下面的检查能覆盖大多数 DNS 启动问题。",
        html: `
          <ul class="wiki-checklist">
            <li>所有 DNS server 都有唯一 <code>tag</code>。</li>
            <li><code>dns.final</code> 指向实际生成的 server。</li>
            <li>每个 DNS rule 的 <code>server</code> 都存在。</li>
            <li>每个网络 DNS server 的 <code>domain_resolver</code> 都存在，且不会形成循环。</li>
            <li>直连 DNS 没有写入空 DIRECT detour。</li>
            <li>所有 DNS 选择的 <code>rule_set</code> tag 都存在于规则页且已启用，其 remote/local/inline 类型与最终输出一致。</li>
            <li><code>match_response</code> 前有顶层 evaluate。</li>
            <li>Fake-IP 同时配置 DNS rule、route 网段规则、DNS hijack 和 store_fakeip。</li>
            <li>没有 legacy <code>dns.fakeip</code>、<code>dns.independent_cache</code>、DNS rule <code>outbound</code>。</li>
            <li>先运行 <code>sing-box check -c config.json</code>，再由用户手动启动测试。</li>
          </ul>
          <div class="wiki-reference">
            <strong>参考</strong>
            <p><a href="https://sing-box.sagernet.org/configuration/dns/" target="_blank" rel="noopener">sing-box DNS 配置</a> · <a href="https://sing-box.sagernet.org/configuration/dns/server/" target="_blank" rel="noopener">DNS Server</a> · <a href="https://sing-box.sagernet.org/configuration/dns/rule/" target="_blank" rel="noopener">DNS Rule</a> · <a href="https://sing-box.sagernet.org/configuration/dns/rule_action/" target="_blank" rel="noopener">DNS Rule Action</a></p>
          </div>
        `,
      },
    ],
  };
})();
