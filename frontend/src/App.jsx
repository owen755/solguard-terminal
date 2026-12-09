import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart2,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Filter,
  Lock,
  Moon,
  RefreshCw,
  Route,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Sun,
  Terminal,
  Unlock,
  Wallet,
} from "lucide-react";
import {
  analyzeMintSecurity,
  analyzePoolRisk,
  buildTradeBrief,
  calculatePositionSize,
  formatCompactUsd,
  normalizePool,
} from "./utils/riskEngine";

const API_BASE = import.meta.env.VITE_API_BASE || "/api";
const DEMO_WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const SOL_MINT = "So11111111111111111111111111111111111111112";

function LivePoolChart({ pool, theme }) {
  const [timeframe, setTimeframe] = useState("1h");
  const [candles, setCandles] = useState([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [hoverIdx, setHoverIdx] = useState(null);

  useEffect(() => {
    if (!pool?.address) return;
    let cancelled = false;

    async function loadOhlcv() {
      setChartLoading(true);
      setHoverIdx(null);
      try {
        const queryMap = {
          "15m": "minute?aggregate=15&limit=48¤cy=usd",
          "1h": "hour?aggregate=1&limit=48¤cy=usd",
          "1d": "day?aggregate=1&limit=30¤cy=usd",
        };
        const res = await fetch(
          `${API_BASE}/cg/onchain/networks/solana/pools/${encodeURIComponent(pool.address)}/ohlcv/${queryMap[timeframe]}`
        );
        if (!res.ok) throw new Error("OHLCV unavailable");
        const json = await res.json();
        const rawList = json?.data?.attributes?.ohlcv_list || [];
        const parsed = rawList
          .slice()
          .reverse()
          .map((row) => ({
            ts: Number(row[0]) * 1000,
            open: Number(row[1]),
            high: Number(row[2]),
            low: Number(row[3]),
            close: Number(row[4]),
            vol: Number(row[5]),
          }));
        if (!cancelled) setCandles(parsed);
      } catch {
        if (!cancelled) setCandles([]);
      } finally {
        if (!cancelled) setChartLoading(false);
      }
    }

    loadOhlcv();
    return () => {
      cancelled = true;
    };
  }, [pool?.address, timeframe]);

  const isLight = theme === "light";
  const greenColor = isLight ? "#00875A" : "#00E599";
  const redColor = isLight ? "#CF223E" : "#FF3B5C";
  const gridStroke = isLight ? "#E2E8F0" : "#141820";
  const axisFill = isLight ? "#64748B" : "#5B6475";

  const width = 420;
  const height = 136;
  const padL = 8;
  const padR = 54;
  const padT = 10;
  const volH = 24;
  const priceH = height - padT - volH - 16;
  const plotW = width - padL - padR;

  const stats = useMemo(() => {
    if (candles.length === 0) return null;
    const closes = candles.map((c) => c.close);
    const highs = candles.map((c) => c.high);
    const lows = candles.map((c) => c.low);
    const vols = candles.map((c) => c.vol);
    const minP = Math.min(...lows);
    const maxP = Math.max(...highs);
    const maxV = Math.max(...vols, 1);
    const firstOpen = candles[0].open || closes[0];
    const lastClose = closes[closes.length - 1];
    const pctChange = firstOpen > 0 ? ((lastClose - firstOpen) / firstOpen) * 100 : 0;
    return { minP, maxP, maxV, pctChange, isUp: pctChange >= 0 };
  }, [candles]);

  const activeCandle =
    hoverIdx !== null && candles[hoverIdx]
      ? candles[hoverIdx]
      : candles.length > 0
      ? candles[candles.length - 1]
      : null;

  const lineColor = stats?.isUp ? greenColor : redColor;

  function handlePointerMove(e) {
    if (candles.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const relX = ((clientX - rect.left) / rect.width) * width;
    const clamped = Math.max(padL, Math.min(padL + plotW, relX));
    const ratio = (clamped - padL) / plotW;
    const idx = Math.min(candles.length - 1, Math.max(0, Math.round(ratio * (candles.length - 1))));
    setHoverIdx(idx);
  }

  return (
    <div className="bg-[var(--bg-well)] border border-[var(--border-main)] rounded p-2.5 mb-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-[var(--text-muted)]">
            <BarChart2 className="w-3 h-3 text-[var(--accent-green)]" />
            LIVE OHLCV & VOLUME
          </span>
          {stats && (
            <span
              className={`text-[10px] font-mono font-bold px-1.5 rounded ${
                stats.isUp ? "text-[var(--accent-green)]" : "text-[var(--accent-red)]"
              }`}
            >
              {stats.pctChange >= 0 ? "+" : ""}
              {stats.pctChange.toFixed(2)}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {["15m", "1h", "1d"].map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer uppercase ${
                timeframe === tf
                  ? "bg-[var(--accent-green)] text-[var(--accent-green-fg)] border-[var(--accent-green)] font-bold"
                  : "bg-[var(--bg-panel)] border-[var(--border-main)] text-[var(--text-dim)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {activeCandle && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-[var(--text-muted)] mb-1">
          <span>
            PRICE: <strong className="text-[var(--text-primary)]">{formatCompactUsd(activeCandle.close)}</strong>
          </span>
          <span>
            VOL: <strong className="text-[var(--text-primary)]">{formatCompactUsd(activeCandle.vol)}</strong>
          </span>
          <span>
            {new Date(activeCandle.ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>
      )}

      {chartLoading ? (
        <div className="h-28 flex items-center justify-center text-[11px] font-mono text-[var(--text-dim)]">
          LOADING COINGECKO OHLCV CANDLES...
        </div>
      ) : candles.length < 2 || !stats ? (
        <div className="h-28 flex items-center justify-center text-[11px] font-mono text-[var(--text-dim)]">
          NO RECENT OHLCV CANDLES FOR THIS POOL.
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-32 select-none touch-none cursor-crosshair"
          onMouseMove={handlePointerMove}
          onTouchMove={handlePointerMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="solguardPriceGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={lineColor} stopOpacity="0.25" />
              <stop offset="100%" stopColor={lineColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((frac, i) => {
            const y = padT + priceH * frac;
            const range = Math.max(stats.maxP - stats.minP, stats.minP * 0.01 || 1e-9);
            const labelVal = stats.maxP - range * frac;
            return (
              <g key={i}>
                <line x1={padL} y1={y} x2={padL + plotW} y2={y} stroke={gridStroke} strokeWidth="1" />
                <text x={padL + plotW + 5} y={y + 3} fill={axisFill} className="text-[8.5px] font-mono">
                  {formatCompactUsd(labelVal)}
                </text>
              </g>
            );
          })}

          {(() => {
            const range = Math.max(stats.maxP - stats.minP, stats.minP * 0.01 || 1e-9);
            const toX = (i) => padL + (i / (candles.length - 1)) * plotW;
            const toY = (p) => padT + priceH - ((p - stats.minP) / range) * priceH;

            const pathPoints = candles.map((c, i) => `${i === 0 ? "M" : "L"} ${toX(i).toFixed(1)} ${toY(c.close).toFixed(1)}`);
            const areaPath = `${pathPoints.join(" ")} L ${toX(candles.length - 1).toFixed(1)} ${(padT + priceH).toFixed(1)} L ${padL} ${(padT + priceH).toFixed(1)} Z`;

            const barBaseY = height - 10;
            const barW = Math.max(2, (plotW / candles.length) * 0.65);

            return (
              <>
                <path d={areaPath} fill="url(#solguardPriceGrad)" />
                <path d={pathPoints.join(" ")} fill="none" stroke={lineColor} strokeWidth="1.8" />

                {candles.map((c, i) => {
                  const h = Math.max(1.5, (c.vol / stats.maxV) * volH);
                  const x = toX(i) - barW / 2;
                  const y = barBaseY - h;
                  const barColor = c.close >= c.open ? greenColor : redColor;
                  return (
                    <rect
                      key={i}
                      x={x}
                      y={y}
                      width={barW}
                      height={h}
                      fill={barColor}
                      opacity={hoverIdx === i ? 0.95 : 0.45}
                    />
                  );
                })}

                {hoverIdx !== null && candles[hoverIdx] && (
                  <g>
                    <line
                      x1={toX(hoverIdx)}
                      y1={padT}
                      x2={toX(hoverIdx)}
                      y2={barBaseY}
                      stroke={axisFill}
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <circle
                      cx={toX(hoverIdx)}
                      cy={toY(candles[hoverIdx].close)}
                      r="3.5"
                      fill={lineColor}
                    />
                  </g>
                )}
              </>
            );
          })()}
        </svg>
      )}
    </div>
  );
}

function SlippageCurve({ poolReserveUsd, riskBasedUsd, recommendedUsd, maxImpactPct, theme }) {
  const width = 380;
  const height = 98;
  const padL = 34;
  const padR = 12;
  const padT = 10;
  const padB = 18;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const isLight = theme === "light";
  const gridStroke = isLight ? "#E2E8F0" : "#141820";
  const axisFill = isLight ? "#64748B" : "#5B6475";
  const curveStroke = isLight ? "#2563EB" : "#4F8BFF";
  const amberStroke = isLight ? "#B86B08" : "#F5A623";
  const redColor = isLight ? "#CF223E" : "#FF3B5C";
  const greenColor = isLight ? "#00875A" : "#00E599";
  const dotOutline = isLight ? "#FFFFFF" : "#060709";

  const oneSidedLiq = Math.max((Number(poolReserveUsd) || 0) * 0.5, 1);
  const maxTradeX = Math.max(riskBasedUsd * 1.35, recommendedUsd * 1.6, 500);
  const safeMaxSlip = Math.max(Number(maxImpactPct) || 1, 0.5);

  const calcSlip = (usd) => (usd / (oneSidedLiq + usd)) * 100;
  const maxSlipAtEdge = calcSlip(maxTradeX);
  const maxY = Math.max(safeMaxSlip * 2.2, maxSlipAtEdge * 1.15, 2.5);

  const toX = (usd) => padL + Math.min(1, Math.max(0, usd / maxTradeX)) * plotW;
  const toY = (slip) => padT + plotH - Math.min(1, Math.max(0, slip / maxY)) * plotH;

  const points = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const u = (maxTradeX * i) / steps;
    points.push(`${i === 0 ? "M" : "L"} ${toX(u).toFixed(1)} ${toY(calcSlip(u)).toFixed(1)}`);
  }

  const thresholdY = toY(safeMaxSlip);
  const recX = toX(recommendedUsd);
  const recY = toY(calcSlip(recommendedUsd));
  const uncappedX = toX(riskBasedUsd);
  const uncappedY = toY(calcSlip(riskBasedUsd));
  const isCapped = riskBasedUsd > recommendedUsd + 0.5;

  return (
    <div className="bg-[var(--bg-well)] border border-[var(--border-main)] rounded p-2.5">
      <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] mb-1">
        <span>AMM SLIPPAGE CURVE (IMPACT % VS SIZE)</span>
        <span className="text-[var(--accent-green)] font-semibold">MAX CAP: {safeMaxSlip}%</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24 overflow-visible">
        {[0, 0.5, 1].map((frac, idx) => {
          const y = padT + plotH * frac;
          const val = maxY * (1 - frac);
          return (
            <g key={idx}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} stroke={gridStroke} strokeWidth="1" />
              <text x={padL - 5} y={y + 3} textAnchor="end" fill={axisFill} className="text-[9px] font-mono">
                {val.toFixed(1)}%
              </text>
            </g>
          );
        })}

        <line
          x1={padL}
          y1={thresholdY}
          x2={width - padR}
          y2={thresholdY}
          stroke={amberStroke}
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        <path d={points.join(" ")} fill="none" stroke={curveStroke} strokeWidth="2" />

        {isCapped && (
          <g>
            <line
              x1={uncappedX}
              y1={padT}
              x2={uncappedX}
              y2={padT + plotH}
              stroke={redColor}
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={uncappedX} cy={uncappedY} r="3.5" fill={redColor} />
            <text
              x={Math.min(uncappedX, width - 58)}
              y={Math.max(uncappedY - 6, 10)}
              fill={redColor}
              className="text-[9px] font-mono font-semibold"
            >
              RAW ${Math.round(riskBasedUsd)}
            </text>
          </g>
        )}

        <circle cx={recX} cy={recY} r="4" fill={greenColor} stroke={dotOutline} strokeWidth="1.5" />
        <text
          x={Math.max(recX + 6, padL + 4)}
          y={Math.min(recY + 11, padT + plotH - 3)}
          fill={greenColor}
          className="text-[9px] font-mono font-bold"
        >
          SAFE ${Math.round(recommendedUsd)}
        </text>

        <text x={padL} y={height - 3} fill={axisFill} className="text-[9px] font-mono">
          $0
        </text>
        <text x={width - padR} y={height - 3} textAnchor="end" fill={axisFill} className="text-[9px] font-mono">
          {formatCompactUsd(maxTradeX)}
        </text>
      </svg>
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("solguard_theme") || "dark");
  const [feedType, setFeedType] = useState("trending_pools");
  const [searchQuery, setSearchQuery] = useState("");
  const [hideThinPools, setHideThinPools] = useState(false);
  const [pools, setPools] = useState([]);
  const [pinnedPools, setPinnedPools] = useState([]);
  const [selectedPool, setSelectedPool] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [solTicker, setSolTicker] = useState({ price: null, change24h: null });
  const [copiedMint, setCopiedMint] = useState("");
  const [copiedBrief, setCopiedBrief] = useState(false);

  // On-Chain SPL Mint & Freeze Authority State
  const [mintSecurity, setMintSecurity] = useState(null);
  const [mintLoading, setMintLoading] = useState(false);

  // Live Jupiter Quote State
  const [jupQuote, setJupQuote] = useState(null);
  const [jupLoading, setJupLoading] = useState(false);

  // Position Size Calculator State
  const [accountUsd, setAccountUsd] = useState(1000);
  const [riskPct, setRiskPct] = useState(2);
  const [stopLossPct, setStopLossPct] = useState(12);
  const [maxPoolImpactPct, setMaxPoolImpactPct] = useState(1);

  // Grounded AI Risk Copilot State
  const [aiQuery, setAiQuery] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [aiEngine, setAiEngine] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  // Solana Wallet Inspector State
  const [walletAddress, setWalletAddress] = useState("");
  const [walletLoading, setWalletLoading] = useState(false);
  const [walletError, setWalletError] = useState("");
  const [walletReport, setWalletReport] = useState(null);

  const searchInputRef = useRef(null);
  const walletSectionRef = useRef(null);
  const walletInputRef = useRef(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("solguard_theme", theme);
  }, [theme]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function fetchSolReference() {
    try {
      const res = await fetch(
        `${API_BASE}/cg/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data?.solana) {
        setSolTicker({
          price: data.solana.usd,
          change24h: data.solana.usd_24h_change,
        });
      }
    } catch {
      // Non-blocking
    }
  }

  async function fetchPools(mode = feedType, query = "") {
    setLoading(true);
    setError("");
    try {
      const endpoint = query.trim()
        ? `${API_BASE}/cg/onchain/search/pools?query=${encodeURIComponent(query.trim())}&network=solana&include=base_token,quote_token,dex`
        : `${API_BASE}/cg/onchain/networks/solana/${mode}?include=base_token,quote_token,dex`;

      const res = await fetch(endpoint);
      if (!res.ok) throw new Error(`Proxy HTTP ${res.status}`);
      const json = await res.json();
      const normalized = (json.data || []).map((p) => normalizePool(p, json.included || []));
      setPools(normalized);
      if (normalized.length > 0) {
        setSelectedPool((prev) => normalized.find((x) => x.id === prev?.id) || normalized[0]);
      }
    } catch (err) {
      setError(err.message || "Failed to load Solana pools");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSolReference();
    fetchPools(feedType, "");
  }, [feedType]);

  // Fetch On-Chain Mint & Freeze Authority whenever selectedPool changes
  useEffect(() => {
    const mintAddr = selectedPool?.baseAddress;
    if (!mintAddr || mintAddr === SOL_MINT) {
      setMintSecurity(null);
      return;
    }
    let cancelled = false;

    async function checkMintAuthorities() {
      setMintLoading(true);
      setMintSecurity(null);
      try {
        const res = await fetch(`${API_BASE}/solana-rpc`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 10,
            method: "getAccountInfo",
            params: [mintAddr, { encoding: "jsonParsed" }],
          }),
        });
        const json = await res.json();
        if (!cancelled) {
          setMintSecurity(analyzeMintSecurity(json?.result));
        }
      } catch {
        if (!cancelled) setMintSecurity(null);
      } finally {
        if (!cancelled) setMintLoading(false);
      }
    }

    checkMintAuthorities();
    return () => {
      cancelled = true;
    };
  }, [selectedPool?.baseAddress]);

  const positionCalc = useMemo(
    () =>
      calculatePositionSize({
        accountUsd,
        riskPct,
        stopLossPct,
        maxPoolImpactPct,
        poolReserveUsd: selectedPool?.reserveUsd || 0,
      }),
    [accountUsd, riskPct, stopLossPct, maxPoolImpactPct, selectedPool]
  );

  // Fetch Live Jupiter Aggregated Quote for the Recommended Entry Size
  useEffect(() => {
    const outputMint = selectedPool?.baseAddress;
    const solUsd = Number(solTicker.price || 150);
    const entryUsd = Number(positionCalc.recommendedUsd || 0);

    if (!outputMint || outputMint === SOL_MINT || entryUsd < 1) {
      setJupQuote(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setJupLoading(true);
      try {
        const lamports = Math.max(100000, Math.round((entryUsd / solUsd) * 1e9));
        const res = await fetch(
          `${API_BASE}/jup/quote?inputMint=${SOL_MINT}&outputMint=${encodeURIComponent(outputMint)}&amount=${lamports}&slippageBps=100`
        );
        if (!res.ok) throw new Error("No Jupiter route");
        const data = await res.json();
        if (!cancelled && data?.outAmount) {
          const routeLabels = Array.from(
            new Set(
              (data.routePlan || [])
                .map((step) => step?.swapInfo?.label)
                .filter(Boolean)
            )
          );
          setJupQuote({
            priceImpactPct: Math.abs(parseFloat(data.priceImpactPct || "0")),
            routeLabels: routeLabels.length ? routeLabels : ["Jupiter Direct"],
            hops: (data.routePlan || []).length || 1,
          });
        } else if (!cancelled) {
          setJupQuote(null);
        }
      } catch {
        if (!cancelled) setJupQuote(null);
      } finally {
        if (!cancelled) setJupLoading(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedPool?.baseAddress, positionCalc.recommendedUsd, solTicker.price]);

  const selectedRisk = useMemo(() => {
    if (!selectedPool) return null;
    return analyzePoolRisk(
      selectedPool,
      Math.max(50, Math.round(positionCalc.riskBasedPositionUsd)),
      mintSecurity
    );
  }, [selectedPool, positionCalc.riskBasedPositionUsd, mintSecurity]);

  const visiblePools = useMemo(() => {
    if (!hideThinPools) return pools;
    return pools.filter((p) => p.reserveUsd >= 15000);
  }, [pools, hideThinPools]);

  function togglePinPool(e, pool) {
    e.stopPropagation();
    setPinnedPools((prev) => {
      const exists = prev.some((p) => p.id === pool.id);
      if (exists) return prev.filter((p) => p.id !== pool.id);
      return [pool, ...prev].slice(0, 3);
    });
  }

  function copyAddress(addr) {
    if (!addr) return;
    navigator.clipboard.writeText(addr);
    setCopiedMint(addr);
    setTimeout(() => setCopiedMint(""), 1500);
  }

  function copyPreTradeBrief() {
    const brief = buildTradeBrief({
      pool: selectedPool,
      risk: selectedRisk,
      calc: positionCalc,
      mintSecurity,
      jupQuote,
      stopLossPct,
    });
    if (!brief) return;
    navigator.clipboard.writeText(brief);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 1800);
  }

  async function askAiCopilot(customPrompt = aiQuery) {
    const promptText = customPrompt.trim() || "Audit the selected pool and advise on entry size.";
    setAiQuery(promptText);
    setAiLoading(true);

    try {
      const payload = {
        question: promptText,
        context: {
          selectedPool: selectedPool
            ? {
                name: selectedPool.name,
                dex: selectedPool.dexName,
                mint: selectedPool.baseAddress,
                priceUsd: selectedPool.priceUsd,
                reserveUsd: selectedPool.reserveUsd,
                volume24h: selectedPool.volume24h,
                buyRatio1h: selectedRisk ? Math.round(selectedRisk.buyRatio1h) : 50,
                riskScore: selectedRisk?.score,
                riskTier: selectedRisk?.tier?.label,
                recommendedEntryUsd: positionCalc.recommendedUsd,
                estSlippagePct: positionCalc.expectedSlippagePct,
                jupiterImpactPct: jupQuote ? jupQuote.priceImpactPct : null,
                mintSecurity,
              }
            : null,
          topCandidates: visiblePools.slice(0, 6).map((p) => ({
            name: p.name,
            dex: p.dexName,
            reserveUsd: p.reserveUsd,
            volume24h: p.volume24h,
            riskScore: analyzePoolRisk(p, 250).score,
          })),
        },
      };

      const res = await fetch(`${API_BASE}/ai-copilot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      setAiResponse(json.answer || json.error || "No response from AI Copilot.");
      setAiEngine(json.engine || "SolGuard AI");
    } catch (err) {
      setAiResponse(`Copilot unavailable: ${err.message}`);
    } finally {
      setAiLoading(false);
    }
  }

  async function connectBrowserWallet() {
    walletSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    const provider =
      window?.phantom?.solana ||
      window?.solflare ||
      window?.braveSolana ||
      window?.solana;
    if (!provider) {
      setWalletError(
        "No Solana extension detected in Brave — paste any public Solana address below or click [LOAD SAMPLE WALLET]."
      );
      setTimeout(() => walletInputRef.current?.focus(), 350);
      return;
    }
    try {
      setWalletError("");
      const resp = await provider.connect();
      const pubkey = (resp?.publicKey || provider.publicKey)?.toString();
      if (!pubkey) throw new Error("No public key returned");
      setWalletAddress(pubkey);
      inspectWallet(pubkey);
    } catch (err) {
      setWalletError(err?.message || "Wallet connection cancelled or locked.");
    }
  }

  async function inspectWallet(addressToScan = walletAddress) {
    const cleanAddr = addressToScan.trim();
    if (!cleanAddr) return;
    setWalletLoading(true);
    setWalletError("");
    setWalletReport(null);

    try {
      const [balRes, tokRes] = await Promise.all([
        fetch(`${API_BASE}/solana-rpc`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getBalance", params: [cleanAddr] }),
        }).then((r) => r.json()),
        fetch(`${API_BASE}/solana-rpc`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            method: "getParsedTokenAccountsByOwner",
            params: [
              cleanAddr,
              { programId: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" },
              { encoding: "jsonParsed" },
            ],
          }),
        }).then((r) => r.json()),
      ]);

      if (balRes.error) throw new Error("Invalid Solana wallet address");

      const solBalance = (balRes.result?.value || 0) / 1e9;
      const rawAccounts = tokRes.result?.value || [];

      const nonZeroTokens = rawAccounts
        .map((acc) => {
          const info = acc.account?.data?.parsed?.info;
          return {
            mint: info?.mint,
            amount: Number(info?.tokenAmount?.uiAmount || 0),
          };
        })
        .filter((t) => t.mint && t.amount > 0)
        .slice(0, 20);

      const allMints = Array.from(new Set([SOL_MINT, ...nonZeroTokens.map((t) => t.mint)]));

      const cgRes = await fetch(
        `${API_BASE}/cg/onchain/networks/solana/tokens/multi/${encodeURIComponent(allMints.join(","))}`
      );
      const cgJson = cgRes.ok ? await cgRes.json() : { data: [] };
      const tokenMap = {};
      (cgJson.data || []).forEach((item) => {
        const a = item.attributes || {};
        if (a.address) tokenMap[a.address] = a;
      });

      const solPrice = parseFloat(tokenMap[SOL_MINT]?.price_usd || solTicker.price || "0");
      const solUsd = solBalance * solPrice;

      const holdings = nonZeroTokens
        .map((t) => {
          const meta = tokenMap[t.mint];
          const price = parseFloat(meta?.price_usd || "0");
          const reserve = parseFloat(meta?.total_reserve_in_usd || "0");
          const usdVal = t.amount * price;
          return {
            mint: t.mint,
            symbol: meta?.symbol || `${t.mint.slice(0, 4)}...${t.mint.slice(-4)}`,
            name: meta?.name || "Unlisted SPL Token",
            amount: t.amount,
            priceUsd: price,
            usdVal,
            reserveUsd: reserve,
            illiquid: reserve > 0 && reserve < 25000,
          };
        })
        .sort((a, b) => b.usdVal - a.usdVal);

      const totalSplUsd = holdings.reduce((sum, h) => sum + h.usdVal, 0);
      const illiquidCount = holdings.filter((h) => h.illiquid || h.priceUsd === 0).length;

      setWalletReport({
        address: cleanAddr,
        solBalance,
        solUsd,
        totalUsd: solUsd + totalSplUsd,
        holdings,
        illiquidCount,
      });
    } catch (err) {
      setWalletError(err.message || "Could not audit Solana wallet");
    } finally {
      setWalletLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-body)] flex flex-col">
      {/* Top Telemetry Bar */}
      <header className="border-b border-[var(--border-main)] bg-[var(--bg-header)] sticky top-0 z-20">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-12 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded bg-[var(--tint-green)] border border-[var(--accent-green)]/40 flex items-center justify-center text-[var(--accent-green)]">
                <Terminal className="w-3.5 h-3.5" />
              </div>
              <span className="font-mono font-bold text-sm tracking-wider text-[var(--text-primary)]">
                SOLGUARD<span className="text-[var(--accent-green)]">.PRO</span>
              </span>
            </div>

            <span className="hidden md:inline-block h-4 w-[1px] bg-[var(--border-main)]" />

            <div className="hidden md:flex items-center gap-2 text-[11px] font-mono">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-green)] animate-pulse" />
                MAINNET-BETA
              </span>
              {solTicker.price && (
                <span className="px-2 py-0.5 bg-[var(--bg-chip)] border border-[var(--border-main)] rounded text-[var(--text-body)]">
                  SOL <span className="text-[var(--text-primary)] font-semibold">${solTicker.price.toFixed(2)}</span>
                  {typeof solTicker.change24h === "number" && (
                    <span
                      className={`ml-1.5 font-semibold ${
                        solTicker.change24h >= 0
                          ? "text-[var(--accent-green)]"
                          : "text-[var(--accent-red)]"
                      }`}
                    >
                      {solTicker.change24h >= 0 ? "+" : ""}
                      {solTicker.change24h.toFixed(2)}%
                    </span>
                  )}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
              className="flex items-center gap-1.5 text-xs font-mono font-medium px-2.5 py-1.5 rounded bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] text-[var(--text-primary)] border border-[var(--border-strong)] transition cursor-pointer"
              title={theme === "dark" ? "Switch to Daylight Theme" : "Switch to Obsidian Dark Theme"}
            >
              {theme === "dark" ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-[var(--accent-amber)]" />
                  <span className="hidden sm:inline">DAYLIGHT</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-[var(--accent-purple)]" />
                  <span className="hidden sm:inline">OBSIDIAN</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={connectBrowserWallet}
              className="flex items-center gap-1.5 text-xs font-mono font-medium px-3 py-1.5 rounded bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] text-[var(--text-primary)] border border-[var(--border-strong)] transition cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[var(--accent-purple)]" />
              {walletAddress ? `${walletAddress.slice(0, 4)}..${walletAddress.slice(-4)}` : "CONNECT WALLET"}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workstation Grid */}
      <main className="max-w-[1440px] w-full mx-auto px-3 sm:px-5 py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 flex-1">
        {/* Left 7 Columns: Pinned Watchlist + Solana DEX Scanner */}
        <section className="lg:col-span-7 bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-md flex flex-col overflow-hidden">
          {/* Pinned Watchlist Comparison Strip (up to 3 pools) */}
          {pinnedPools.length > 0 && (
            <div className="px-3 py-2 bg-[var(--bg-well)] border-b border-[var(--border-main)]">
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-dim)] mb-1.5 flex items-center justify-between">
                <span>PINNED WATCHLIST ({pinnedPools.length}/3)</span>
                <button
                  type="button"
                  onClick={() => setPinnedPools([])}
                  className="text-[10px] font-mono text-[var(--text-dim)] hover:text-[var(--accent-red)] cursor-pointer"
                >
                  CLEAR
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {pinnedPools.map((p) => {
                  const r = analyzePoolRisk(p, 250);
                  const sz = calculatePositionSize({
                    accountUsd,
                    riskPct,
                    stopLossPct,
                    maxPoolImpactPct,
                    poolReserveUsd: p.reserveUsd,
                  });
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPool(p)}
                      className={`p-2 rounded border text-xs font-mono cursor-pointer transition ${
                        selectedPool?.id === p.id
                          ? "bg-[var(--bg-panel)] border-[var(--accent-green)]"
                          : "bg-[var(--bg-panel)] border-[var(--border-main)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[var(--text-primary)] truncate">{p.name}</span>
                        <span className="text-[10px] font-semibold text-[var(--accent-green)]">
                          {r.score}/100
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] mt-1">
                        <span>TVL {formatCompactUsd(p.reserveUsd)}</span>
                        <span>SAFE ${Math.round(sz.recommendedUsd)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Scanner Toolbar */}
          <div className="px-3 py-2.5 border-b border-[var(--border-main)] bg-[var(--bg-toolbar)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[var(--bg-well)] p-0.5 rounded border border-[var(--border-main)]">
              {[
                { id: "trending_pools", label: "TRENDING" },
                { id: "new_pools", label: "NEW PAIRS" },
                { id: "pools", label: "TOP VOLUME" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setSearchQuery("");
                    setFeedType(tab.id);
                  }}
                  className={`text-[11px] font-mono font-semibold px-2.5 py-1 rounded-sm transition cursor-pointer ${
                    feedType === tab.id && !searchQuery
                      ? "bg-[var(--accent-green)] text-[var(--accent-green-fg)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHideThinPools((v) => !v)}
                style={hideThinPools ? { backgroundColor: "var(--tint-green)" } : undefined}
                className={`flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded border transition cursor-pointer ${
                  hideThinPools
                    ? "border-[var(--accent-green)]/40 text-[var(--accent-green)] font-semibold"
                    : "bg-[var(--bg-well)] border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
                title="Filter out pools with less than $15,000 liquidity"
              >
                <Filter className="w-3 h-3" />
                {"TVL > $15K"}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchPools(feedType, searchQuery);
                }}
                className="flex items-center gap-1"
              >
                <div className="relative">
                  <Search className="w-3 h-3 text-[var(--text-dim)] absolute left-2.5 top-2" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter symbol / mint (/)"
                    className="bg-[var(--bg-well)] border border-[var(--border-main)] rounded pl-7 pr-2.5 py-1 text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-dim)] focus:outline-none focus:border-[var(--accent-green)] w-44 sm:w-48"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    fetchSolReference();
                    fetchPools(feedType, searchQuery);
                  }}
                  className="p-1.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  title="Refresh live CoinGecko feed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[var(--accent-green)]" : ""}`} />
                </button>
              </form>
            </div>
          </div>

          {error && (
            <div
              style={{ backgroundColor: "var(--tint-red)" }}
              className="m-3 p-2.5 rounded border border-[var(--accent-red)]/30 text-xs font-mono text-[var(--accent-red)]"
            >
              [FEED ERROR] {error} — Ensure wrangler dev is active on :8787.
            </div>
          )}

          {/* High-Density Pool Table */}
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-dim)] bg-[var(--bg-toolbar)] border-b border-[var(--border-main)]">
                  <th className="py-2 pl-3 pr-1 w-7">PIN</th>
                  <th className="py-2 px-2">PAIR / VENUE</th>
                  <th className="py-2 px-2 text-right">PRICE</th>
                  <th className="py-2 px-2 text-right">24H</th>
                  <th className="py-2 px-2 text-right">LIQUIDITY</th>
                  <th className="py-2 px-2 text-right">24H VOL</th>
                  <th className="py-2 pl-2 pr-3 text-right">RISK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center font-mono text-xs text-[var(--text-dim)]">
                      STREAMING SOLANA ON-CHAIN POOLS VIA COINGECKO...
                    </td>
                  </tr>
                ) : visiblePools.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center font-mono text-xs text-[var(--text-dim)]">
                      NO MATCHING POOLS IN CURRENT FILTER.
                    </td>
                  </tr>
                ) : (
                  visiblePools.map((pool) => {
                    const risk = analyzePoolRisk(pool, 250);
                    const isSelected = selectedPool?.id === pool.id;
                    const isPinned = pinnedPools.some((p) => p.id === pool.id);
                    const hasValidImg = pool.baseImage && !pool.baseImage.includes("missing.png");

                    const badgeBg =
                      risk.tier.color === "emerald"
                        ? "var(--tint-green)"
                        : risk.tier.color === "amber"
                        ? "var(--tint-amber)"
                        : "var(--tint-red)";

                    const badgeText =
                      risk.tier.color === "emerald"
                        ? "text-[var(--accent-green)] border-[var(--accent-green)]/35"
                        : risk.tier.color === "amber"
                        ? "text-[var(--accent-amber)] border-[var(--accent-amber)]/35"
                        : "text-[var(--accent-red)] border-[var(--accent-red)]/35";

                    return (
                      <tr
                        key={pool.id}
                        onClick={() => setSelectedPool(pool)}
                        style={isSelected ? { backgroundColor: "var(--row-selected)" } : undefined}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? "border-l-2 border-l-[var(--accent-green)]"
                            : "hover:bg-[var(--bg-hover)]"
                        }`}
                      >
                        <td className="py-2 pl-3 pr-1">
                          <button
                            type="button"
                            onClick={(e) => togglePinPool(e, pool)}
                            className={`p-1 rounded hover:bg-[var(--bg-chip)] cursor-pointer ${
                              isPinned ? "text-[var(--accent-amber)]" : "text-[var(--text-dim)]"
                            }`}
                            title={isPinned ? "Unpin from watchlist" : "Pin to watchlist"}
                          >
                            <Star className={`w-3.5 h-3.5 ${isPinned ? "fill-current" : ""}`} />
                          </button>
                        </td>
                        <td className="py-2 px-2">
                          <div className="flex items-center gap-2">
                            {hasValidImg ? (
                              <img
                                src={pool.baseImage}
                                alt={pool.baseSymbol}
                                className="w-6 h-6 rounded bg-[var(--bg-chip)] border border-[var(--border-main)] object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-6 h-6 rounded bg-[var(--bg-chip)] border border-[var(--border-main)] flex items-center justify-center font-mono text-[10px] font-bold text-[var(--text-muted)] shrink-0">
                                {pool.baseSymbol.slice(0, 2)}
                              </div>
                            )}
                            <div>
                              <div className="font-mono font-semibold text-[var(--text-primary)] leading-tight">
                                {pool.name}
                              </div>
                              <div className="text-[10px] font-mono text-[var(--text-dim)] uppercase">
                                {pool.dexName}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[var(--text-body)]">
                          {formatCompactUsd(pool.priceUsd)}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-mono font-semibold ${
                            pool.priceChange24h >= 0
                              ? "text-[var(--accent-green)]"
                              : "text-[var(--accent-red)]"
                          }`}
                        >
                          {pool.priceChange24h >= 0 ? "+" : ""}
                          {pool.priceChange24h.toFixed(1)}%
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[var(--text-primary)] font-semibold">
                          {formatCompactUsd(pool.reserveUsd)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-[var(--text-muted)]">
                          {formatCompactUsd(pool.volume24h)}
                        </td>
                        <td className="py-2 pl-2 pr-3 text-right">
                          <span
                            style={{ backgroundColor: badgeBg }}
                            className={`inline-block font-mono text-[11px] font-semibold px-2 py-0.5 rounded-sm border ${badgeText}`}
                          >
                            {risk.score}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right 5 Columns: Diagnostics + AI Copilot + Position Sizer + Wallet Auditor */}
        <div className="lg:col-span-5 flex flex-col gap-3.5">
          {/* Module 1: Pool Diagnostics + On-Chain Authorities + Live Chart + Execution Links */}
          <section className="bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-md p-3.5">
            {selectedPool && selectedRisk ? (
              <>
                <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--border-main)]">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-dim)]">
                      POOL DIAGNOSTICS // {selectedPool.dexName}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <h2 className="text-base font-mono font-bold text-[var(--text-primary)]">
                        {selectedPool.name}
                      </h2>
                      {(selectedPool.baseAddress || selectedPool.address) && (
                        <button
                          type="button"
                          onClick={() => copyAddress(selectedPool.baseAddress || selectedPool.address)}
                          className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                          title="Copy token mint address"
                        >
                          {(selectedPool.baseAddress || selectedPool.address).slice(0, 4)}..
                          {(selectedPool.baseAddress || selectedPool.address).slice(-4)}
                          {copiedMint === (selectedPool.baseAddress || selectedPool.address) ? (
                            <Check className="w-2.5 h-2.5 text-[var(--accent-green)]" />
                          ) : (
                            <Copy className="w-2.5 h-2.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <span
                    style={{
                      backgroundColor:
                        selectedRisk.tier.color === "emerald"
                          ? "var(--tint-green)"
                          : selectedRisk.tier.color === "amber"
                          ? "var(--tint-amber)"
                          : "var(--tint-red)",
                    }}
                    className={`text-[11px] font-mono font-bold px-2 py-1 rounded-sm border ${
                      selectedRisk.tier.color === "emerald"
                        ? "text-[var(--accent-green)] border-[var(--accent-green)]/40"
                        : selectedRisk.tier.color === "amber"
                        ? "text-[var(--accent-amber)] border-[var(--accent-amber)]/40"
                        : "text-[var(--accent-red)] border-[var(--accent-red)]/40"
                    }`}
                  >
                    {selectedRisk.tier.label} [{selectedRisk.score}]
                  </span>
                </div>

                {/* Live On-Chain Solana RPC Mint & Freeze Authority Strip */}
                <div className="flex flex-wrap items-center gap-1.5 my-2 text-[10px] font-mono">
                  {mintLoading ? (
                    <span className="text-[var(--text-dim)]">AUDITING ON-CHAIN MINT & FREEZE AUTHORITIES...</span>
                  ) : mintSecurity ? (
                    <>
                      <span
                        style={{
                          backgroundColor: mintSecurity.mintRevoked ? "var(--tint-green)" : "var(--tint-red)",
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-semibold ${
                          mintSecurity.mintRevoked
                            ? "border-[var(--accent-green)]/35 text-[var(--accent-green)]"
                            : "border-[var(--accent-red)]/35 text-[var(--accent-red)]"
                        }`}
                      >
                        {mintSecurity.mintRevoked ? (
                          <ShieldCheck className="w-3 h-3" />
                        ) : (
                          <ShieldAlert className="w-3 h-3" />
                        )}
                        {mintSecurity.mintRevoked ? "MINT REVOKED" : "MINT ACTIVE"}
                      </span>

                      <span
                        style={{
                          backgroundColor: mintSecurity.freezeDisabled ? "var(--tint-green)" : "var(--tint-red)",
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-semibold ${
                          mintSecurity.freezeDisabled
                            ? "border-[var(--accent-green)]/35 text-[var(--accent-green)]"
                            : "border-[var(--accent-red)]/35 text-[var(--accent-red)]"
                        }`}
                      >
                        {mintSecurity.freezeDisabled ? (
                          <Lock className="w-3 h-3" />
                        ) : (
                          <Unlock className="w-3 h-3" />
                        )}
                        {mintSecurity.freezeDisabled ? "FREEZE DISABLED" : "FREEZE ACTIVE"}
                      </span>

                      <span className="px-2 py-0.5 rounded bg-[var(--bg-chip)] border border-[var(--border-main)] text-[var(--text-muted)]">
                        {mintSecurity.program}
                      </span>
                    </>
                  ) : (
                    <span className="text-[var(--text-dim)]">NATIVE SOL / BASE PAIR</span>
                  )}
                </div>

                {/* Live Interactive OHLCV Price & Volume Chart */}
                <LivePoolChart pool={selectedPool} theme={theme} />

                <div className="grid grid-cols-3 gap-2 mb-2.5">
                  <div className="bg-[var(--bg-well)] border border-[var(--border-main)] rounded p-2">
                    <div className="text-[10px] font-mono text-[var(--text-dim)]">POOL TVL</div>
                    <div className="font-mono font-bold text-sm text-[var(--text-primary)] mt-0.5">
                      {formatCompactUsd(selectedPool.reserveUsd)}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-well)] border border-[var(--border-main)] rounded p-2">
                    <div className="text-[10px] font-mono text-[var(--text-dim)]">24H TURNOVER</div>
                    <div className="font-mono font-bold text-sm text-[var(--text-primary)] mt-0.5">
                      {selectedRisk.volToLiq.toFixed(2)}x
                    </div>
                  </div>
                  <div className="bg-[var(--bg-well)] border border-[var(--border-main)] rounded p-2">
                    <div className="text-[10px] font-mono text-[var(--text-dim)]">FDV / TVL</div>
                    <div className="font-mono font-bold text-sm text-[var(--text-primary)] mt-0.5">
                      {selectedRisk.fdvToLiq > 0 ? `${Math.round(selectedRisk.fdvToLiq)}x` : "N/A"}
                    </div>
                  </div>
                </div>

                {/* 1H Order Flow Pressure Bar */}
                <div className="bg-[var(--bg-well)] border border-[var(--border-main)] rounded p-2 mb-2.5">
                  <div className="flex justify-between text-[10px] font-mono font-semibold mb-1">
                    <span className="text-[var(--accent-green)]">
                      1H BUYS: {selectedPool.buys1h} ({selectedRisk.buyRatio1h.toFixed(0)}%)
                    </span>
                    <span className="text-[var(--accent-red)]">
                      1H SELLS: {selectedPool.sells1h} ({(100 - selectedRisk.buyRatio1h).toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[var(--accent-red)] rounded-sm overflow-hidden flex">
                    <div
                      className="bg-[var(--accent-green)] h-full transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, selectedRisk.buyRatio1h))}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1 mb-2.5">
                  {selectedRisk.flags.map((flag, i) => (
                    <div
                      key={i}
                      style={{
                        backgroundColor:
                          flag.level === "high"
                            ? "var(--tint-red)"
                            : flag.level === "med"
                            ? "var(--tint-amber)"
                            : "var(--tint-green)",
                      }}
                      className={`flex items-center gap-2 text-[11px] font-mono px-2.5 py-1.5 rounded-sm border ${
                        flag.level === "high"
                          ? "border-[var(--accent-red)]/30 text-[var(--accent-red-soft)]"
                          : flag.level === "med"
                          ? "border-[var(--accent-amber)]/30 text-[var(--accent-amber-soft)]"
                          : "border-[var(--accent-green)]/30 text-[var(--accent-green)]"
                      }`}
                    >
                      {flag.level === "ok" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{flag.text}</span>
                    </div>
                  ))}
                </div>

                {/* Direct Execution & Copy Pre-Trade Brief Action Bar */}
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[var(--border-main)] text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={copyPreTradeBrief}
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] font-semibold cursor-pointer"
                  >
                    {copiedBrief ? (
                      <>
                        <ClipboardCheck className="w-3 h-3 text-[var(--accent-green)]" />
                        COPIED
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        COPY BRIEF
                      </>
                    )}
                  </button>

                  <a
                    href={`https://jup.ag/swap/SOL-${selectedPool.baseAddress || ""}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[var(--accent-green)] text-[var(--accent-green-fg)] font-bold hover:opacity-90"
                  >
                    JUPITER <ExternalLink className="w-3 h-3" />
                  </a>

                  <a
                    href={`https://raydium.io/swap/?inputMint=sol&outputMint=${selectedPool.baseAddress || ""}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-[var(--bg-chip)] hover:bg-[var(--bg-chip-hover)] border border-[var(--border-strong)] text-[var(--text-primary)] font-semibold"
                  >
                    RAYDIUM <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </>
            ) : (
              <div className="text-xs font-mono text-[var(--text-dim)] py-6 text-center">
                SELECT A POOL FROM THE SCANNER TO RUN DIAGNOSTICS.
              </div>
            )}
          </section>

          {/* Module 2: Grounded SolGuard AI Risk Copilot */}
          <section className="bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-md p-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-2">
                <Bot className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  SolGuard AI Risk Copilot
                </h3>
              </div>
              <span className="text-[10px] font-mono text-[var(--text-dim)]">ZERO-HALLUCINATION</span>
            </div>

            <div className="flex flex-wrap gap-1.5 my-2">
              {[
                { label: "AUDIT SELECTED", prompt: "Audit the selected pool for rug, authority, and exit liquidity risk." },
                { label: "SAFEST SETUPS", prompt: "Rank the safest Solana pools in the current feed by liquidity and risk score." },
                { label: "EXIT DEPTH CHECK", prompt: "Can I exit my recommended entry size cleanly without severe slippage?" },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => askAiCopilot(chip.prompt)}
                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--bg-well)] hover:bg-[var(--bg-chip-hover)] border border-[var(--border-main)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  [{chip.label}]
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askAiCopilot(aiQuery);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                placeholder="Ask AI agent about pool risk or entry..."
                className="flex-1 bg-[var(--bg-well)] border border-[var(--border-main)] focus:border-[var(--accent-green)] focus:outline-none rounded px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-dim)]"
              />
              <button
                type="submit"
                disabled={aiLoading}
                className="px-3 py-1.5 rounded bg-[var(--accent-green)] text-[var(--accent-green-fg)] text-xs font-mono font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
              >
                <Send className="w-3 h-3" />
                {aiLoading ? "..." : "ASK"}
              </button>
            </form>

            {aiResponse && (
              <div className="mt-2.5 p-2.5 rounded bg-[var(--bg-well)] border border-[var(--border-main)] text-[11px] font-mono whitespace-pre-line text-[var(--text-body)] leading-relaxed">
                <div className="text-[9px] uppercase tracking-wider text-[var(--accent-green)] mb-1">
                  ENGINE: {aiEngine}
                </div>
                {aiResponse}
              </div>
            )}
          </section>

          {/* Module 3: Liquidity-Capped Position Size Engine + Live Jupiter Quote */}
          <section className="bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-md p-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent-green)]" />
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Execution Position Sizer
                </h3>
              </div>
              <div className="flex items-center gap-1">
                {[500, 1000, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAccountUsd(preset)}
                    style={Number(accountUsd) === preset ? { backgroundColor: "var(--tint-green)" } : undefined}
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer ${
                      Number(accountUsd) === preset
                        ? "border-[var(--accent-green)]/40 text-[var(--accent-green)] font-semibold"
                        : "bg-[var(--bg-well)] border-[var(--border-main)] text-[var(--text-dim)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    ${preset >= 1000 ? `${preset / 1000}K` : preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 my-2.5 text-xs">
              <label className="block">
                <span className="text-[var(--text-dim)] text-[10px] font-mono">EQUITY ($)</span>
                <input
                  type="number"
                  value={accountUsd}
                  onChange={(e) => setAccountUsd(e.target.value)}
                  className="mt-1 w-full bg-[var(--bg-well)] border border-[var(--border-main)] focus:border-[var(--accent-green)] focus:outline-none rounded px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="block">
                <span className="text-[var(--text-dim)] text-[10px] font-mono">RISK (%)</span>
                <input
                  type="number"
                  step="0.5"
                  value={riskPct}
                  onChange={(e) => setRiskPct(e.target.value)}
                  className="mt-1 w-full bg-[var(--bg-well)] border border-[var(--border-main)] focus:border-[var(--accent-green)] focus:outline-none rounded px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="block">
                <span className="text-[var(--text-dim)] text-[10px] font-mono">STOP (%)</span>
                <input
                  type="number"
                  value={stopLossPct}
                  onChange={(e) => setStopLossPct(e.target.value)}
                  className="mt-1 w-full bg-[var(--bg-well)] border border-[var(--border-main)] focus:border-[var(--accent-green)] focus:outline-none rounded px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="block">
                <span className="text-[var(--text-dim)] text-[10px] font-mono">MAX SLIP %</span>
                <input
                  type="number"
                  step="0.25"
                  value={maxPoolImpactPct}
                  onChange={(e) => setMaxPoolImpactPct(e.target.value)}
                  className="mt-1 w-full bg-[var(--bg-well)] border border-[var(--border-main)] focus:border-[var(--accent-green)] focus:outline-none rounded px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>

            <SlippageCurve
              poolReserveUsd={selectedPool?.reserveUsd || 0}
              riskBasedUsd={positionCalc.riskBasedPositionUsd}
              recommendedUsd={positionCalc.recommendedUsd}
              maxImpactPct={maxPoolImpactPct}
              theme={theme}
            />

            {/* Live Jupiter Aggregated Route Quote Comparison */}
            <div className="mt-2.5 p-2 rounded bg-[var(--bg-well)] border border-[var(--border-main)] text-[11px] font-mono">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                  <Route className="w-3 h-3 text-[var(--accent-blue)]" />
                  JUPITER V1 AGGREGATED ROUTE
                </span>
                {jupLoading ? (
                  <span className="text-[10px] text-[var(--text-dim)]">QUOTING...</span>
                ) : jupQuote ? (
                  <span className="font-bold text-[var(--accent-green)]">
                    IMPACT: {jupQuote.priceImpactPct.toFixed(2)}% ({jupQuote.hops} HOP)
                  </span>
                ) : (
                  <span className="text-[10px] text-[var(--text-dim)]">SINGLE-POOL ESTIMATE</span>
                )}
              </div>
              {jupQuote && (
                <div className="text-[10px] text-[var(--text-dim)] mt-1 truncate">
                  VENUES: {jupQuote.routeLabels.join(" -> ")}
                </div>
              )}
            </div>

            <div className="mt-2.5 p-2.5 rounded bg-[var(--bg-well)] border border-[var(--border-main)] space-y-1.5 text-xs font-mono">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--text-dim)]">RISK BUDGET ({riskPct}% OF EQUITY)</span>
                <span className="text-[var(--text-body)]">${positionCalc.dollarAtRisk.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--text-dim)]">UNCAPPED STOP-LOSS SIZE</span>
                <span className="text-[var(--text-body)]">${positionCalc.riskBasedPositionUsd.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--text-dim)]">LIQUIDITY DEPTH CAP ({maxPoolImpactPct}% IMPACT)</span>
                <span className="text-[var(--accent-amber)] font-semibold">
                  ${positionCalc.liquidityCapUsd.toFixed(2)}
                </span>
              </div>
              <div className="pt-2 border-t border-[var(--border-main)] flex justify-between items-center">
                <div>
                  <div className="text-[11px] font-bold text-[var(--text-primary)]">RECOMMENDED ENTRY SIZE</div>
                  <div className="text-[10px] text-[var(--text-dim)]">
                    {positionCalc.isLiquidityCapped
                      ? "CAPPED BY POOL DEPTH"
                      : "WITHIN SAFE POOL LIQUIDITY"}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold text-[var(--accent-green)]">
                    ${positionCalc.recommendedUsd.toFixed(2)}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    AMM SLIP: ~{positionCalc.expectedSlippagePct.toFixed(2)}%
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Module 4: Solana Wallet Exposure Auditor */}
          <section ref={walletSectionRef} className="bg-[var(--bg-panel)] border border-[var(--border-main)] rounded-md p-3.5">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-main)]">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-[var(--accent-purple)]" />
                <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Wallet Liquidity Auditor
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWalletAddress(DEMO_WALLET);
                  inspectWallet(DEMO_WALLET);
                }}
                className="text-[10px] font-mono text-[var(--accent-purple)] hover:underline cursor-pointer font-semibold"
              >
                [LOAD SAMPLE WALLET]
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                inspectWallet(walletAddress);
              }}
              className="flex gap-1.5 mt-2.5"
            >
              <input
                ref={walletInputRef}
                type="text"
                value={walletAddress}
                onChange={(e) => setWalletAddress(e.target.value)}
                placeholder="Paste Solana public key..."
                className="flex-1 bg-[var(--bg-well)] border border-[var(--border-main)] focus:border-[var(--accent-purple)] focus:outline-none rounded px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)] placeholder-[var(--text-dim)]"
              />
              <button
                type="submit"
                disabled={walletLoading}
                className="px-3 py-1.5 rounded bg-[var(--accent-purple)] hover:opacity-90 text-xs font-mono font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {walletLoading ? "SCANNING..." : "AUDIT"}
              </button>
            </form>

            {walletError && <p className="mt-2 text-[11px] font-mono text-[var(--accent-red)]">{walletError}</p>}

            {walletReport && (
              <div className="mt-2.5 space-y-2 text-xs font-mono">
                <div className="flex items-center justify-between bg-[var(--bg-well)] border border-[var(--border-main)] rounded p-2">
                  <div>
                    <div className="text-[var(--text-dim)] text-[10px]">TOTAL AUDITED EXPOSURE</div>
                    <div className="font-bold text-[var(--text-primary)] text-sm">
                      {formatCompactUsd(walletReport.totalUsd)}{" "}
                      <span className="text-xs text-[var(--text-muted)]">
                        ({walletReport.solBalance.toFixed(2)} SOL)
                      </span>
                    </div>
                  </div>
                  <span
                    style={{
                      backgroundColor:
                        walletReport.illiquidCount > 0 ? "var(--tint-amber)" : "var(--tint-green)",
                    }}
                    className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold border ${
                      walletReport.illiquidCount > 0
                        ? "text-[var(--accent-amber)] border-[var(--accent-amber)]/35"
                        : "text-[var(--accent-green)] border-[var(--accent-green)]/35"
                    }`}
                  >
                    {walletReport.illiquidCount} ILLIQUID SPL
                  </span>
                </div>

                <div className="max-h-32 overflow-y-auto divide-y divide-[var(--border-subtle)] bg-[var(--bg-well)] rounded border border-[var(--border-main)] px-2.5">
                  {walletReport.holdings.length === 0 ? (
                    <div className="py-3 text-[var(--text-dim)] text-center text-[11px]">
                      NO NON-ZERO SPL BALANCES DETECTED.
                    </div>
                  ) : (
                    walletReport.holdings.slice(0, 8).map((h) => (
                      <div key={h.mint} className="py-1.5 flex items-center justify-between text-[11px]">
                        <div>
                          <span className="font-semibold text-[var(--text-primary)]">{h.symbol}</span>
                          <span className="ml-2 text-[var(--text-dim)]">
                            {h.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[var(--text-body)]">{formatCompactUsd(h.usdVal)}</span>
                          <span className="ml-2 text-[10px] text-[var(--text-dim)]">
                            TVL {formatCompactUsd(h.reserveUsd)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Compact Attribution Status Footer */}
      <footer className="border-t border-[var(--border-main)] bg-[var(--bg-header)] py-2 px-4 text-center text-[11px] font-mono text-[var(--text-dim)]">
        SOLGUARD TERMINAL // COINGECKO x SUPERTEAM SOLANA HACKATHON —{" "}
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="text-[var(--accent-green)] font-semibold hover:underline inline-flex items-center gap-0.5"
        >
          POWERED BY COINGECKO ON-CHAIN API <ArrowUpRight className="w-3 h-3" />
        </a>
      </footer>
    </div>
  );
}