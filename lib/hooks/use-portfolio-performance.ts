"use client";

import { useEffect, useState } from "react";
import { getFirebaseClients } from "@/lib/firebase/client";
import { useAuth } from "@/lib/hooks/use-auth";

export type PortfolioPeriodKey = "1d" | "7d" | "30d";

export type PortfolioPeriod = {
  label: string;
  changePct: number | null;
  changeUsd: number;
  startUsd: number;
  endUsd: number;
  series: { t: number; v: number }[];
};

export type PortfolioPerformanceReady = {
  available: true;
  partial: boolean;
  observedAt: number;
  source: string;
  currency: string;
  periods: Record<PortfolioPeriodKey, PortfolioPeriod>;
};

export type PortfolioPerformanceUnavailable = {
  available: false;
  reason: "no_holdings" | "market_unavailable" | "no_volatile_assets";
  observedAt: number;
};

export type PortfolioPerformance =
  | PortfolioPerformanceReady
  | PortfolioPerformanceUnavailable;

export type PortfolioPerformanceStatus =
  | "loading"
  | "ready"
  | "unavailable"
  | "error"
  | "signed-out";

const REFRESH_INTERVAL_MS = 60_000;

/**
 * Reads the signed-in user's real portfolio performance from the server route,
 * which values current balances against historical market prices. The Firebase
 * ID token is attached as a bearer token so the server can authenticate the
 * caller; no user id is ever sent from the browser.
 */
export function usePortfolioPerformance() {
  const auth = useAuth();
  const [data, setData] = useState<PortfolioPerformance | null>(null);
  const [status, setStatus] = useState<PortfolioPerformanceStatus>("loading");

  const uid = auth.status === "signed-in" ? auth.user.uid : null;

  useEffect(() => {
    if (auth.status === "loading") return;

    if (!uid) {
      setData(null);
      setStatus("signed-out");
      return;
    }

    let active = true;
    let controller: AbortController | null = null;

    async function refresh() {
      controller?.abort();
      controller = new AbortController();

      try {
        const user = getFirebaseClients().auth.currentUser;
        if (!user) throw new Error("You must be signed in to continue.");

        const token = await user.getIdToken();

        const response = await fetch("/api/portfolio/performance", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });

        const result = (await response.json().catch(() => ({}))) as
          | PortfolioPerformance
          | { error?: string };

        if (!response.ok || !("available" in result)) {
          throw new Error("Portfolio performance is unavailable.");
        }

        if (active) {
          setData(result);
          setStatus(result.available ? "ready" : "unavailable");
        }
      } catch {
        if (!active || controller?.signal.aborted) return;
        // Keep the last good reading on transient failures.
        setStatus((current) => (current === "ready" ? "ready" : "error"));
      }
    }

    void refresh();
    const interval = window.setInterval(() => void refresh(), REFRESH_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(interval);
      controller?.abort();
    };
  }, [auth.status, uid]);

  return { data, status };
}
