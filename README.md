# sing-box 配置工坊

一个纯静态 WebUI，用来一键生成 sing-box `config.json`。直接打开 `index.html` 即可使用，不需要安装依赖或启动后端。

## 功能

- 导入和自定义节点：支持手动添加，也支持粘贴/文件导入 `ss://`、`vmess://`、`vless://`、`trojan://`、`hysteria2://`、`tuic://`、`socks://`、`http://` 等常见分享链接。
- mihomo/Clash 订阅转换：支持从 YAML `proxies:` 列表提取 ss、vmess、vless、trojan、hysteria2、tuic、socks5、http 节点并写入 sing-box 节点。
- 链式代理：节点可选择上游出站，生成 sing-box 1.14 outbound `detour`，mihomo 的 `dialer-proxy` 会自动转换。
- 订阅链接管理：保存订阅 URL，可尝试浏览器直接抓取；如果返回 base64、分享链接或 mihomo YAML，会自动转换；如果遇到跨域限制，可以复制订阅内容后粘贴导入。
- 可视化规则集：支持 remote/local/inline `rule_set`，并提供离线安全、本地规则集、远程规则集三种输出模式。
- 可视化路由规则：支持规则集、域名后缀、关键词、正则、IP CIDR、私有 IP、IP 版本、端口、协议、进程、Clash 模式、route-options、resolve 和原始 JSON 条件。
- 自定义分流组：支持 `selector` 和 `urltest`，可包含全部节点或手动选择成员。
- 配置预览与导出：右侧实时预览 JSON，可复制或下载 `config.json`。
- 高级开关：mixed、TUN、Fake-IP、DNS 分流、DNS hijack、QUIC/STUN 拦截、services.api、cache file、NTP。
- 本地状态：自动保存到浏览器 localStorage，也可以导入/导出工坊状态 JSON。

## 使用

1. 在浏览器中打开 `index.html`。
2. 进入「节点」页，手动新增节点，或粘贴订阅内容、分享链接、mihomo YAML 导入。
3. 进入「分流组」页，确认 `AUTO`、`PROXY`、`AI`、`MEDIA` 等分组成员。
4. 进入「规则」页，调整规则集和路由规则顺序。
5. 在右侧预览确认无告警后，点击「下载 config.json」。

## 验证

```bash
node --check app.js
node smoke-test.mjs
```

## 生成策略

默认配置面向 sing-box 1.14+ 的 JSON 结构：

- 入站只保留监听/TUN 参数，流量嗅探迁移为 `route.rules[].action = "sniff"`。
- 路由规则使用 `action: "route"` 与 `outbound`，拒绝和 DNS 劫持使用 `action: "reject"` / `action: "hijack-dns"`，不再生成 legacy `block`/`dns` 特殊出站。
- 分流组使用 sing-box outbound 的 `selector` 与 `urltest`。
- 节点链式代理使用 outbound Dial Fields 的 `detour`，只在上游不是 `DIRECT` 且不是自身时输出。
- 默认使用离线安全规则集模式，生成配置不会在启动时强制访问 SagerNet/CDN 规则集；本地规则集模式会把默认 remote 规则集转换为 `type: "local"` 与 `.srs` 路径，远程规则集模式才输出 1.14 的 `http_client`。
- 远程规则集模式使用 SRS binary 格式、jsDelivr CDN URL 与 1.14 的 `http_client`，不再生成已弃用的 `download_detour`。
- DNS 使用 1.12 新 server 格式，普通 DNS 会从 `https://`、`tls://`、纯 IP 等输入转换为 `type/server/path`，Fake-IP 写入 `dns.servers[].type = "fakeip"`；支持 hosts 自举、DNS 超时、缓存容量、乐观缓存、查询类型拒绝和 Fake-IP TTL。
- 路由可生成 QUIC/STUN/DNS 特殊端口拦截、私有 IP 直连、Fake-IP 网段代理、`route-options` 和 `resolve` 动作。
- TUN 支持 `udp_timeout`、`endpoint_independent_nat`、自定义地址、MTU 和 stack。
- API 默认使用 sing-box 1.14 的 `services.api`，也可切换到旧 `experimental.clash_api`。
- 路由默认输出 `route.default_domain_resolver`，DNS 服务器自身域名会输出 `domain_resolver`，避免 1.14 中 DNS rule `outbound` 和 outbound `domain_strategy` 迁移带来的兼容问题。
- cache file 默认使用 `store_dns` 与 `store_fakeip`，不再生成 `dns.independent_cache` 或 `experimental.cache_file.store_rdrc`。
- 右侧预览会扫描常见 1.14 不兼容字段，包括旧 DNS server `address`、legacy inbound sniff 字段、legacy special outbound、DNS rule `outbound` 和未设置 `match_response` 的响应地址匹配。

## 参考

- sing-box 官方配置文档
- `sagernet/sing-box` 源码中的 option 配置结构
- `huixiao666/pk-box` 配置实践
- GUI-for-Cores Plugin Hub 的快速配置向导插件

本仓库当前没有后端代理，订阅抓取会受浏览器 CORS 限制；这不是配置生成器错误，粘贴订阅返回内容即可绕过。

## mihomo 转换范围

转换器会读取 `proxies:` 下的节点对象，支持块状 YAML 和 `{...}` inline map。常见字段会映射到 sing-box 节点：

- `name/type/server/port` → 节点标签、协议、服务器和端口
- `cipher/password/uuid/flow/alpn/sni/servername/client-fingerprint` → 协议凭据和 TLS
- `network/ws-opts/grpc-opts/http-opts` → sing-box transport
- `skip-cert-verify` → `tls.insecure`
- `reality-opts` → `tls.reality`

完整 mihomo 规则、策略组和 provider 当前不会自动转换；规则和分流组仍建议在 WebUI 里可视化编辑。
