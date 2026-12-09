export function normalizePool(pool, included = []) {
  const attr = pool.attributes || {};
  const rel = pool.relationships || {};

  const baseId = rel.base_token?.data?.id;
  const quoteId = rel.quote_token?.data?.id;
  const dexId = rel.dex?.data?.id;

  const baseToken = included.find((item) => item.id === baseId)?.attributes || {};
  const quoteToken = included.find((item) => item.id === quoteId)?.attributes || {};
  const dex = included.find((item) => item.id === dexId)?.attributes || {};

  const reserveUsd = parseFloat(attr.reserve_in_usd || "0");
  const volume24h = parseFloat(attr.volume_usd?.h24 || "0");
  const volume1h = parseFloat(attr.volume_usd?.h1 || "0");
  const priceUsd = parseFloat(attr.base_token_price_usd || "0");
  const fdvUsd = parseFloat(attr.fdv_usd || "0");
  const priceChange1h = parseFloat(attr.price_change_percentage?.h1 || "0");
  const priceChange24h = parseFloat(attr.price_change_percentage?.h24 || "0");

  const tx1h = attr.transactions?.h1 || { buys: 0, sells: 0 };
  const tx24h = attr.transactions?.h24 || { buys: 0, sells: 0 };

  return {
    id: pool.id,
    address: attr.address || "",
    name: attr.name || `${baseToken.symbol || "TOKEN"} / ${quoteToken.symbol || "SOL"}`,
    baseSymbol: baseToken.symbol || (attr.name ? attr.name.split("/")[0].trim() : "TOKEN"),
    baseName: baseToken.name || "Unknown Token",
    baseAddress: baseToken.address || (baseId ? baseId.replace("solana_", "") : ""),
    baseImage: baseToken.image_url || "",
    quoteSymbol: quoteToken.symbol || "SOL",
    dexName: dex.name || (dexId ? dexId.toUpperCase() : "Solana DEX"),
    createdAt: attr.pool_created_at || null,
    priceUsd,
    reserveUsd,
    volume24h,
    volume1h,
    fdvUsd,
    priceChange1h,
    priceChange24h,
    buys1h: Number(tx1h.buys || 0),
    sells1h: Number(tx1h.sells || 0),
    buys24h: Number(tx24h.buys || 0),
    sells24h: Number(tx24h.sells || 0),
  };
}

export function analyzeMintSecurity(accountInfoResult) {
  const value = accountInfoResult?.value;
  if (!value) return null;

  const owner = value.owner || "";
  const isToken2022 = owner === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
  const parsedInfo = value.data?.parsed?.info;
  if (!parsedInfo) return null;

  const mintAuthority = parsedInfo.mintAuthority || null;
  const freezeAuthority = parsedInfo.freezeAuthority || null;

  return {
    program: isToken2022 ? "TOKEN-2022" : "SPL-TOKEN",
    isToken2022,
    decimals: Number(parsedInfo.decimals ?? 9),
    mintAuthority,
    freezeAuthority,
    mintRevoked: !mintAuthority,
    freezeDisabled: !freezeAuthority,
  };
}

export function analyzePoolRisk(pool, proposedTradeUsd = 250, mintSecurity = null) {
  const flags = [];
  let score = 100;

  if (mintSecurity) {
    if (!mintSecurity.mintRevoked) {
      score -= 20;
      flags.push({ level: "high", text: "Mint Authority ACTIVE: Creator can mint new supply" });
    }
    if (!mintSecurity.freezeDisabled) {
      score -= 30;
      flags.push({ level: "high", text: "Freeze Authority ACTIVE: Wallets can be blacklisted from selling" });
    }
  }

  if (pool.reserveUsd < 10000) {
    score -= 45;
    flags.push({ level: "high", text: "Critical illiquidity: Pool TVL under $10k" });
  } else if (pool.reserveUsd < 50000) {
    score -= 25;
    flags.push({ level: "med", text: "Thin liquidity: Pool TVL under $50k" });
  } else if (pool.reserveUsd < 150000) {
    score -= 10;
    flags.push({ level: "low", text: "Moderate pool depth ($50k-$150k)" });
  }

  const effectiveSideLiquidity = Math.max(pool.reserveUsd * 0.5, 1);
  const estSlippagePct = (proposedTradeUsd / (effectiveSideLiquidity + proposedTradeUsd)) * 100;

  if (estSlippagePct > 5) {
    score -= 25;
    flags.push({ level: "high", text: `Severe entry slippage (~${estSlippagePct.toFixed(2)}%) for $${proposedTradeUsd}` });
  } else if (estSlippagePct > 1.5) {
    score -= 10;
    flags.push({ level: "med", text: `Elevated slippage (~${estSlippagePct.toFixed(2)}%) for $${proposedTradeUsd}` });
  }

  const volToLiq = pool.reserveUsd > 0 ? pool.volume24h / pool.reserveUsd : 0;
  if (volToLiq > 15) {
    score -= 10;
    flags.push({ level: "med", text: `Extreme turnover (${volToLiq.toFixed(1)}x Vol/TVL) — high volatility` });
  }

  const fdvToLiq = pool.reserveUsd > 0 && pool.fdvUsd > 0 ? pool.fdvUsd / pool.reserveUsd : 0;
  if (fdvToLiq > 100) {
    score -= 15;
    flags.push({ level: "high", text: `FDV/Liquidity imbalance (${Math.round(fdvToLiq)}x) — high dump risk` });
  }

  const totalTx1h = pool.buys1h + pool.sells1h;
  const buyRatio1h = totalTx1h > 0 ? (pool.buys1h / totalTx1h) * 100 : 50;
  if (totalTx1h >= 10 && buyRatio1h < 32) {
    score -= 10;
    flags.push({ level: "med", text: `Heavy 1H sell pressure (${buyRatio1h.toFixed(0)}% buys)` });
  }

  score = Math.max(5, Math.min(100, Math.round(score)));

  let tier = { label: "LOW RISK", color: "emerald" };
  if (score < 45) tier = { label: "EXTREME RISK", color: "rose" };
  else if (score < 70) tier = { label: "ELEVATED RISK", color: "amber" };

  return {
    score,
    tier,
    estSlippagePct,
    volToLiq,
    fdvToLiq,
    buyRatio1h,
    flags: flags.length ? flags : [{ level: "ok", text: "Healthy pool liquidity, revoked authorities & balanced flow" }],
  };
}

export function calculatePositionSize({
  accountUsd,
  riskPct,
  stopLossPct,
  maxPoolImpactPct,
  poolReserveUsd,
}) {
  const safeAccount = Math.max(0, Number(accountUsd) || 0);
  const safeRisk = Math.max(0.1, Number(riskPct) || 1);
  const safeStop = Math.max(0.5, Number(stopLossPct) || 10);
  const safeImpact = Math.max(0.1, Number(maxPoolImpactPct) || 1);

  const dollarAtRisk = safeAccount * (safeRisk / 100);
  const riskBasedPositionUsd = dollarAtRisk / (safeStop / 100);

  const oneSidedLiq = Math.max(0, (Number(poolReserveUsd) || 0) * 0.5);
  const liquidityCapUsd = oneSidedLiq * (safeImpact / 100);

  const recommendedUsd =
    poolReserveUsd > 0 ? Math.min(riskBasedPositionUsd, liquidityCapUsd) : riskBasedPositionUsd;
  const isLiquidityCapped = poolReserveUsd > 0 && liquidityCapUsd < riskBasedPositionUsd;

  const expectedSlippagePct =
    oneSidedLiq > 0 ? (recommendedUsd / (oneSidedLiq + recommendedUsd)) * 100 : 0;

  return {
    dollarAtRisk,
    riskBasedPositionUsd,
    liquidityCapUsd,
    recommendedUsd,
    isLiquidityCapped,
    expectedSlippagePct,
  };
}

export function buildTradeBrief({ pool, risk, calc, mintSecurity, jupQuote, stopLossPct }) {
  if (!pool || !risk || !calc) return "";
  const stopPrice = pool.priceUsd * (1 - Number(stopLossPct || 10) / 100);
  const authLine = mintSecurity
    ? `Mint: ${mintSecurity.mintRevoked ? "REVOKED" : "ACTIVE"} | Freeze: ${mintSecurity.freezeDisabled ? "DISABLED" : "ACTIVE"} (${mintSecurity.program})`
    : "Authority: Unverified";
  const jupLine = jupQuote
    ? `Jupiter Aggregated Impact: ${jupQuote.priceImpactPct.toFixed(2)}% via ${jupQuote.routeLabels.join(" -> ")}`
    : `AMM Est. Slippage: ~${calc.expectedSlippagePct.toFixed(2)}%`;

  return [
    `=== SOLGUARD PRE-TRADE EXECUTION BRIEF ===`,
    `Pair: ${pool.name} (${pool.dexName})`,
    `Mint: ${pool.baseAddress || pool.address}`,
    `Risk Grade: ${risk.score}/100 (${risk.tier.label})`,
    `Liquidity TVL: ${formatCompactUsd(pool.reserveUsd)} | 24h Vol: ${formatCompactUsd(pool.volume24h)}`,
    authLine,
    `Entry Price: ${formatCompactUsd(pool.priceUsd)} | Stop-Loss (-${stopLossPct}%): ${formatCompactUsd(stopPrice)}`,
    `Recommended Position Size: $${calc.recommendedUsd.toFixed(2)} (Max Risk: $${calc.dollarAtRisk.toFixed(2)})`,
    jupLine,
    `Jupiter Swap: https://jup.ag/swap/SOL-${pool.baseAddress || ""}`,
  ].join("\n");
}

export function formatCompactUsd(num) {
  if (!Number.isFinite(num) || num === 0) return "$0";
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  if (num >= 1) return `$${num.toFixed(2)}`;
  return `$${num.toPrecision(4)}`;
}