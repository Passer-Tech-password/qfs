"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp, X } from "lucide-react";
import {
  usePortfolioPerformance,
  type PortfolioPerformance,
  type PortfolioPerformanceStatus,
  type PortfolioPeriodKey,
} from "@/lib/hooks/use-portfolio-performance";

const PERIOD_TABS: { key: PortfolioPeriodKey; label: string }[] = [
  { key: "1d", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
];

type Tone = "up" | "down" | "flat";

function toneFor(changePct: number | null): Tone {
  if (changePct === null || !Number.isFinite(changePct)) return "flat";
  if (changePct > 0.005) return "up";
  if (changePct < -0.005) return "down";
  return "flat";
}

const TONE_TEXT: Record<Tone, string> = {
  up: "text-emerald-300",
  down: "text-rose-300",
  flat: "text-slate-300",
};

function formatSignedPct(changePct: number | null): string {
  if (changePct === null || !Number.isFinite(changePct)) return "0.00%";
  return `${changePct >= 0 ? "+" : ""}${changePct.toFixed(2)}%`;
}

function formatSignedUsd(changeUsd: number | null): string {
  if (changeUsd === null || !Number.isFinite(changeUsd)) return "$0.00";
  const value = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(Math.abs(changeUsd));
  return `${changeUsd >= 0 ? "+" : "-"}${value}`;
}

function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function ToneIcon({ tone, size = 13 }: { tone: Tone; size?: number }) {
  if (tone === "up") return <ArrowUpRight size={size} aria-hidden="true" />;
  if (tone === "down") return <ArrowDownRight size={size} aria-hidden="true" />;
  return <Minus size={size} aria-hidden="true" />;
}

/** Inline, clickable performance badge shown under the portfolio total. */
export function PortfolioPerformanceIndicator() {
  const { data, status } = usePortfolioPerformance();
  const [open, setOpen] = useState(false);

  const changePct =
    data?.available ? data.periods["1d"].changePct : null;
  const tone = toneFor(changePct);
  const label =
    status === "loading"
      ? "Loading portfolio performance"
      : data?.available
        ? `Today's portfolio performance ${formatSignedPct(changePct)}. Open details.`
        : "Portfolio performance details";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        className={`inline-flex items-center gap-1 rounded font-semibold transition-colors duration-500 hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60 ${
          status === "loading" ? "text-slate-300" : TONE_TEXT[tone]
        }`}
      >
        <ToneIcon tone={status === "loading" ? "flat" : tone} />
        <span className="tabular-nums transition-colors duration-500">
          {status === "loading" ? "0.00%" : formatSignedPct(changePct)}
        </span>
      </button>

      <PortfolioPerformanceModal
        open={open}
        onClose={() => setOpen(false)}
        data={data}
        status={status}
      />
    </>
  );
}

type ChartInfo = {
  line: string;
  area: string;
  lastY: number;
};

function buildChart(series: { t: number; v: number }[]): ChartInfo | null {
  const points = series.filter(
    (point) => Number.isFinite(point.t) && Number.isFinite(point.v),
  );
  if (points.length < 2) return null;

  const values = points.map((point) => point.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(Math.abs(max), 1) * 0.01 || 1;

  const width = 400;
  const height = 140;
  const padY = 14;
  const innerHeight = height - padY * 2;

  const toX = (index: number) => (index / (points.length - 1)) * width;
  const toY = (value: number) => padY + (1 - (value - min) / span) * innerHeight;

  const coords = points.map(
    (point, index) => `${toX(index).toFixed(2)},${toY(point.v).toFixed(2)}`,
  );
  const line = `M ${coords.join(" L ")}`;
  const area = `${line} L ${width},${height} L 0,${height} Z`;

  return {
    line,
    area,
    lastY: toY(points[points.length - 1].v),
  };
}

function PerformanceChart({ tone, series }: { tone: Tone; series: { t: number; v: number }[] }) {
  const chart = useMemo(() => buildChart(series), [series]);

  if (!chart) {
    return (
      <div className="flex h-[140px] items-center justify-center rounded-xl border border-white/10 bg-white/5 text-[12px] text-slate-400">
        Not enough history for this period.
      </div>
    );
  }

  const stroke = tone === "down" ? "#fb7185" : tone === "up" ? "#34d399" : "#94a3b8";
  const gradientId = `portfolio-area-${tone}`;

  return (
    <svg
      className="h-[140px] w-full overflow-hidden rounded-xl border border-white/10 bg-white/5"
      viewBox="0 0 400 140"
      preserveAspectRatio="none"
      role="img"
      aria-label={`Portfolio value chart, ${tone === "down" ? "declining" : tone === "up" ? "growing" : "flat"} trend`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.32" />
          <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={chart.area} fill={`url(#${gradientId})`} />
      <path
        d={chart.line}
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx="400" cy={chart.lastY} r="4" fill="#fff" style={{ transition: "cy 500ms ease-out" }} />
    </svg>
  );
}

function PortfolioPerformanceModal({
  open,
  onClose,
  data,
  status,
}: {
  open: boolean;
  onClose: () => void;
  data: PortfolioPerformance | null;
  status: PortfolioPerformanceStatus;
}) {
  const [period, setPeriod] = useState<PortfolioPeriodKey>("1d");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const active = data?.available ? data.periods[period] : null;
  const tone = toneFor(active?.changePct ?? null);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div
        className="animate-fade-in absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Portfolio performance details"
        className="animate-modal-in relative flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-3xl bg-gradient-to-br from-[#0f1530] to-[#1a2150] text-white shadow-2xl ring-1 ring-white/10 sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600/40 ring-1 ring-indigo-400/40">
              <TrendingUp size={19} className="text-indigo-200" />
            </div>
            <div>
              <h3 className="text-[16px] font-bold text-white sm:text-[17px]">
                Portfolio Performance
              </h3>
              <p className="text-[11px] text-slate-400">
                Based on your non-stablecoin holdings &amp; market prices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 sm:px-6">
          {/* Period switcher */}
          <div className="flex gap-1.5 rounded-xl bg-white/5 p-1">
            {PERIOD_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPeriod(tab.key)}
                className={`flex-1 rounded-lg px-3 py-2 text-[12.5px] font-bold transition ${
                  period === tab.key
                    ? "bg-white text-indigo-700 shadow"
                    : "text-slate-300 hover:bg-white/10"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {status === "loading" && (
            <p className="mt-6 text-center text-[13px] text-slate-400">
              Calculating portfolio performance…
            </p>
          )}

          {status !== "loading" && data && !data.available && (
            <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
              <p className="text-[14px] font-semibold text-white">
                {data.reason === "no_holdings"
                  ? "No holdings yet"
                  : data.reason === "no_volatile_assets"
                    ? "Stablecoin-only portfolio"
                    : "Performance unavailable"}
              </p>
              <p className="mt-2 text-[12.5px] text-slate-400">
                {data.reason === "no_holdings"
                  ? "Fund your wallet to start tracking real portfolio performance."
                  : data.reason === "no_volatile_assets"
                    ? "Your wallet holds only USD-pegged stablecoins, which don't move with the market. Add BTC, XRP, or XLM to track performance."
                    : "Live market history is temporarily unavailable. Please try again shortly."}
              </p>
            </div>
          )}

          {status === "error" && (
            <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5 text-center">
              <p className="text-[14px] font-semibold text-white">
                Performance unavailable
              </p>
              <p className="mt-2 text-[12.5px] text-slate-400">
                We couldn&apos;t load your portfolio performance. Please try again.
              </p>
            </div>
          )}

          {data?.available && active && (
            <>
              <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-5">
                <p className="text-[12px] font-semibold text-slate-400">
                  {active.label} change
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span
                    className={`flex items-center gap-1 text-[30px] font-black leading-none transition-colors duration-500 ${TONE_TEXT[tone]}`}
                  >
                    <ToneIcon tone={tone} size={24} />
                    {formatSignedPct(active.changePct)}
                  </span>
                  <span
                    className={`text-[15px] font-bold transition-colors duration-500 ${TONE_TEXT[tone]}`}
                  >
                    {formatSignedUsd(active.changeUsd)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[11.5px] text-slate-400">
                  <span>
                    Start:{" "}
                    <span className="font-semibold text-slate-200">
                      {formatUsd(active.startUsd)}
                    </span>
                  </span>
                  <span>
                    Now:{" "}
                    <span className="font-semibold text-slate-200">
                      {formatUsd(active.endUsd)}
                    </span>
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <PerformanceChart
                  tone={tone}
                  series={
                    data.periods[period].series.length >= 2
                      ? data.periods[period].series
                      : []
                  }
                />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {PERIOD_TABS.map((tab) => {
                  const p = data.periods[tab.key];
                  const t = toneFor(p.changePct);
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setPeriod(tab.key)}
                      className={`rounded-xl border p-3 text-left transition ${
                        period === tab.key
                          ? "border-white/30 bg-white/10"
                          : "border-white/10 bg-white/5 hover:bg-white/10"
                      }`}
                    >
                      <p className="text-[10.5px] font-semibold text-slate-400">
                        {p.label}
                      </p>
                      <p className={`mt-1 flex items-center gap-0.5 text-[13px] font-bold ${TONE_TEXT[t]}`}>
                        <ToneIcon tone={t} size={12} />
                        {formatSignedPct(p.changePct)}
                      </p>
                      <p className={`text-[11px] ${TONE_TEXT[t]}`}>
                        {formatSignedUsd(p.changeUsd)}
                      </p>
                    </button>
                  );
                })}
              </div>

              {data.partial && (
                <p className="mt-4 text-[11px] leading-relaxed text-amber-300/80">
                  Some assets are excluded because reliable price history isn&apos;t
                  available, so figures reflect priced holdings only.
                </p>
              )}

              <p className="mt-4 text-[10.5px] text-slate-500">
                Source: {data.source} · Updated{" "}
                {new Date(data.observedAt).toLocaleTimeString("en-US", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                . Stablecoins are excluded and deposits or withdrawals are not
                counted as profit or loss.
              </p>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
