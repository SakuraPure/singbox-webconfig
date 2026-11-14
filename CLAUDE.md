# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

sing-box 配置工坊: a pure static WebUI (no build step, no dependencies, no backend) that generates a sing-box **1.14+** `config.json`. Open `index.html` directly in a browser. UI text and README are in Chinese.

## Commands

```bash
node --check app.js      # syntax check
node smoke-test.mjs      # the only test suite; throws on first failed assertion
node mcp/server.mjs --state <file>   # MCP server on stdio (smoke-test also spawns it)
cd desktop && node scripts/copy-web.mjs && cd src-tauri && cargo test   # Sarrange Rust tests
```

There is no package.json, linter, or test runner. To test a single behavior, add or temporarily isolate an assertion block in `smoke-test.mjs` (it is one linear script, not a framework). The smoke test writes generated output to `.codex-tasks/20260706-singbox-114-support/raw/{generated,converted}-config.json` (gitignored) — useful for inspecting the full generated config.

## Architecture

- `index.html` loads four plain scripts in order: `ruleset-hub-data.js` (sets `window.__RULESET_HUB_DATA__`, a single-line minified rule-set index), `dns-wiki.js` (sets `window.__DNS_WIKI_DATA__`, content for the Wiki tab), `mcp/workshop-tools.js` (sets `window.SingboxWorkshopMcp`; the MCP page lists its tools), then `app.js`.
- `app.js` (~6400 lines) is one IIFE holding all logic. Key flow:
  - A single mutable `state` object (`createDefaultState()` → `normalizeState()`), persisted to `localStorage` under `singbox-webconfig-state-v1` via `persistState()`/`loadState()`. Any new state field needs a default and normalization so old saved states and imported state JSON still load.
  - Rendering is string-template based: `render()` / `renderCurrentView()` rebuild the active tab panel's `innerHTML` (`renderNodes`, `renderRules`, `renderDns`, `renderSettings`, …).
  - Event handling is delegated at `document` level: `handleDocumentClick` dispatches on `data-action` attributes, and `handleBoundInput` writes form values back into `state` using `data-bind="path.in.state"` attributes. New UI controls should use these attributes rather than attaching per-element listeners.
  - `refreshPreview()` → `buildConfig()` (composed of `buildInbounds`, `buildOutbounds`, `buildRoute`, `buildDns`, `buildServices`, `buildExperimental`, `buildHttpClients`) → `validateConfig()` which produces the warnings list, including 1.14-incompatibility scans.
  - The experimental 实验室 (`labs`) view draws the DNS architecture SVG from `buildConfig()` output, not from `state` (`buildDnsGraph` → `renderDnsGraphSvg`), so it stays in sync with the preview. When the generated `dns`/`route` shape changes, check the graph too.
  - Importers: share-link parsers (`ss://`, `vmess://`, `vless://`, …), base64 subscription decoding, and a hand-written mihomo/Clash YAML `proxies:` parser (`parseMihomoYaml`, no YAML library).
- `desktop/` is **Sarrange**, a separate Windows client that runs the sing-box core. Never brand it "sing-box": sing-box's LICENSE forbids using the name or implying association without consent, so "sing-box" only appears descriptively ("uses the official sing-box core"). The app identifier `io.github.singbox-webconfig.desktop` (data dir) and the localStorage keys keep their old names on purpose: renaming them would lose users' profiles and workshop state. (Tauri 2; Rust in `desktop/src-tauri/src`, dependency-free UI in `desktop/ui/client.js`) that runs the official sing-box CLI from `desktop/core/` and embeds this workshop in an iframe as one feature. `scripts/copy-web.mjs` assembles `desktop/dist/` (client UI at the root, workshop under `workshop/`); `cargo build` needs it to exist. The workshop only knows the client through `embedHost` (`window.parent.__SINGBOX_CLIENT_HOST__`, same origin): when embedded, `refreshPreview` reports every generated config via `workshopConfigChanged`, `appFetch` routes fetches through the client, and the saved state key gets a `:<profileId>` suffix. Keep workshop changes inert when `embedHost` is null. Applying a config = `sing-box check` + core restart (no in-process reload on Windows); mode/group switches go through the Clash API proxied by Rust (`clash_request`).
- `mcp/headless.mjs` runs `dns-wiki.js` and `app.js` inside `node:vm` with a stubbed DOM (`ElementStub`, fake `localStorage`, optional `fetch`/timers/hub data). Both `smoke-test.mjs` and the MCP server load the workshop through it. Setting `window.__SINGBOX_WEBCONFIG_TEST__` makes `app.js` expose `window.__SINGBOX_WEBCONFIG_TEST_API__` (bottom of `app.js`). If a test needs a new internal function, add it to that API object. If `app.js` starts using a new DOM or browser API at startup, extend the stubs in `mcp/headless.mjs`.
- MCP has two hosts sharing one tool layer. `mcp/workshop-tools.js` (UMD: CommonJS in Node, `window.SingboxWorkshopMcp` in browsers) defines the workshop tools (`createWorkshopTools`) and the JSON-RPC handling (`createRpcHandler`). Tools run on `editingApi()` from `app.js`, which must never call `confirm()` or other UI prompts. `mcp/server.mjs` is the dependency-free stdio server: it gets the API through the test API of a headless workshop and adds file tools (`export_state`, `import_state`, `output_path`). Sarrange gets the same API from the embedded workshop as `window.__SINGBOX_WORKSHOP__.editing` (only when embedded), and `desktop/ui/client.js` adds a `profile` argument plus client tools. `src-tauri/src/mcp.rs` only relays JSON-RPC: an HTTP endpoint on 127.0.0.1 (Host check, no `Origin`, bearer token in `<data>/mcp.json`) emits `mcp://request` to the UI and waits for `mcp_respond`; `sarrange --mcp` is a stdio bridge to it that exits before Tauri starts. MCP is off by default (`settings.mcp`), and tools that change what the core runs (connect, apply, switch profile/mode/node) are listed only with `settings.mcp.allowRuntime`, which also stays off by default so an assistant cannot cut the user's connection. `scripts/copy-web.mjs` copies `mcp/workshop-tools.js` into `dist/workshop/mcp/`. Settings and dialog fields describe themselves: the five field helpers (`textField`, `textareaField`, `numberField`, `selectField`, `checkboxField`) and `dnsRuleSetPicker` call `recordField`, which records only while `collectFields()` runs. Controls built with these helpers therefore appear in MCP automatically. A control that bypasses them (a raw `<textarea>`, the group member checkboxes) needs an entry in `extraItemFields`, and a dialog's `dialog.<key>` bind must equal the item's state key. Tool results show credentials (node password/uuid/username, subscription URLs, Clash secret) as `<hidden>`, and writing `<hidden>` back keeps the stored value. State is saved to a file in the WebUI's export-state format.

## Generation invariants (see README "生成策略" for the full list)

- Target the sing-box 1.14 schema: route rules use `action` (`route`/`reject`/`hijack-dns`/`sniff`/`resolve`/`route-options`); no legacy `block`/`dns` special outbounds, no inbound sniff fields, no DNS server `address` or DNS rule `outbound`; DNS servers use `domain_resolver`; remote rule sets download via top-level `http_clients`.
- `state.meta.version` is the target version. Only `"1.15.x"` changes output (checked via `targetsSingBox115()`): no TUN `stack`, plus the 1.15-only `multi_queue` and `cache_file.buffer_size`/`flush_interval`. All other values generate the 1.14 schema. New 1.15-only fields must be gated the same way.
- The rule-set type chosen on the Rules page (remote/local/inline) is authoritative — other pages (e.g. DNS presets) must never convert it.
- Node chaining emits outbound `detour` only when the upstream is not `DIRECT` and not itself. anytls/trojan/hysteria2/tuic always get `tls`.
- DNS presets store only DNS/TUN-linked fields and referenced rule-set descriptors — never nodes, subscriptions, or credentials.
- Subscription fetches and Ruleset Hub updates are browser `fetch` calls subject to CORS; there is intentionally no backend proxy.

When changing generation behavior, update the matching README section and add an assertion to `smoke-test.mjs`.
