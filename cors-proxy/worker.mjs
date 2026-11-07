// sing-box 配置工坊：自建订阅抓取 CORS 代理（Cloudflare Workers）
//
// 用法：GET https://<worker>/?key=<ACCESS_KEY>&url=<encodeURIComponent(订阅地址)>[&ua=<User-Agent>]
//
// 环境变量（在 Worker 的 Settings → Variables 中配置，建议 ACCESS_KEY 设为 Secret）：
//   ACCESS_KEY       访问密钥；设置后请求必须带正确的 key，强烈建议设置，避免被当作开放代理
//   ALLOWED_ORIGINS  允许调用的页面来源，逗号分隔，如 https://example.github.io,null（null 即本地直接打开 index.html）
//                    留空表示允许任意来源
//   ALLOWED_HOSTS    允许抓取的订阅域名，逗号分隔，支持子域名匹配；留空表示不限制
//   DEFAULT_UA       转发给订阅服务器的默认 User-Agent；留空时沿用浏览器的 User-Agent

export default {
  async fetch(request, env = {}) {
    const origin = request.headers.get("Origin");
    const allowedOrigins = splitList(env.ALLOWED_ORIGINS);
    if (allowedOrigins.length && !allowedOrigins.includes(origin || "")) {
      return new Response("Origin not allowed", { status: 403 });
    }
    const cors = {
      "Access-Control-Allow-Origin": allowedOrigins.length ? origin : "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Accept",
      "Access-Control-Expose-Headers": "Subscription-Userinfo, Content-Disposition",
      Vary: "Origin",
    };

    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return text("Method not allowed", 405, cors);

    const params = new URL(request.url).searchParams;
    if (env.ACCESS_KEY && params.get("key") !== env.ACCESS_KEY) return text("Invalid key", 401, cors);

    let target;
    try {
      target = new URL(params.get("url") || "");
    } catch {
      return text("Missing or invalid url parameter", 400, cors);
    }
    if (!["http:", "https:"].includes(target.protocol)) return text("Only http/https targets are allowed", 400, cors);

    const allowedHosts = splitList(env.ALLOWED_HOSTS).map((host) => host.toLowerCase());
    const host = target.hostname.toLowerCase();
    if (allowedHosts.length && !allowedHosts.some((item) => host === item || host.endsWith(`.${item}`))) {
      return text("Target host not allowed", 403, cors);
    }

    const userAgent = params.get("ua") || env.DEFAULT_UA || request.headers.get("User-Agent") || "";
    let upstream;
    try {
      upstream = await fetch(target.toString(), {
        headers: {
          Accept: request.headers.get("Accept") || "*/*",
          ...(userAgent ? { "User-Agent": userAgent } : {}),
        },
        redirect: "follow",
      });
    } catch (error) {
      return text(`Upstream fetch failed: ${error?.message || error}`, 502, cors);
    }

    const headers = new Headers(cors);
    headers.set("Cache-Control", "no-store");
    for (const name of ["Content-Type", "Subscription-Userinfo", "Content-Disposition"]) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};

function splitList(value) {
  return String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
}

function text(body, status, headers) {
  return new Response(body, { status, headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
}
