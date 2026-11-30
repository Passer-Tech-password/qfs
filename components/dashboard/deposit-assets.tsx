"use client";

import {
  DollarSign,
  Bitcoin,
  Rocket,
  Zap,
  LayoutGrid,
} from "lucide-react";
import {
  useWalletBalances,
  type WalletAsset,
} from "@/lib/hooks/use-wallet-balances";
import type { WalletCurrency } from "@/lib/server/wallet-currency";

type DepositAsset = {
  icon: typeof DollarSign;
  name: string;
  unit: WalletCurrency;
  badge: string;
  card: string;
  iconBg: string;
  iconColor: string;
  badgeTone: string;
  dollarDisplay?: boolean;
};

const depositAssets: DepositAsset[] = [
  {
    icon: DollarSign,
    name: "Tether USD",
    unit: "USDT",
    badge: "USDT",
    card: "bg-emerald-50 border-emerald-100",
    iconBg: "bg-emerald-500",
    iconColor: "text-white",
    badgeTone: "bg-emerald-100 text-emerald-700",
    dollarDisplay: true,
  },
  {
    icon: Bitcoin,
    name: "Bitcoin",
    unit: "BTC",
    badge: "BTC",
    card: "bg-amber-50 border-amber-100",
    iconBg: "bg-amber-500",
    iconColor: "text-white",
    badgeTone: "bg-amber-100 text-amber-700",
  },
  {
    icon: Rocket,
    name: "Stellar",
    unit: "XLM",
    badge: "XLM",
    card: "bg-violet-50 border-violet-100",
    iconBg: "bg-violet-500",
    iconColor: "text-white",
    badgeTone: "bg-violet-100 text-violet-700",
  },
  {
    icon: Zap,
    name: "XRP",
    unit: "XRP",
    badge: "XRP",
    card: "bg-sky-50 border-sky-100",
    iconBg: "bg-sky-500",
    iconColor: "text-white",
    badgeTone: "bg-sky-100 text-sky-700",
  },
];

function formatUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

export function DepositAssets({
  onSelectAsset,
}: {
  onSelectAsset: (symbol: string) => void;
}) {
  const { assets, loading } = useWalletBalances();
  const byCurrency = new Map<string, WalletAsset>(
    assets.map((asset) => [asset.currency, asset]),
  );

  return (
    <section className="mt-1">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="text-[18px] font-bold text-slate-900">Available Balances</h2>
        </div>
        <p className="text-[12px] font-medium text-slate-400">All Supported Currencies</p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {depositAssets.map((config) => {
          const Icon = config.icon;
          const asset = byCurrency.get(config.unit);
          const amountText = loading
            ? "—"
            : config.dollarDisplay
              ? asset?.usdValue !== null && asset?.usdValue !== undefined
                ? formatUsd(asset.usdValue)
                : "$0.00"
              : (asset?.amount ?? "0");

          return (
            <div
              key={config.unit}
              className={`relative flex flex-col rounded-2xl border p-4 ${config.card}`}
            >
              <div className="flex items-start justify-between">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${config.iconBg}`}
                >
                  <Icon size={20} className={config.iconColor} />
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${config.badgeTone}`}
                >
                  {config.badge}
                </span>
              </div>

              <p className="mt-3 text-[12.5px] font-semibold text-slate-600">
                {config.name} Balance
              </p>
              <p className="mt-0.5 text-[22px] font-black tracking-tight text-slate-900">
                {amountText}{" "}
                <span className="text-[13px] font-bold text-slate-500">{config.unit}</span>
              </p>

              <div className="mt-3 flex items-center justify-between border-t border-black/5 pt-2.5">
                <button
                  type="button"
                  onClick={() => onSelectAsset(config.unit)}
                  aria-label={`Deposit ${config.name}`}
                  className="text-[12px] font-semibold text-indigo-600 hover:text-indigo-700 focus-visible:outline-indigo-600"
                >
                  Click to Deposit
                </button>
                <LayoutGrid size={15} className="text-slate-400" />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
