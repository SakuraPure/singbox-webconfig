# sing-box 配置工坊

一个纯静态 WebUI，用来一键生成 sing-box `config.json`。直接打开 `index.html` 即可使用，不需要安装依赖或启动后端。

## 功能

- 导入和自定义节点：支持手动添加，也支持粘贴/文件导入 `ss://`（含 SIP003 `obfs-local`/`v2ray-plugin`/`shadow-tls` 插件与 `uot`）、`vmess://`、`vless://`、`trojan://`、`hysteria2://`/`hy2://`、`hysteria://`、`tuic://`、`anytls://`、`shadowtls://`、`naive+https://`/`naive+quic://`、`socks://`/`socks4://`/`socks4a://`/`socks5://`、`http://`/`https://`、`ssh://` 分享链接，以及 sing-box JSON（支持完整配置、出站数组或单节点对象，未单独建模的 Dial/TLS/Transport/Multiplex/协议扩展字段会自动保留在「高级透传 JSON」中无损往返）。
- mihomo/Clash 订阅转换：支持从 YAML `proxies:` 列表提取 ss、vmess、vless、trojan、hysteria2、hysteria、tuic、anytls、shadowtls、socks4/4a/5、http、naive、snell、ssh、tor 节点并写入 sing-box 节点（含 `httpupgrade`/`quic` 传输、WS early data、`smux`+Brutal、ECH、TUIC/AnyTLS/Hysteria2 扩展参数）；官方内核不支持的 `mieru` 节点会在预览中给出警告。
- 链式代理：节点可选择上游出站，生成 sing-box 1.14 outbound `detour`，mihomo 的 `dialer-proxy` 会自动转换。
- ShadowTLS：支持 `shadowtls` 节点（v1/v2/v3），由 Shadowsocks 等节点把链式上游指向它。Sub-Store / sing-box JSON 中成对的 shadowsocks + shadowtls outbound 原样导入；mihomo 的 ss `plugin: shadow-tls` 会拆成 shadowsocks 节点 + `<名称>_shadowtls` 节点。shadowtls 节点只承载传输，不会被「包含全部节点」的分流组收入，也不进入「待分配」。
- 订阅链接管理：保存订阅 URL，可尝试浏览器直接抓取；如果返回 base64、分享链接、mihomo YAML 或 sing-box JSON，会自动转换并存入该订阅同名的节点文件夹。再次抓取时按节点名对比：名称不变的节点原地更新连接信息，保留分流组归属、链式上游、IP 策略和域名解析器；订阅中消失的节点会删除并从分流组移除；新节点标记为「待分配」。抓取失败或未识别到节点时保留原内容。「全部更新」依次刷新所有订阅并汇总新增/更新/删除结果。输入 URL 直接抓取也会自动保存订阅，同名的不同订阅各自使用独立文件夹。如果遇到跨域限制（`Failed to fetch`），可以复制订阅内容后粘贴导入，或配置自建订阅代理、改用 Sub-Store（见下文）。
- 可视化规则集：支持 remote/local/inline `rule_set`，规则页选择的类型会作为最终配置的唯一类型，不再被其他页面转换。
- 可视化路由规则：支持规则集、域名后缀、关键词、正则、IP CIDR、私有 IP、IP 版本、端口、协议、进程、Clash 模式、route-options、resolve 和原始 JSON 条件。
- 自定义分流组：支持 `selector` 和 `urltest`，可包含全部节点或手动选择成员。删除节点（单个、批量或订阅刷新后消失）时会自动从分流组成员、默认选项和其他节点的链式上游中移除；编辑节点改名时这些引用会同步改名。
- 独立 DNS 架构页：可配置 `hosts_fix`、`local-dns`、`fakeip`、`ggdns`、`backup-dns`、DNS 规则模板、`evaluate`/`match_response` 和入口联动。
- DNS 预设库：内置“严格防泄漏”“游戏兼容”和“游戏优化2.0”，支持保存当前 DNS、自定义预设搜索筛选、单个/批量 JSON 导出与导入。
- DNS Wiki：内置 sing-box 1.14 DNS 顶层字段、server 类型、rule/action、规则集联动、Fake-IP、缓存、启动流程和常见错误说明。
- 实验室（实验性）：「实验室」页根据当前生成的 config.json 绘制 DNS 代理架构图，展示入口 hijack-dns、DNS 规则顺序、DNS 服务器、`domain_resolver` 自举、detour 出站与 Fake-IP 连接路由，点击节点可高亮上下游路径。
- 配置预览与导出：右侧实时预览 JSON，可复制或下载 `config.json`。
- NTP 与端口安全：支持 NTP 顶层 detour/解析器、NTP 协议与 UDP/123 路由，以及可分类控制的高危端口防火墙。
- 高级开关：mixed、TUN、services.api、cache file、NTP。
- 本地状态：自动保存到浏览器 localStorage，也可以导入/导出工坊状态 JSON。
- MCP：让 Claude 等 AI 助手用工具读写工坊里的设置、节点、分组、规则和规则集，并生成 config.json。命令行版是 `mcp/server.mjs`，Sarrange 客户端内置；侧栏「MCP」页有接入说明（见下文）。
- 深色模式：顶栏外观按钮在「跟随系统 / 浅色 / 深色」之间切换，偏好单独保存在本机（不进入工坊状态 JSON）；嵌入客户端时跟随客户端的外观设置。

## 使用

1. 在浏览器中打开 `index.html`。
2. 进入「节点」页，手动新增节点，或粘贴订阅内容、分享链接、mihomo YAML 导入。
3. 进入「分流组」页，确认 `AUTO`、`PROXY`、`AI`、`MEDIA` 等分组成员。
4. 进入「规则」页，调整规则集和路由规则顺序。
5. 进入「DNS」页，可浏览、搜索或应用预设；调整完成后可保存当前 DNS，并通过 JSON 文件导入导出或迁移预设。
6. 对字段用途或报错不确定时，进入「Wiki」页查看对应章节。
7. 在右侧预览确认无告警后，点击「下载 config.json」。

## 验证

```bash
node --check app.js
node smoke-test.mjs
```

Sarrange 的 Rust 单元测试（需要先组装 `desktop/dist`）：

```bash
cd desktop && node scripts/copy-web.mjs && cd src-tauri && cargo test
```

## 生成策略

默认配置面向 sing-box 1.14+ 的 JSON 结构，并可切换到 1.15.x 目标：

- 入站只保留监听/TUN 参数，流量嗅探迁移为 `route.rules[].action = "sniff"`。
- 路由规则使用 `action: "route"` 与 `outbound`，拒绝和 DNS 劫持使用 `action: "reject"` / `action: "hijack-dns"`，不再生成 legacy `block`/`dns` 特殊出站。
- 分流组使用 sing-box outbound 的 `selector` 与 `urltest`。
- 节点链式代理使用 outbound Dial Fields 的 `detour`，只在上游不是 `DIRECT` 且不是自身时输出。
- `shadowtls` outbound 输出 `version`（默认 3）、v2/v3 的 `password` 和必需的 `tls`。
- 节点可单独设置 IP 策略（优先/仅 IPv4、优先/仅 IPv6）与域名解析器，生成 1.12+ 的 outbound `domain_resolver: { server, strategy }`，不再输出已移除的 `domain_strategy`；未选解析器时使用 `route.default_domain_resolver`。DNS 未启用或节点使用链式上游时不输出（sing-box 设置 detour 后会忽略其他 Dial Fields）。mihomo 的 `ip-version` 与 sing-box JSON 中的 `domain_resolver`/旧 `domain_strategy` 导入时自动转换。
- 已启用的 remote 规则集输出 URL 与 1.14 `http_client`，local 规则集输出用户填写的 path，inline 规则集输出内联 rules；三者不会相互转换。
- 每个 remote 规则集可在规则页单独选择 `DIRECT`、节点或分流组作为下载出站；相同出站自动复用同一个 `http_client`，local/inline 不创建下载 client。
- DNS 页的规则集条件从规则页已有条目中多选，选择器会显示 tag、remote/local/inline 类型和启用状态，不再依赖手动输入标签。
- DNS 使用独立架构页生成 1.14 兼容结构：默认包含 `hosts_fix`、`local-dns`、`fakeip`、`ggdns`、`backup-dns`，远程 DoH 使用 `domain_resolver` 自举；DNS 规则使用 `action: "route"`、`action: "evaluate"`、`action: "reject"` 和 `match_response`，不再依赖旧式 `server` 字段语义。
- DNS 页「IPv6 DNS 查询」可选正常解析、拒绝（`{ "ip_version": 6, "action": "reject" }`，回 REFUSED）或返回空记录（`{ "ip_version": 6, "action": "predefined", "rcode": "NOERROR" }`，应用拿到空 AAAA 后直接用 IPv4）。规则位于 DNS 规则最前；旧状态与 DNS 预设中的 `dnsRejectIpv6` 会自动迁移为「拒绝」。
- 严格预设以 Fake-IP 为默认地址解析并拒绝 STUN/DTLS；游戏预设关闭 Fake-IP、使用代理 DoH 返回真实 IP，并把 STUN/DTLS 强制送往不含 DIRECT 的 `DNS-PROXY`。
- 新增“游戏优化2.0”（内部 ID 保持 `gaming_direct` 以兼容已有引用）：STUN/DTLS 优先强制送往 `DNS-PROXY`，普通游戏流量继续遵循用户分流规则和最终出站。保留真实 IP 解析、QUIC 和用户规则之后的高危端口拦截；无需填写游戏或加速器名单。代理节点需要支持 UDP，依赖 STUN/DTLS 的游戏或语音仍可能受节点连通性影响。
- 新预设清除内置 DNS 查询的 ECS；缺失的路由出口生成拒绝动作，最终出口缺失时添加兜底拒绝规则，空分组不回退 DIRECT。没有可用成员的分组会被跳过，并逐层从引用它的分组里去掉，指向它的路由规则同样改为拒绝，避免 sing-box 启动时报 `dependency not found`（`sing-box check` 不检查这一点）；DNS 服务器、规则集下载和 NTP 的 detour 无法改成拒绝，指向这类分组时预览会提示「sing-box 将无法启动」。显式直连规则和 Direct 模式仍有效。应用内置预设会清理 DNS-PROXY 的嵌套直连、缺失或循环分组路径。
- STUN 防护不再依赖普通嗅探开关，并优先于 NTP 直连；STUN 端口列表留空可关闭端口兜底。UDP NAT 使用 1.14+ 的 `udp_mapping` / `udp_filtering`，不再输出无效的 `endpoint_independent_nat`。
- 严格和游戏预设会自动添加所需 remote 规则集，并通过 `DNS-PROXY` 下载；用户在规则页改成 local 或 inline 后，生成配置会严格遵循新类型。
- DNS 页可配置 DoT/mDNS 端口、已知 DoH/HTTPDNS 规则集、STUN 常用端口及规则集下载 HTTP client 的 detour。
- 自定义 DNS 预设只保存 DNS/TUN 联动字段和被引用的规则集描述，不包含节点、订阅、密码或普通路由规则；应用预设不会覆盖这些数据。
- 路由可生成 QUIC/STUN/DNS 特殊端口拦截、私有 IP 直连、Fake-IP 网段代理、`route-options` 和 `resolve` 动作。
- DNS hijack 默认使用逻辑 OR 同时覆盖目标端口 53 与嗅探到的 DNS 协议，并紧跟 sniff，减少传统 DNS 绕过。
- NTP 默认以逻辑 OR 匹配 `protocol: ntp` 与 UDP/123 并直连；顶层 `ntp` 可单独选择连接 detour 和域名解析器。
- 高危端口防火墙默认只拒绝 BT/PT `6881-6889`、常见木马/后门端口和 VPN 隧道端口，各分类可独立关闭；默认不包含 TCP/UDP 80/443、DNS、NTP、QUIC、STUN/TURN、语音或游戏端口。
- 防火墙默认位于用户规则之后、最终路由之前，也可切换为用户规则之前的全局优先拦截；自定义 TCP/UDP 列表支持单端口及 `start-end`/`start:end` 范围，并检查 DNS、NTP、QUIC、STUN 和网页端口冲突。
- TUN 支持 `udp_timeout`、`udp_mapping`、`udp_filtering`、自定义地址和 MTU；1.15 目标使用默认新栈，旧目标可选择 stack。
- 「TUN 不接管 Docker」（默认关闭）在 `auto_route` 开启时输出 `exclude_interface`（Docker 网卡，仅 Linux 生效，其他平台忽略）和 `route_exclude_address`（Docker 网段，单个 IP 自动补 `/32`、`/128`）。两者均为 1.10+ 字段，1.14 与 1.15 目标输出相同，不使用 1.12 已移除的 `inet4_route_exclude_address`；`auto_route` 关闭时不输出并给出告警。
- 概览页「目标版本」选择 `1.15.x`（alpha）时按 1.15 迁移说明生成：TUN 不再输出已弃用的 `stack`（1.17 移除），改用 sing-tun 自有网络栈，可选输出 Linux `multi_queue`；cache file 可输出 `buffer_size` 与 `flush_interval`；Android/iOS 导出同样不写 `stack`。其他目标版本保持 1.14 结构。
- API 默认使用 sing-box 1.14 的 `services.api`，也可切换到旧 `experimental.clash_api`。
- 「Clash 模式规则」默认开启：在拒绝/私网直连规则之后、Fake-IP 与用户规则之前生成 `clash_mode: "Direct"` → `DIRECT`、`clash_mode: "Global"` → 最终出站（为 `DIRECT` 时用 `PROXY`）；DNS 在拒绝规则之后生成 Direct → `local-dns`、Global → `ggdns`。默认 `Rule` 模式下这些规则不命中，客户端或面板经 Clash API 切换模式时即时生效。
- mixed 入站可选「设为系统代理」，输出 `set_system_proxy: true`，由 sing-box 在启动时设置、退出时还原系统代理。
- 路由默认输出 `route.default_domain_resolver`，DNS 服务器自身域名会输出 `domain_resolver`，避免 1.14 中 DNS rule `outbound` 和 outbound `domain_strategy` 迁移带来的兼容问题。
- cache file 默认使用 `store_dns` 与 `store_fakeip`，不再生成 `dns.independent_cache` 或 `experimental.cache_file.store_rdrc`。
- 右侧预览会扫描常见 1.14 不兼容字段，包括旧 DNS server `address`、legacy inbound sniff 字段、legacy special outbound、DNS rule `outbound` 和未设置 `match_response` 的响应地址匹配。

## MCP（mcp/）

MCP 让 Claude 等 AI 助手通过工具读写工坊，有两种运行方式：命令行版 `mcp/server.mjs`，以及 Sarrange 客户端内置。两者共用 `mcp/workshop-tools.js` 中的工坊工具，工具在工坊自身的编辑接口上运行，所以 AI 做的修改和 WebUI 中的操作遵循同一套规则：字段校验、tag 去重、改名或删除时同步更新引用、规则集类型不被转换、1.15 字段按目标版本输出。WebUI 侧栏「参考 → MCP」页有接入说明和完整的工具列表（同样取自 `workshop-tools.js`）。

### 命令行版

`mcp/server.mjs` 是一个 stdio MCP 服务器，无需安装依赖，需要 Node.js 18+，在 Node 里无界面地运行 `app.js`。

接入 Claude Code：

```bash
claude mcp add singbox-workshop -- node /path/to/singbox-webconfig/mcp/server.mjs
```

其他客户端（如 Claude Desktop）的配置：

```json
{
  "mcpServers": {
    "singbox-workshop": {
      "command": "node",
      "args": ["/path/to/singbox-webconfig/mcp/server.mjs", "--state", "/path/to/workshop-state.json"]
    }
  }
}
```

- 状态文件：默认 `~/.singbox-webconfig/workshop-state.json`，也可用 `--state <文件>` 或环境变量 `SINGBOX_WORKSHOP_STATE` 指定。每次修改后立即保存。文件格式就是 WebUI「导出状态」得到的 JSON，在 WebUI 中「导入状态」即可接着编辑；反过来，WebUI 导出的状态可以用 `import_state` 载入。两边的状态不会实时同步。
- 设置项：`list_settings` 列出各页面表单里的全部设置（路径如 `settings.dnsStrategy`、`settings.mixedPort`、`meta.version`），包括中文标签、说明、当前值和可选值，内容直接取自页面使用的表单组件，页面新增的设置会自动出现。`set_settings` 按路径批量修改，返回被拒绝的值，以及新增或消除的校验警告。
- 节点、分流组、规则、规则集、文件夹：`describe_item` 列出编辑弹窗里的字段（节点字段随协议变化），`save_item` 新建或修改，`delete_items` 删除，`move_item` 调整顺序（路由规则按顺序匹配）。
- 其他工具：`import_nodes`（分享链接、base64、mihomo YAML、sing-box JSON）、`fetch_subscriptions`（由 Node 抓取，没有浏览器的 CORS 限制；配置了订阅代理时仍会经过代理）、DNS 预设（`list_dns_presets` / `apply_dns_preset` / `save_dns_preset`）、规则集中心（`search_ruleset_hub` / `add_hub_ruleset`）、`apply_template`、`generate_config`（可选 android/ios 版本）、`export_state` / `import_state` / `reset_state`。
- 凭据：工具结果中，节点密码、UUID、用户名、订阅地址、Clash API secret 等一律显示为 `<hidden>`，写回 `<hidden>` 表示保持原值。完整配置只写入 `generate_config` 的 `output_path` 文件，完整状态只写入 `export_state` 的文件。

### Sarrange 客户端

Sarrange 内置 MCP，默认关闭，在「设置 → MCP」中开启。

- 接入：推荐让 MCP 客户端启动 `sarrange.exe --mcp`（设置页可复制带完整路径的命令）。它是一个 stdio 桥：不打开窗口，把请求转给正在运行的 Sarrange，并自己从数据目录的 `mcp.json` 读取端口和访问令牌。也可以用 HTTP 直接连接 `http://127.0.0.1:47821/mcp`（端口可改），请求头带 `Authorization: Bearer <令牌>`；设置页可复制包含令牌的 `claude mcp add --transport http` 命令。
- 安全：端点只监听 127.0.0.1，只接受 `Host` 为本机地址、没有 `Origin` 头（即不是浏览器网页发起）且令牌正确的 POST 请求。令牌随机生成，保存在数据目录的 `mcp.json` 中，重启后不变。
- 工坊工具：与命令行版相同，每个工具多一个 `profile` 参数，选择要编辑的「工坊」配置文件（省略时为工坊页正在编辑的配置）；没有 `export_state` / `import_state` 和 `generate_config` 的 `output_path`。修改即时保存到配置文件，工坊页跟着切换并显示。
- 客户端工具：`client_status`、`list_profiles`、`create_workshop_profile`、`get_profile_config`（读取任一配置文件，凭据隐藏）。
- 运行时控制默认关闭，避免 AI 的操作导致断网：`use_profile`、`connect`、`disconnect`、`apply_config`、`set_mode`、`list_proxy_groups`、`select_proxy`、`test_latency` 只有在设置中打开「允许 AI 控制内核」后才会出现。关闭时，AI 修改正在使用的配置只保存、不应用，内核继续运行修改前的配置，直到你在工坊页点「应用到内核」。

## 桌面客户端 Sarrange（desktop/，Windows）

`desktop/` 是 Windows 桌面客户端 **Sarrange**（基于 Tauri 2）：使用官方 sing-box 内核，界面功能参照官方客户端（sing-box-dashboard），并把本配置工坊作为其中一个模块缝合进来。网页版不受影响。Sarrange 不是 SagerNet 官方项目，与 SagerNet 无关。

- **概览**：连接 / 断开、当前配置文件切换、上传 / 下载速率与总量、内存、连接数、出站模式（规则 / 全局 / 直连）、快捷开关。
- **分组**：selector 点击切换、单组 / 全部测速、折叠；开启 cache file 时内核会记住选择。测速与官方客户端一致：逐个节点单独测（跳过嵌套分组，10 个并发，每个节点 5 秒超时，失败显示「超时」），不使用整组共享超时的 `/group/{name}/delay`。
- **连接**：活动 / 已关闭、搜索、排序、单条或全部关闭，显示规则、出站链、进程与流量。
- **日志**：等级筛选、搜索、暂停滚动、复制、保存到文件、清空。
- **配置文件**：三种类型——
  - 工坊：在「配置工坊」页可视化编辑（每个工坊配置有独立的工坊状态），每次修改约 0.4 秒后保存为配置文件；
  - 远程：从链接下载完整的 sing-box JSON 配置，可设自动更新间隔，下载不受 CORS 限制；
  - 本地：粘贴、导入文件或在内置 JSON 编辑器中编写，可调用 `sing-box check` 校验。
- **配置工坊**：嵌入完整的工坊页面，顶部栏切换正在编辑的工坊配置、显示是否正在使用。工坊里的订阅、Sub-Store 与 Ruleset Hub 请求由客户端原生发起，不需要订阅代理。
- **Sub-Store**：内嵌 Sub-Store 前端管理订阅、组合订阅与节点处理（需自行运行 Sub-Store 后端）。填写后端地址即可，可直接粘贴 Sub-Store「我的」→ 后端管理复制的 `?api=` 链接，会同时识别前端与后端；前端默认用官方托管的 `https://sub-store.vercel.app`，后端自带前端（如 Docker 镜像）时可改填它的地址。工坊里填过 Sub-Store 后端时会自动带出。页面保持加载，切换导航不会重载，可「在浏览器打开」。
- **设置**：外观（跟随系统 / 浅色 / 深色，同时作用于窗口标题栏、内嵌工坊与 Sub-Store 前端的系统主题）、启动时自动连接、配置变更时自动重载、内核版本管理、工坊目标版本跟随内核、弃用字段兼容、自定义内核路径、管理员身份重启、数据目录、清除缓存、MCP。
- **MCP**：让 AI 助手编辑工坊配置文件，默认关闭；控制内核的工具需另外允许（见上文「MCP → Sarrange 客户端」）。

测试版（alpha / beta / rc）内核适配：
- 版本管理：设置页从 GitHub Releases 列出最新稳定版和最新测试版（只列出有当前架构 Windows 构建的版本），一键下载到数据目录 `cores/<版本>/` 并切换；已安装的版本可随时切换或删除；与内置内核相同的版本不会重复下载。连接中切换内核会自动重启。
- 工坊目标版本跟随内核（默认开启）：工坊配置按当前内核生成——1.15 alpha 使用 1.15.x 结构（不输出已弃用的 TUN `stack`，开放 `multi_queue`、cache file 写缓冲），1.14 稳定版使用 1.14 结构。切换内核时先让工坊重新生成并保存，再只重启一次内核；即使没打开过工坊页也会在后台完成。关闭跟随后，目标版本与内核不一致时工坊会给出告警。
- 弃用字段兼容：sing-box 对「计划在下一个小版本移除」的弃用字段直接拒绝启动（例如 1.15 alpha 会拒绝 1.16 将移除的 `store_rdrc`、旧 DNS 地址过滤等）。启动失败时客户端从报错中识别 `ENABLE_DEPRECATED_*` 变量，可一键「兼容并重试」；已开启的兼容项在设置页管理，启动和 `sing-box check` 时都会带上。
- 弃用提示：运行中内核报告的弃用字段汇总显示在概览页，便于迁移。

实时生效：当前使用的配置文件发生变化（远程更新、JSON 编辑保存、切换配置、快捷开关）且内核运行中时，客户端先 `sing-box check`，通过才替换配置并重启内核。工坊里的修改即时保存，但不会每点一次就重启内核（重启会重建入站和 TUN 网卡）：工坊栏出现「应用到内核」，或离开工坊页时一并应用；校验失败不会影响正在运行的内核。sing-box 在 Windows 上没有进程内重载，所以应用配置 = 校验 + 重启；出站模式、分组选择、测速和关闭连接经 Clash API 即时完成，不重启。

快捷开关是叠加在任意配置文件之上的客户端覆盖项，不修改配置文件本身：系统代理（mixed/http 入站 `set_system_proxy`）、TUN（关闭时移除 tun 入站）、允许局域网（代理入站监听 `0.0.0.0`）、日志等级。「恢复为配置默认」清除全部覆盖。

其他：
- 控制通道：配置里已有 `experimental.clash_api` 时直接使用；否则只在交给内核的副本中注入仅监听 `127.0.0.1`、带随机 secret 的 clash_api。API 请求经 Rust 端转发，页面拿不到 secret。
- 托盘：左键显示窗口，菜单可连接 / 断开、切换模式（勾选当前模式，未连接时置灰）、退出，悬停提示显示连接状态、配置和模式；关闭窗口只隐藏到托盘，内核继续运行。从托盘连接失败时会弹出主窗口显示原因。
- TUN 需要管理员权限：未提权时概览页提示，可一键以管理员身份重启并连接（UAC 确认后新实例等待旧实例退出，再接管并自动连接）。断开时向内核发送 Ctrl+Break，让 sing-box 正常退出并还原路由和系统代理，超时才强制结束；客户端异常退出时内核随 Job Object 一并结束。
- 数据目录：`%APPDATA%\io.github.singbox-webconfig.desktop`（`profiles/` 配置文件，`profiles.json` 列表与客户端设置，`config.json` 当前运行配置，`work/` 内核工作目录，`mcp.json` MCP 端口与访问令牌）。

开发与打包（需要 Rust 与 Node.js）：

```bash
cd desktop
pnpm install
pnpm dev      # 组装 desktop/dist（客户端界面 + workshop/ 下的工坊），下载官方内核到 desktop/core/，启动调试版
pnpm build    # 生成 NSIS 安装包，内核随包安装到 core\sing-box.exe
```

安装包在 `core\` 下随内核附带 sing-box 发布包中的 `LICENSE`（GPL-3.0 声明）和 GPL-3.0 全文 `GPL-3.0.txt`（取自 `desktop/licenses/`）。打包内置的内核由 `scripts/fetch-core.mjs` 从 SagerNet/sing-box 的 GitHub Releases 下载，同时取出该版本的 `LICENSE`（已存在则跳过，`--force` 重新下载，`--alpha` 取最新测试版，传版本号如 `1.14.4` 可固定版本）；运行时也可以在设置页下载其他版本或指定 `sing-box.exe` 路径。

## 参考

- sing-box 官方配置文档
- `sagernet/sing-box` 源码中的 option 配置结构
- `huixiao666/pk-box` 配置实践
- GUI-for-Cores Plugin Hub 的快速配置向导插件

本仓库当前没有后端代理，订阅抓取和规则集中心远程更新会受浏览器 CORS 限制；规则集中心会保留内置索引，也可以通过“导入 JSON”导入 `sing-full.json`。

## Sub-Store 同步

推荐让本机的 [Sub-Store](https://github.com/sub-store-org/Sub-Store) 负责抓取各机场订阅（它在本机网络、可走代理、不受浏览器 CORS 限制），工坊只从 Sub-Store 拉取节点并负责分配：

1. Sub-Store 需允许工坊的页面来源跨域：在 `SUB_STORE_CORS_ALLOWED_ORIGINS` 中加入工坊来源。直接双击 `index.html` 打开时来源为 `null`；通过本地 HTTP 服务打开时填对应地址（如 `http://localhost:8765`）。未列入的来源会被 Sub-Store 返回 403。
2. 在「订阅」页 Sub-Store 区块填写后端地址：可直接粘贴 Sub-Store「我的」→ 后端管理中复制按钮得到的链接（形如 `http://127.0.0.1:3002/?api=...`，工坊会取出其中的 `api` 参数），也可手填 `http://127.0.0.1:端口/路径前缀`（`SUB_STORE_FRONTEND_BACKEND_PATH`），点「读取订阅列表」。
3. 选择添加单条订阅或组合订阅。每个订阅以 `/download/<名称>/sing-box`（组合订阅为 `/download/collection/<名称>/sing-box`）的地址保存为工坊订阅，对应一个节点文件夹。首次拉取时，如果已有同名且未被其他订阅占用的文件夹（例如之前手动粘贴导入的节点），会直接接管该文件夹：其中同名节点原地更新并保留分组，不再另建重复文件夹。若已有同名的直连订阅，添加时会把该订阅改为从 Sub-Store 拉取并沿用它的文件夹，而不是新增一条。
4. 以后点「全部更新」即可同步：名称不变而连接信息变化的节点原地更新；消失的节点删除，指向它们的规则会提示改选出站；新节点出现在「待分配的新节点」中，可勾选后批量加入分流组或忽略。

Sub-Store 订阅不经过下文的订阅代理；后端地址与订阅地址含路径前缀，会保存在本地工坊状态和导出的状态 JSON 中。

## 自建订阅代理

多数订阅服务器不返回 `Access-Control-Allow-Origin`，浏览器会拦截直接抓取。`cors-proxy/worker.mjs` 是一个可部署到自己 Cloudflare Workers 的最小代理：

1. Cloudflare 控制台 → Workers & Pages → 创建 Worker，把 `cors-proxy/worker.mjs` 的内容粘贴进去并部署；或在 `cors-proxy/` 下运行 `npx wrangler deploy worker.mjs --name sub-proxy --compatibility-date 2026-10-01` 部署。
2. 在 Worker 的 Settings → Variables 中添加 Secret `ACCESS_KEY`（随机长字符串），可选添加 `ALLOWED_ORIGINS`（页面来源，本地直接打开 `index.html` 时为 `null`）、`ALLOWED_HOSTS`（订阅域名白名单）和 `DEFAULT_UA`（转发给订阅服务器的 User-Agent，留空沿用浏览器的）。
3. 在「订阅」页「订阅代理」填写 `https://sub-proxy.<你的子域>.workers.dev/?key=<ACCESS_KEY>`。抓取时订阅地址会编码后追加为 `url` 参数；地址中写 `{url}` 时改为替换该占位符，便于对接其他代理格式。

代理能看到完整订阅链接和返回的节点信息，请只使用自己部署的代理；如果曾经用过公共 CORS 代理，建议到机场面板重置订阅链接。代理地址（含密钥）保存在本地工坊状态中，导出工坊状态 JSON 时会一并导出，但不会写入已保存配置、模板或 DNS 预设。

## mihomo 转换范围

转换器会读取 `proxies:` 下的节点对象，支持块状 YAML 和 `{...}` inline map。常见字段会映射到 sing-box 节点：

- `name/type/server/port` → 节点标签、协议、服务器和端口
- `cipher/password/uuid/flow/alpn/sni/servername/client-fingerprint` → 协议凭据和 TLS
- `network/ws-opts/grpc-opts/http-opts` → sing-box transport
- `skip-cert-verify` → `tls.insecure`
- `reality-opts` → `tls.reality`；`vless://` 分享链接的 `security=reality`、`pbk`、`sid`、`fp` 分别映射为 `tls.reality.enabled`、`public_key`、`short_id` 与 `tls.utls.fingerprint`。Reality 节点强制启用 TLS，未设置 uTLS 指纹时自动使用 `chrome`（sing-box 的 Reality 客户端要求 uTLS）。YAML 中带引号或带前导零的 `short-id`（如 `'06'`、`06`）按原文保留，不会被当作数字截成 `6`；`short_id` 不是偶数位十六进制时会给出警告。
- `flow` 的 Xray 变体 `xtls-rprx-vision-udp443` 会归一为 sing-box 支持的 `xtls-rprx-vision`；Vision 搭配非 TCP 传输或 multiplex 时右侧会给出告警。
- anytls（以及 trojan/hysteria2/tuic）在 sing-box 中强制要求 TLS：即使 mihomo 条目没有写 `tls: true`，导入和生成也会补上 `tls`，anytls 的 `password` 与 `sni` 分别写入 outbound 的 `password` 与 `tls.server_name`，`anytls://` 分享链接的 userinfo 也按密码解析。

完整 mihomo 规则、策略组和 provider 当前不会自动转换；规则和分流组仍建议在 WebUI 里可视化编辑。
