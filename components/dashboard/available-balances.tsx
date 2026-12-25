"use client";

import Link from "next/link";
import { type ComponentType } from "react";
import { Bitcoin, ArrowUpRight } from "lucide-react";
import {
  useWalletBalances,
  type WalletAsset,
} from "@/lib/hooks/use-wallet-balances";
import type { WalletCurrency } from "@/lib/server/wallet-currency";

/**
 * Authentic cryptocurrency marks. Each uses the official brand glyph and
 * inherits `currentColor` so it sits on the existing colored rounded-square
 * containers, matching the Bitcoin icon's established treatment.
 */
type CryptoLogoProps = { size?: number; className?: string };

function TetherLogo({ size = 20, className }: CryptoLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fillRule="evenodd"
        d="M17.922 17.383v-.002c-.11.008-.677.042-1.942.042-1.01 0-1.721-.03-1.971-.042v.003c-3.888-.171-6.79-.848-6.79-1.658 0-.809 2.902-1.486 6.79-1.66v2.644c.254.018.982.061 1.988.061 1.207 0 1.812-.05 1.925-.06v-2.643c3.88.173 6.775.85 6.775 1.658 0 .81-2.895 1.485-6.775 1.657m0-3.59v-2.366h5.414V7.819H8.595v3.608h5.414v2.365c-4.4.202-7.709 1.074-7.709 2.118 0 1.044 3.309 1.915 7.709 2.118v7.582h3.913v-7.584c4.393-.202 7.694-1.073 7.694-2.116 0-1.043-3.301-1.914-7.694-2.117"
      />
    </svg>
  );
}

function StellarLogo({ size = 20, className }: CryptoLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M23.13 9.292l-2.4 1.224-11.598 5.907A6.909 6.909 0 0119.35 9.498l1.374-.7.205-.105a8.439 8.439 0 00-13.371 7.472 1.535 1.535 0 01-.834 1.484l-.725.37v1.724l2.134-1.088.691-.353.681-.347 12.226-6.23 1.374-.699 2.84-1.447V7.856L23.13 9.292zm2.816 2.012L10.201 19.32l-1.374.7L6 21.463v1.723l2.808-1.43 2.401-1.224 11.61-5.916a6.909 6.909 0 01-10.229 6.93l-.085.045-1.49.76a8.439 8.439 0 0013.372-7.475 1.536 1.536 0 01.833-1.483l.726-.37v-1.718z" />
    </svg>
  );
}

function XrpLogo({ size = 20, className }: CryptoLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M23.07 8h2.89l-6.015 5.957a5.621 5.621 0 01-7.89 0L6.035 8H8.93l4.57 4.523a3.556 3.556 0 004.996 0L23.07 8zM8.895 24.563H6l6.055-5.993a5.621 5.621 0 017.89 0L26 24.562h-2.895L18.5 20a3.556 3.556 0 00-4.996 0l-4.61 4.563z" />
    </svg>
  );
}

type Presentation = {
  currency: WalletCurrency;
  icon: ComponentType<CryptoLogoProps>;
  name: string;
  unit: string;
  card: string;
  iconBg: string;
  iconColor: string;
  dollarDisplay?: boolean;
};

const ASSETS: Presentation[] = [
  {
    currency: "USDT",
    icon: TetherLogo,
    name: "Tether USD",
    unit: "",
    card: "bg-emerald-50 border-emerald-100",
    iconBg: "bg-emerald-500",
    iconColor: "text-white",
    dollarDisplay: true,
  },
  {
    currency: "BTC",
    icon: Bitcoin,
    name: "Bitcoin",
    unit: "BTC",
    card: "bg-amber-50 border-amber-100",
    iconBg: "bg-amber-500",
    iconColor: "text-white",
  },
  {
    currency: "XLM",
    icon: StellarLogo,
    name: "Stellar Lumens",
    unit: "XLM",
    card: "bg-violet-50 border-violet-100",
    iconBg: "bg-violet-500",
    iconColor: "text-white",
  },
  {
    currency: "XRP",
    icon: XrpLogo,
    name: "Ripple XRP",
    unit: "XRP",
    card: "bg-sky-50 border-sky-100",
    iconBg: "bg-sky-500",
    iconColor: "text-white",
  },
];

function formatUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

type Badge = { label: string; tone: "up" | "down" | "flat" };

function changeBadge(asset: WalletAsset, pegged: boolean): Badge {
  if (pegged) return { label: "STABLE 0.00%", tone: "flat" };
  if (asset.changePct === null) return { label: "—", tone: "flat" };

  const sign = asset.changePct > 0 ? "+" : "";

  return {
    label: `${sign}${asset.changePct.toFixed(2)}%`,
    tone:
      asset.changePct > 0 ? "up" : asset.changePct < 0 ? "down" : "flat",
  };
}

const BADGE_TONE: Record<Badge["tone"], string> = {
  up: "bg-emerald-100 text-emerald-700",
  down: "bg-rose-100 text-rose-700",
  flat: "bg-slate-200 text-slate-600",
};

export function AvailableBalances() {
  const { assets, loading } = useWalletBalances();
  const byCurrency = new Map(assets.map((asset) => [asset.currency, asset]));

  return (
    <section className="mt-8">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-[18px] font-bold text-slate-900">Available Balances</h2>
          <p className="mt-0.5 text-[12.5px] text-slate-500">Real-time asset valuations and 24h market movements</p>
        </div>
        <Link
          href="/dashboard/swap"
          className="inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-600 hover:text-indigo-700"
        >
          Exchange Assets <ArrowUpRight size={14} />
        </Link>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {ASSETS.map((config) => {
          const Icon = config.icon;
          const asset = byCurrency.get(config.currency);
          const pegged = config.currency === "USDT";
          const badge = asset
            ? changeBadge(asset, pegged)
            : { label: "—", tone: "flat" as const };

          const amountText = loading
            ? "—"
            : config.dollarDisplay
              ? asset?.usdValue !== null && asset?.usdValue !== undefined
                ? formatUsd(asset.usdValue)
                : "—"
              : (asset?.amount ?? "0");

          const usdText = (() => {
            if (loading) return "—";
            if (config.dollarDisplay) return "1.00 USDT = $1.00 USD";
            return asset?.usdValue !== null && asset?.usdValue !== undefined
              ? `≈ ${formatUsd(asset.usdValue)} USD`
              : "Price unavailable";
          })();

          return (
            <div key={config.name} className={`rounded-2xl border p-5 ${config.card}`}>
              <div className="flex items-start justify-between">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${config.iconBg}`}>
                  <Icon size={20} className={config.iconColor} />
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${BADGE_TONE[badge.tone]}`}
                >
                  {badge.label}
                </span>
              </div>
              <p className="mt-3 text-[13px] font-semibold text-slate-700">{config.name}</p>
              <p className="mt-1 text-[22px] font-black tracking-tight text-slate-900">
                {amountText}{" "}
                <span className="text-[14px] font-bold text-slate-500">{config.unit}</span>
              </p>
              <p className="mt-1 text-[11px] text-slate-500">{usdText}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
