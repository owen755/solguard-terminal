const ALLOWED_CG_PREFIXES = [
  "/onchain/networks/solana/",
  "/onchain/search/pools",
  "/simple/price",
];

const ALLOWED_RPC_METHODS = new Set([
  "getBalance",
  "getParsedTokenAccountsByOwner",
  "getAccountInfo",
]);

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

    // 1. Solana Mainnet RPC Relay (Wallet balances + Mint/Freeze authority audit)
    if (url.pathname === "/solana-rpc" && request.method === "POST") {
      try {
        const payload = await request.json();
        if (!ALLOWED_RPC_METHODS.has(payload?.method)) {
          return new Response(JSON.stringify({ error: "RPC method not allowed" }), {
            status: 403,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const rpcEndpoint = env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com";
        const rpcRes = await fetch(rpcEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const rpcData = await rpcRes.text();
        return new Response(rpcData, {
          status: rpcRes.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message || "RPC relay failed" }), {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // 2. Jupiter Swap V1 Quote Relay (Aggregated price impact & DEX route hops)
    if (url.pathname === "/jup/quote" && request.method === "GET") {
      try {
        const jupBase = env.JUP_API_KEY
          ? "https://api.jup.ag/swap/v1/quote"
          : "https://lite-api.jup.ag/swap/v1/quote";
        const jupUrl = `${jupBase}${url.search}`;
        const headers = { Accept: "application/json" };
        if (env.JUP_API_KEY) headers["x-api-key"] = env.JUP_API_KEY;

        const jupRes = await fetch(jupUrl, { headers });
        const jupText = await jupRes.text();
        return new Response(jupText, {
          status: jupRes.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message || "Jupiter quote unavailable" }), {
          status: 502,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // 3. Grounded AI Risk Copilot (Groq Llama 3.3 70B + deterministic zero-key fallback)
    if (url.pathname === "/ai-copilot" && request.method === "POST") {
      try {
        const body = await request.json();
        const question = String(body?.question || "Audit the selected Solana pool.").slice(0, 500);
        const context = body?.context || {};

        if (!env.GROQ_API_KEY) {
          const fallback = buildDeterministicBrief(question, context);
          return new Response(
            JSON.stringify({ answer: fallback, engine: "SolGuard Deterministic Quant Engine" }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const systemPrompt = [
          "You are SolGuard AI, an institutional Solana DEX liquidity and execution risk analyst.",
          "STRICT GROUNDING RULE: Rely ONLY on the exact live telemetry JSON provided by the user (CoinGecko On-Chain API, Solana Mainnet RPC Mint/Freeze authorities, and Jupiter Swap V1 quotes).",
          "NEVER invent prices, TVL, percentages, or token addresses not present in the JSON.",
          "Structure your answer concisely with: 1) Execution Verdict (SAFE / CAUTION / AVOID), 2) Liquidity & Slippage Check, 3) Contract Authority Status, and 4) Recommended Entry Size.",
          "Keep responses under 160 words in crisp terminal style.",
        ].join(" ");

        const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${env.GROQ_API_KEY}`,
          },
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            temperature: 0.15,
            max_tokens: 320,
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `USER QUERY: ${question}\n\nLIVE TELEMETRY JSON:\n${JSON.stringify(context)}`,
              },
            ],
          }),
        });

        if (!groqRes.ok) {
          const fallback = buildDeterministicBrief(question, context);
          return new Response(
            JSON.stringify({ answer: fallback, engine: "SolGuard Quant Fallback" }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }

        const groqJson = await groqRes.json();
        const answer =
          groqJson?.choices?.[0]?.message?.content?.trim() ||
          buildDeterministicBrief(question, context);

        return new Response(
          JSON.stringify({ answer, engine: "Groq Llama-3.3-70B (Grounded)" }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: err.message || "AI Copilot error" }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // 4. CoinGecko Pro / Analyst On-Chain & Market Proxy
    if (!url.pathname.startsWith("/cg/")) {
      return new Response(JSON.stringify({ error: "Not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cgPath = url.pathname.replace(/^\/cg/, "");
    const isAllowed = ALLOWED_CG_PREFIXES.some((prefix) => cgPath.startsWith(prefix));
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

function buildDeterministicBrief(question, ctx) {
  const sel = ctx.selectedPool;
  const top = Array.isArray(ctx.topCandidates) ? ctx.topCandidates : [];
  const qLower = question.toLowerCase();

  if ((qLower.includes("safest") || qLower.includes("rank") || qLower.includes("best")) && top.length > 0) {
    const sorted = [...top].sort((a, b) => (b.riskScore || 0) - (a.riskScore || 0)).slice(0, 3);
    const lines = sorted.map(
      (p, idx) =>
        `${idx + 1}. ${p.name} (${p.dex}) — Score ${p.riskScore}/100 | TVL $${Math.round(p.reserveUsd).toLocaleString()} | 24h Vol $${Math.round(p.volume24h).toLocaleString()}`
    );
    return `TOP LIQUIDITY-SAFE SETUPS IN CURRENT FEED:\n${lines.join("\n")}\n\nVERDICT: Prioritize pools scoring >= 70 with revoked mint/freeze authorities and keep single-order impact under your slippage cap.`;
  }

  if (!sel) {
    return "Select any Solana pool in the scanner table to generate a grounded liquidity, authority, and slippage audit.";
  }

  const verdict = sel.riskScore >= 70 ? "SAFE TO SIZE" : sel.riskScore >= 45 ? "CAUTION — REDUCE SIZE" : "AVOID / HIGH TRAP RISK";
  const authSummary = sel.mintSecurity
    ? `Mint: ${sel.mintSecurity.mintRevoked ? "REVOKED" : "ACTIVE (RISK)"} | Freeze: ${sel.mintSecurity.freezeDisabled ? "DISABLED" : "ACTIVE (HONEYPOT RISK)"}`
    : "Authority check pending";
  const jupLine = sel.jupiterImpactPct !== null && sel.jupiterImpactPct !== undefined
    ? ` | Jupiter Route Impact: ${Number(sel.jupiterImpactPct).toFixed(2)}%`
    : "";

  return [
    `VERDICT: ${verdict} (${sel.name} on ${sel.dex} — Risk Score ${sel.riskScore}/100)`,
    `LIQUIDITY & FLOW: TVL $${Math.round(sel.reserveUsd).toLocaleString()} | 24h Vol $${Math.round(sel.volume24h).toLocaleString()} | 1H Buys ${sel.buyRatio1h}%${jupLine}`,
    `CONTRACT SECURITY: ${authSummary}`,
    `EXECUTION PLAN: Cap entry at $${Number(sel.recommendedEntryUsd || 0).toFixed(2)} (~${Number(sel.estSlippagePct || 0).toFixed(2)}% AMM slip) to protect exit depth.`,
  ].join("\n");
}