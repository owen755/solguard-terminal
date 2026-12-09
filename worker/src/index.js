const ALLOWED_PREFIXES = [
  "/onchain/networks/solana/",
  "/onchain/search/pools",
  "/simple/price",
];

export default {
  async fetch(request, env, ctx) {
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);

    // Solana RPC relay for wallet SPL token lookup
    if (url.pathname === "/solana-rpc" && request.method === "POST") {
      const body = await request.text();
      const rpcRes = await fetch("https://api.mainnet-beta.solana.com", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const rpcData = await rpcRes.text();
      return new Response(rpcData, {
        status: rpcRes.status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Strip /cg prefix -> e.g. /cg/onchain/networks/solana/trending_pools
    if (!url.pathname.startsWith("/cg/")) {
      return new Response(JSON.stringify({ error: "Not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cgPath = url.pathname.replace(/^\/cg/, "");
    const isAllowed = ALLOWED_PREFIXES.some((prefix) => cgPath.startsWith(prefix));
    if (!isAllowed) {
      return new Response(JSON.stringify({ error: "Endpoint not permitted" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const isPro = env.CG_PLAN === "pro";
    const baseUrl = isPro
      ? "https://pro-api.coingecko.com/api/v3"
      : "https://api.coingecko.com/api/v3";
    const headerName = isPro ? "x-cg-pro-api-key" : "x-cg-demo-api-key";

    const targetUrl = `${baseUrl}${cgPath}${url.search}`;

    // Cache GET responses at the edge for 30s
    const cache = caches.default;
    const cacheKey = new Request(targetUrl, { method: "GET" });
    let response = await cache.match(cacheKey);

    if (!response) {
      const upstream = await fetch(targetUrl, {
        headers: {
          Accept: "application/json",
          [headerName]: env.CG_API_KEY || "",
        },
      });

      const data = await upstream.text();
      response = new Response(data, {
        status: upstream.status,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=30",
        },
      });

      if (upstream.ok) {
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
      }
    }

    const finalHeaders = new Headers(response.headers);
    Object.entries(corsHeaders).forEach(([k, v]) => finalHeaders.set(k, v));

    return new Response(response.body, {
      status: response.status,
      headers: finalHeaders,
    });
  },
};
