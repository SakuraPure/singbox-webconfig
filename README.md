# sing-box 配置工坊

一个纯静态 WebUI，用来一键生成 sing-box `config.json`。直接打开 `index.html` 即可使用，不需要安装依赖或启动后端。

## 功能

- 导入和自定义节点：支持手动添加，也支持粘贴/文件导入 `ss://`、`vmess://`、`vless://`、`trojan://`、`hysteria2://`、`tuic://`、`anytls://`、`socks://`、`http://` 等常见分享链接。
- mihomo/Clash 订阅转换：支持从 YAML `proxies:` 列表提取 ss、vmess、vless、trojan、hysteria2、tuic、anytls、socks5、http 节点并写入 sing-box 节点。
- 链式代理：节点可选择上游出站，生成 sing-box 1.14 outbound `detour`，mihomo 的 `dialer-proxy` 会自动转换。
- 订阅链接管理：保存订阅 URL，可尝试浏览器直接抓取；如果返回 base64、分享链接、mihomo YAML 或 sing-box JSON，会自动转换并存入该订阅同名的节点文件夹。再次抓取时按节点名对比：名称不变的节点原地更新连接信息，保留分流组归属、链式上游、IP 策略和域名解析器；订阅中消失的节点会删除并从分流组移除；新节点标记为「待分配」。抓取失败或未识别到节点时保留原内容。「全部更新」依次刷新所有订阅并汇总新增/更新/删除结果。输入 URL 直接抓取也会自动保存订阅，同名的不同订阅各自使用独立文件夹。如果遇到跨域限制（`Failed to fetch`），可以复制订阅内容后粘贴导入，或配置自建订阅代理、改用 Sub-Store（见下文）。
- 可视化规则集：支持 remote/local/inline `rule_set`，规则页选择的类型会作为最终配置的唯一类型，不再被其他页面转换。
- 可视化路由规则：支持规则集、域名后缀、关键词、正则、IP CIDR、私有 IP、IP 版本、端口、协议、进程、Clash 模式、route-options、resolve 和原始 JSON 条件。
- 自定义分流组：支持 `selector` 和 `urltest`，可包含全部节点或手动选择成员。删除节点（单个、批量或订阅刷新后消失）时会自动从分流组成员、默认选项和其他节点的链式上游中移除；编辑节点改名时这些引用会同步改名。
- 独立 DNS 架构页：可配置 `hosts_fix`、`local-dns`、`fakeip`、`ggdns`、`backup-dns`、DNS 规则模板、`evaluate`/`match_response` 和入口联动。
- DNS 预设库：内置“严格防泄漏”和“游戏兼容”，支持保存当前 DNS、自定义预设搜索筛选、单个/批量 JSON 导出与导入。
- DNS Wiki：内置 sing-box 1.14 DNS 顶层字段、server 类型、rule/action、规则集联动、Fake-IP、缓存、启动流程和常见错误说明。
- 实验室（实验性）：「实验室」页根据当前生成的 config.json 绘制 DNS 代理架构图，展示入口 hijack-dns、DNS 规则顺序、DNS 服务器、`domain_resolver` 自举、detour 出站与 Fake-IP 连接路由，点击节点可高亮上下游路径。
- 配置预览与导出：右侧实时预览 JSON，可复制或下载 `config.json`。
- NTP 与端口安全：支持 NTP 顶层 detour/解析器、NTP 协议与 UDP/123 路由，以及可分类控制的高危端口防火墙。
- 高级开关：mixed、TUN、services.api、cache file、NTP。
- 本地状态：自动保存到浏览器 localStorage，也可以导入/导出工坊状态 JSON。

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

## 生成策略

默认配置面向 sing-box 1.14+ 的 JSON 结构，并可切换到 1.15.x 目标：

- 入站只保留监听/TUN 参数，流量嗅探迁移为 `route.rules[].action = "sniff"`。
- 路由规则使用 `action: "route"` 与 `outbound`，拒绝和 DNS 劫持使用 `action: "reject"` / `action: "hijack-dns"`，不再生成 legacy `block`/`dns` 特殊出站。
- 分流组使用 sing-box outbound 的 `selector` 与 `urltest`。
- 节点链式代理使用 outbound Dial Fields 的 `detour`，只在上游不是 `DIRECT` 且不是自身时输出。
- 节点可单独设置 IP 策略（优先/仅 IPv4、优先/仅 IPv6）与域名解析器，生成 1.12+ 的 outbound `domain_resolver: { server, strategy }`，不再输出已移除的 `domain_strategy`；未选解析器时使用 `route.default_domain_resolver`。DNS 未启用或节点使用链式上游时不输出（sing-box 设置 detour 后会忽略其他 Dial Fields）。mihomo 的 `ip-version` 与 sing-box JSON 中的 `domain_resolver`/旧 `domain_strategy` 导入时自动转换。
- 已启用的 remote 规则集输出 URL 与 1.14 `http_client`，local 规则集输出用户填写的 path，inline 规则集输出内联 rules；三者不会相互转换。
- 每个 remote 规则集可在规则页单独选择 `DIRECT`、节点或分流组作为下载出站；相同出站自动复用同一个 `http_client`，local/inline 不创建下载 client。
- DNS 页的规则集条件从规则页已有条目中多选，选择器会显示 tag、remote/local/inline 类型和启用状态，不再依赖手动输入标签。
- DNS 使用独立架构页生成 1.14 兼容结构：默认包含 `hosts_fix`、`local-dns`、`fakeip`、`ggdns`、`backup-dns`，远程 DoH 使用 `domain_resolver` 自举；DNS 规则使用 `action: "route"`、`action: "evaluate"`、`action: "reject"` 和 `match_response`，不再依赖旧式 `server` 字段语义。
- 严格预设以 Fake-IP 为默认地址解析并拒绝 STUN/DTLS；游戏预设关闭 Fake-IP、使用代理 DoH 返回真实 IP，并把 STUN/DTLS 强制送往不含 DIRECT 的 `DNS-PROXY`。
- 严格和游戏预设会自动添加所需 remote 规则集，并通过 `DNS-PROXY` 下载；用户在规则页改成 local 或 inline 后，生成配置会严格遵循新类型。
- DNS 页可配置 DoT/mDNS 端口、已知 DoH/HTTPDNS 规则集、STUN 常用端口及规则集下载 HTTP client 的 detour。
- 自定义 DNS 预设只保存 DNS/TUN 联动字段和被引用的规则集描述，不包含节点、订阅、密码或普通路由规则；应用预设不会覆盖这些数据。
- 路由可生成 QUIC/STUN/DNS 特殊端口拦截、私有 IP 直连、Fake-IP 网段代理、`route-options` 和 `resolve` 动作。
- DNS hijack 默认使用逻辑 OR 同时覆盖目标端口 53 与嗅探到的 DNS 协议，并紧跟 sniff，减少传统 DNS 绕过。
- NTP 默认以逻辑 OR 匹配 `protocol: ntp` 与 UDP/123 并直连；顶层 `ntp` 可单独选择连接 detour 和域名解析器。
- 高危端口防火墙默认只拒绝 BT/PT `6881-6889`、常见木马/后门端口和 VPN 隧道端口，各分类可独立关闭；默认不包含 TCP/UDP 80/443、DNS、NTP、QUIC、STUN/TURN、语音或游戏端口。
- 防火墙默认位于用户规则之后、最终路由之前，也可切换为用户规则之前的全局优先拦截；自定义 TCP/UDP 列表支持单端口及 `start-end`/`start:end` 范围，并检查 DNS、NTP、QUIC、STUN 和网页端口冲突。
- TUN 支持 `udp_timeout`、`endpoint_independent_nat`、自定义地址、MTU 和 stack。
- 概览页「目标版本」选择 `1.15.x`（alpha）时按 1.15 迁移说明生成：TUN 不再输出已弃用的 `stack`（1.17 移除），改用 sing-tun 自有网络栈，可选输出 Linux `multi_queue`；cache file 可输出 `buffer_size` 与 `flush_interval`；Android/iOS 导出同样不写 `stack`。其他目标版本保持 1.14 结构。
- API 默认使用 sing-box 1.14 的 `services.api`，也可切换到旧 `experimental.clash_api`。
- 路由默认输出 `route.default_domain_resolver`，DNS 服务器自身域名会输出 `domain_resolver`，避免 1.14 中 DNS rule `outbound` 和 outbound `domain_strategy` 迁移带来的兼容问题。
- cache file 默认使用 `store_dns` 与 `store_fakeip`，不再生成 `dns.independent_cache` 或 `experimental.cache_file.store_rdrc`。
- 右侧预览会扫描常见 1.14 不兼容字段，包括旧 DNS server `address`、legacy inbound sniff 字段、legacy special outbound、DNS rule `outbound` 和未设置 `match_response` 的响应地址匹配。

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
