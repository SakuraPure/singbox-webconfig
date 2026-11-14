# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

sing-box 配置工坊: a pure static WebUI (no build step, no dependencies, no backend) that generates a sing-box **1.14+** `config.json`. Open `index.html` directly in a browser. UI text and README are in Chinese.

## Commands

```bash
node --check app.js      # syntax check
node smoke-test.mjs      # the only test suite; throws on first failed assertion
```

There is no package.json, linter, or test runner. To test a single behavior, add or temporarily isolate an assertion block in `smoke-test.mjs` (it is one linear script, not a framework). The smoke test writes generated output to `.codex-tasks/20260706-singbox-114-support/raw/{generated,converted}-config.json` (gitignored) — useful for inspecting the full generated config.

## Architecture

- `index.html` loads three plain scripts in order: `ruleset-hub-data.js` (sets `window.__RULESET_HUB_DATA__`, a single-line minified rule-set index), `dns-wiki.js` (sets `window.__DNS_WIKI_DATA__`, content for the Wiki tab), then `app.js`.
- `app.js` (~6400 lines) is one IIFE holding all logic. Key flow:
  - A single mutable `state` object (`createDefaultState()` → `normalizeState()`), persisted to `localStorage` under `singbox-webconfig-state-v1` via `persistState()`/`loadState()`. Any new state field needs a default and normalization so old saved states and imported state JSON still load.
  - Rendering is string-template based: `render()` / `renderCurrentView()` rebuild the active tab panel's `innerHTML` (`renderNodes`, `renderRules`, `renderDns`, `renderSettings`, …).
  - Event handling is delegated at `document` level: `handleDocumentClick` dispatches on `data-action` attributes, and `handleBoundInput` writes form values back into `state` using `data-bind="path.in.state"` attributes. New UI controls should use these attributes rather than attaching per-element listeners.
  - `refreshPreview()` → `buildConfig()` (composed of `buildInbounds`, `buildOutbounds`, `buildRoute`, `buildDns`, `buildServices`, `buildExperimental`, `buildHttpClients`) → `validateConfig()` which produces the warnings list, including 1.14-incompatibility scans.
  - The experimental 实验室 (`labs`) view draws the DNS architecture SVG from `buildConfig()` output, not from `state` (`buildDnsGraph` → `renderDnsGraphSvg`), so it stays in sync with the preview. When the generated `dns`/`route` shape changes, check the graph too.
  - Importers: share-link parsers (`ss://`, `vmess://`, `vless://`, …), base64 subscription decoding, and a hand-written mihomo/Clash YAML `proxies:` parser (`parseMihomoYaml`, no YAML library).
- `desktop/` is **Sarrange**, a separate Windows client that runs the sing-box core. Never brand it "sing-box": sing-box's LICENSE forbids using the name or implying association without consent, so "sing-box" only appears descriptively ("uses the official sing-box core"). The app identifier `io.github.singbox-webconfig.desktop` (data dir) and the localStorage keys keep their old names on purpose: renaming them would lose users' profiles and workshop state. (Tauri 2; Rust in `desktop/src-tauri/src`, dependency-free UI in `desktop/ui/client.js`) that runs the official sing-box CLI from `desktop/core/` and embeds this workshop in an iframe as one feature. `scripts/copy-web.mjs` assembles `desktop/dist/` (client UI at the root, workshop under `workshop/`); `cargo build` needs it to exist. The workshop only knows the client through `embedHost` (`window.parent.__SINGBOX_CLIENT_HOST__`, same origin): when embedded, `refreshPreview` reports every generated config via `workshopConfigChanged`, `appFetch` routes fetches through the client, and the saved state key gets a `:<profileId>` suffix. Keep workshop changes inert when `embedHost` is null. Applying a config = `sing-box check` + core restart (no in-process reload on Windows); mode/group switches go through the Clash API proxied by Rust (`clash_request`).
- `smoke-test.mjs` runs `dns-wiki.js` and `app.js` inside `node:vm` with a stubbed DOM (`ElementStub`, fixed element id list, fake `localStorage`/`fetch`). Setting `window.__SINGBOX_WEBCONFIG_TEST__` makes `app.js` expose `window.__SINGBOX_WEBCONFIG_TEST_API__` (bottom of `app.js`). If a test needs a new internal function, add it to that API object. If `app.js` starts using a new element id at startup or a new DOM/browser API, the stubs in `smoke-test.mjs` may need extending.

## Generation invariants (see README "生成策略" for the full list)

- Target the sing-box 1.14 schema: route rules use `action` (`route`/`reject`/`hijack-dns`/`sniff`/`resolve`/`route-options`); no legacy `block`/`dns` special outbounds, no inbound sniff fields, no DNS server `address` or DNS rule `outbound`; DNS servers use `domain_resolver`; remote rule sets download via top-level `http_clients`.
- `state.meta.version` is the target version. Only `"1.15.x"` changes output (checked via `targetsSingBox115()`): no TUN `stack`, plus the 1.15-only `multi_queue` and `cache_file.buffer_size`/`flush_interval`. All other values generate the 1.14 schema. New 1.15-only fields must be gated the same way.
- The rule-set type chosen on the Rules page (remote/local/inline) is authoritative — other pages (e.g. DNS presets) must never convert it.
- Node chaining emits outbound `detour` only when the upstream is not `DIRECT` and not itself. anytls/trojan/hysteria2/tuic always get `tls`.
- DNS presets store only DNS/TUN-linked fields and referenced rule-set descriptors — never nodes, subscriptions, or credentials.
- Subscription fetches and Ruleset Hub updates are browser `fetch` calls subject to CORS; there is intentionally no backend proxy.

When changing generation behavior, update the matching README section and add an assertion to `smoke-test.mjs`.
