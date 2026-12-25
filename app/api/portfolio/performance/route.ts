import { requireUser } from "@/lib/server/user-api";
import {
  WALLET_CURRENCIES,
  type WalletCurrency,
} from "@/lib/server/wallet-currency";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// CoinGecko asset ids for the non-pegged wallet currencies. The optional API
// key is read server-side only and never reaches the browser.
const COINGECKO_IDS: Partial<Record<WalletCurrency, string>> = {
  BTC: "bitcoin",
  XLM: "stellar",
  XRP: "ripple",
};

// Stablecoins track USD, so their historical price is a constant.
const PEGGED_USD: Partial<Record<WalletCurrency, number>> = { USDT: 1 };

type PricePoint = { t: number; p: number };

const HISTORY_DAYS = 30;
const SERIES_CACHE_TTL_MS = 5 * 60_000;

// Price history is identical for every user, so it is cached per process to
// keep well within the provider's rate limits.
let seriesCache: { data: Partial<Record<WalletCurrency, PricePoint[]>>; expiresAt: number } | null =
  null;

async function fetchSeries(id: string): Promise<PricePoint[]> {
  const apiKey = process.env.COINGECKO_API_KEY;
  const headers: HeadersInit = apiKey ? { "x-cg-demo-api-key": apiKey } : {};

  const response = await fetch(
    `https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=${HISTORY_DAYS}`,
    { headers, cache: "no-store", signal: AbortSignal.timeout(10_000) },
  );

  if (!response.ok) {
    throw new Error(`Market history provider returned ${response.status}.`);
  }

  const payload = (await response.json()) as { prices?: unknown };
  const prices = Array.isArray(payload.prices) ? payload.prices : [];

  return prices
    .filter(
      (point): point is [number, number] =>
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(Number(point[0])) &&
        Number(point[1]) > 0,
    )
    .map(([t, p]) => ({ t: Number(t), p: Number(p) }))
    .sort((a, b) => a.t - b.t);
}

async function getPriceSeries(): Promise<Partial<Record<WalletCurrency, PricePoint[]>>> {
  if (seriesCache && Date.now() < seriesCache.expiresAt) {
    return seriesCache.data;
  }

  const entries = await Promise.allSettled(
    (Object.entries(COINGECKO_IDS) as [WalletCurrency, string][]).map(
      async ([currency, id]) => [currency, await fetchSeries(id)] as const,
    ),
  );

  const data: Partial<Record<WalletCurrency, PricePoint[]>> = {};

  for (const entry of entries) {
    if (entry.status === "fulfilled" && entry.value[1].length >= 2) {
      data[entry.value[0]] = entry.value[1];
    }
  }

  if (Object.keys(data).length > 0) {
    seriesCache = { data, expiresAt: Date.now() + SERIES_CACHE_TTL_MS };
  }

  return data;
}

/** Nearest historical price to a timestamp (series is sorted ascending). */
function priceAt(series: PricePoint[], timestamp: number): number {
  const last = series.length - 1;

  if (timestamp <= series[0].t) return series[0].p;
  if (timestamp >= series[last].t) return series[last].p;

  let lo = 0;
  let hi = last;

  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (series[mid].t < timestamp) lo = mid + 1;
    else hi = mid;
  }

  const after = series[lo];
  const before = series[Math.max(0, lo - 1)];

  return Math.abs(after.t - timestamp) <= Math.abs(timestamp - before.t)
    ? after.p
    : before.p;
}

const PERIODS = [
  { key: "1d", label: "Today", ms: 86_400_000, points: 24 },
  { key: "7d", label: "7 days", ms: 7 * 86_400_000, points: 42 },
  { key: "30d", label: "30 days", ms: 30 * 86_400_000, points: 48 },
] as const;

export async function GET(request: Request) {
  const access = await requireUser(request);

  if (!access.ok) {
    return Response.json({ error: access.message }, { status: access.status });
  }

  const { uid, db } = access;

  const walletSnapshot = await db.collection("wallets").doc(uid).get();
  const rawBalances = (walletSnapshot.data()?.balances ?? {}) as Record<string, unknown>;

  // Human-readable holdings derived from the on-chain unit balances.
  const holdings = {} as Partial<Record<WalletCurrency, number>>;

  for (const currency of Object.keys(WALLET_CURRENCIES) as WalletCurrency[]) {
    const units = Number(rawBalances[currency]);
    holdings[currency] =
      Number.isSafeInteger(units) && units > 0
        ? units / 10 ** WALLET_CURRENCIES[currency].decimals
        : 0;
  }

  const heldCurrencies = (Object.keys(holdings) as WalletCurrency[]).filter(
    (currency) => (holdings[currency] ?? 0) > 0,
  );

  if (heldCurrencies.length === 0) {
    return Response.json({ available: false, reason: "no_holdings", observedAt: Date.now() });
  }

  // Performance is measured on the price-moving (non-stablecoin) holdings only.
  // USD-pegged assets such as USDT never change in value, so including them
  // would drag the figure towards 0.00% without contributing any real movement.
  const volatileHeld = heldCurrencies.filter(
    (currency) => PEGGED_USD[currency] === undefined,
  );

  if (volatileHeld.length === 0) {
    return Response.json({
      available: false,
      reason: "no_volatile_assets",
      observedAt: Date.now(),
    });
  }

  const series = await getPriceSeries();

  // Only volatile assets with a complete price history are evaluated, and they
  // are evaluated at both ends of each period so the comparison stays
  // apples-to-apples. Assets without history are excluded rather than guessed.
  const evaluated = volatileHeld.filter(
    (currency) => series[currency] && series[currency]!.length >= 2,
  );
  const partial = evaluated.length < volatileHeld.length;

  if (evaluated.length === 0) {
    return Response.json({ available: false, reason: "market_unavailable", observedAt: Date.now() });
  }

  const priceFor = (currency: WalletCurrency, timestamp: number): number =>
    priceAt(series[currency]!, timestamp);

  const valueAt = (timestamp: number): number =>
    evaluated.reduce(
      (sum, currency) => sum + (holdings[currency] ?? 0) * priceFor(currency, timestamp),
      0,
    );

  const now = Date.now();
  const periods: Record<string, unknown> = {};

  for (const period of PERIODS) {
    const start = now - period.ms;
    const step = period.ms / (period.points - 1);
    const points = Array.from({ length: period.points }, (_, index) => {
      const timestamp = start + step * index;
      return { t: Math.round(timestamp), v: valueAt(timestamp) };
    });

    const startUsd = points[0].v;
    const endUsd = points[points.length - 1].v;
    const changeUsd = endUsd - startUsd;

    periods[period.key] = {
      label: period.label,
      changePct: startUsd > 0 ? (changeUsd / startUsd) * 100 : null,
      changeUsd,
      startUsd,
      endUsd,
      series: points,
    };
  }

  return Response.json({
    available: true,
    partial,
    observedAt: Date.now(),
    source: "CoinGecko",
    currency: "USD",
    periods,
  });
}
