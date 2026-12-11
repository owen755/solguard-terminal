# SolGuard Terminal (`SOLGUARD.PRO`)

**Institutional Solana DEX Liquidity Depth, Contract Security & Slippage-Capped Position Sizing Workstation**

Built for the **CoinGecko x Superteam Long Tail Hackathon (Trading & Financial Markets Track)**.

- **Live Production App:** https://solguard-terminal.pages.dev
- **Cloudflare Edge API Proxy:** https://solguard-cg-proxy.owen-mwangi.workers.dev

---

## Screenshots

![SolGuard Terminal Overview](screenshots/01-scanner-obsidian.png)
![Position Sizer & Slippage Curve](screenshots/02-position-sizer-jupiter.png)
![Daylight Scanner & OHLCV](screenshots/03-scanner-daylight.png)
![Daylight Position Sizer & Wallet Auditor](screenshots/04-position-sizer-daylight.png)

---

## How CoinGecko API is Used

All market telemetry, DEX pool metrics, and historical price candles are powered by **CoinGecko On-Chain & Market APIs** via a secure Cloudflare Worker proxy (`worker/src/index.js`) with edge caching:

1. **Real-Time Solana Pool Discovery:** Queries `/onchain/networks/solana/trending_pools`, `/onchain/networks/solana/new_pools`, `/onchain/networks/solana/pools`, and `/onchain/search/pools` with `include=base_token,quote_token,dex` to stream pool TVL (`reserve_in_usd`), 24h volume, FDV/TVL ratios, and 1H buy/sell order flow.
2. **Interactive OHLCV Price & Volume Candles:** Queries `/onchain/networks/solana/pools/{pool_address}/ohlcv/{timeframe}` (`15m`, `1h`, `1d`) whenever a trader selects a pool to plot price action and volume bars.
3. **Reference SOL Telemetry & Multi-Token Valuation:** Uses `/simple/price` for live SOL/USD pricing and `/onchain/networks/solana/tokens/multi/{addresses}` to value SPL token balances and detect illiquid holdings during wallet audits.
4. **Grounded AI Risk Copilot:** Feeds live CoinGecko pool JSON directly into `openai/gpt-oss-120b` (via Groq) so every risk verdict, TVL figure, and slippage calculation is strictly grounded in live API data.

*Data provided by [CoinGecko](https://www.coingecko.com/en/api).*

---

## How Solana is Used

1. **On-Chain SPL & Token-2022 Authority Audits:** Calls Solana Mainnet RPC (`getAccountInfo` with `jsonParsed`) on the selected token mint to verify whether **Mint Authority** is revoked and **Freeze Authority** is disabled before a trader sizes in.
2. **Wallet Liquidity & Exposure Auditing:** Connects directly to browser wallets (**Phantom**, **Solflare**, **Brave Wallet**) or audits any public Solana address using `getBalance` and `getParsedTokenAccountsByOwner` (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) to flag illiquid SPL exposure.
3. **Jupiter Swap V1 Aggregated Routing:** Queries Jupiter's Swap V1 quote API (`SOL` to target token mint) for the trader's recommended entry size to compare single-pool AMM slippage against live multi-hop DEX routing impact, paired with direct execution links to Jupiter and Raydium.

---

## Local Setup

```bash
# 1. Worker Proxy (http://127.0.0.1:8787)
cd worker && npm install && cp .dev.vars.example .dev.vars && npx wrangler dev

# 2. Frontend App (http://localhost:5173)
cd frontend && npm install && cp .env.example .env.local && npm run dev
```
