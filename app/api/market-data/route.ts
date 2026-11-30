import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CoinMarket = {
  id?: unknown;
  current_price?: unknown;
  market_cap?: unknown;
  total_volume?: unknown;
  price_change_percentage_24h?: unknown;
};

type MarketChart = {
  prices?: unknown;
};

type AssetMetrics = {
  priceUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
};

type LiveMarketData = {
  assets: { XLM: AssetMetrics; XRP: AssetMetrics; BTC: AssetMetrics };
  velocity: { timestamp: number; percentPerHour: number }[];
  observedAt: number;
  source: string;
};

// The public CoinGecko endpoint is heavily rate limited (HTTP 429) and every
// component that consumes this route polls roughly once a minute. Cache the
// upstream result in process memory so concurrent clients share a single
// provider request instead of tripping the rate limit.
const LIVE_CACHE_TTL_MS = 30_000;
const LIVE_STALE_TTL_MS = 5 * 60_000;

let liveCache:
  | { data: LiveMarketData; expiresAt: number; staleUntil: number }
  | null = null;
let liveRequest: Promise<LiveMarketData> | null = null;

// Fallback reference values used only when the live market-data provider is
// unavailable, so the dashboard keeps rendering instead of blanking out.
const FALLBACK_ASSETS = {
  XLM: {
    priceUsd: 0.2489,
    marketCapUsd: 7_500_000_000,
    volume24hUsd: 90_000_000,
    priceChange24hPct: 1.2,
  },
  XRP: {
    priceUsd: 1.5,
    marketCapUsd: 84_000_000_000,
    volume24hUsd: 1_200_000_000,
    priceChange24hPct: 0.8,
  },
  BTC: {
    priceUsd: 97_000,
    marketCapUsd: 1_910_000_000_000,
    volume24hUsd: 28_000_000_000,
    priceChange24hPct: 0.5,
  },
} as const;

function fallbackResponse(source: string, status: number = 200) {
  return NextResponse.json(
    {
      assets: FALLBACK_ASSETS,
      velocity: [],
      observedAt: Date.now(),
      source,
    },
    {
      status,
      headers: {
        "Cache-Control": status === 503 ? "no-store" : "public, s-maxage=60",
      },
    },
  );
}

function liveResponse(data: LiveMarketData) {
  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
    },
  });
}

function positiveNumber(value: unknown): number | null {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function parsePriceHistory(value: unknown): { timestamp: number; price: number }[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter(
      (point): point is [number, number] =>
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(Number(point[0])) &&
        positiveNumber(point[1]) !== null,
    )
    .map(([timestamp, price]) => ({
      timestamp: Number(timestamp),
      price: Number(price),
    }))
    .sort((a, b) => a.timestamp - b.timestamp);
}

async function fetchLiveMarketData(): Promise<LiveMarketData> {
  const apiKey = process.env.COINGECKO_API_KEY;
  const headers: HeadersInit = apiKey
    ? { "x-cg-demo-api-key": apiKey }
    : {};
  const signal = AbortSignal.timeout(10_000);

  const [marketsResult, historyResult] = await Promise.allSettled([
    fetch(
      "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=stellar%2Cripple%2Cbitcoin&price_change_percentage=24h",
      { headers, signal, cache: "no-store" },
    ),
    fetch(
      "https://api.coingecko.com/api/v3/coins/stellar/market_chart?vs_currency=usd&days=1",
      { headers, signal, cache: "no-store" },
    ),
  ]);

  const marketsResponse =
    marketsResult.status === "fulfilled" ? marketsResult.value : null;
  const historyResponse =
    historyResult.status === "fulfilled" ? historyResult.value : null;

  if (!marketsResponse?.ok) {
    throw new Error(
      `Market data provider returned status ${marketsResponse?.status ?? "unknown"}.`,
    );
  }

  const markets = (await marketsResponse.json()) as CoinMarket[];

  if (!Array.isArray(markets)) {
    throw new Error("Market data response was invalid.");
  }

  const byId = new Map(markets.map((coin) => [coin.id, coin]));

  function parseAsset(id: string): AssetMetrics | null {
    const coin = byId.get(id);
    const priceUsd = positiveNumber(coin?.current_price);
    const marketCapUsd = positiveNumber(coin?.market_cap);
    const volume24hUsd = positiveNumber(coin?.total_volume);
    const priceChange24hPct = Number(coin?.price_change_percentage_24h);

    if (
      !priceUsd ||
      !marketCapUsd ||
      !volume24hUsd ||
      !Number.isFinite(priceChange24hPct)
    ) {
      return null;
    }

    return { priceUsd, marketCapUsd, volume24hUsd, priceChange24hPct };
  }

  const xlm = parseAsset("stellar");
  const xrp = parseAsset("ripple");
  const btc = parseAsset("bitcoin");

  if (!xlm || !xrp || !btc) {
    throw new Error("Market data was incomplete.");
  }

  let velocity: LiveMarketData["velocity"] = [];
  if (historyResponse?.ok) {
    try {
      const historyData = (await historyResponse.json()) as MarketChart;
      const history = parsePriceHistory(historyData.prices);

      velocity = history.slice(1).flatMap((point, index) => {
        const previous = history[index];
        const elapsedHours = (point.timestamp - previous.timestamp) / 3_600_000;
        const percentPerHour =
          ((point.price - previous.price) / previous.price / elapsedHours) * 100;

        return Number.isFinite(percentPerHour) && elapsedHours > 0
          ? [{ timestamp: point.timestamp, percentPerHour }]
          : [];
      });
    } catch (error) {
      console.warn("XLM market velocity history unavailable:", error);
    }
  }

  return {
    assets: { XLM: xlm, XRP: xrp, BTC: btc },
    velocity,
    observedAt: Date.now(),
    source: "CoinGecko",
  };
}

async function getLiveMarketData(): Promise<LiveMarketData> {
  if (liveCache && Date.now() < liveCache.expiresAt) {
    return liveCache.data;
  }

  // Collapse concurrent cache misses into a single provider request.
  if (!liveRequest) {
    liveRequest = fetchLiveMarketData()
      .then((data) => {
        const now = Date.now();
        liveCache = {
          data,
          expiresAt: now + LIVE_CACHE_TTL_MS,
          staleUntil: now + LIVE_STALE_TTL_MS,
        };
        return data;
      })
      .finally(() => {
        liveRequest = null;
      });
  }

  return liveRequest;
}

export async function GET() {
  try {
    return liveResponse(await getLiveMarketData());
  } catch (error) {
    console.warn("Live market data unavailable, serving fallback:", error);

    // Prefer the last good snapshot while it is still recent enough.
    if (liveCache && Date.now() < liveCache.staleUntil) {
      return NextResponse.json(liveCache.data, {
        headers: {
          "Cache-Control": "public, s-maxage=10, stale-while-revalidate=60",
        },
      });
    }

    return fallbackResponse("CoinGecko (fallback)");
  }
}
