"use client";

import { useEffect } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ComparisonItem, HistorySnapshot } from "@/lib/types";

interface ProductDetailModalProps {
  item: ComparisonItem | null;
  history: HistorySnapshot[];
  onClose: () => void;
}

const formatEur = (value: number) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(value);

export default function ProductDetailModal({
  item,
  history,
  onClose,
}: ProductDetailModalProps) {
  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const { product } = item;
  const productKey = product.ean13 || product.reference || product.id;

  const chartData = [...history]
    .reverse()
    .map((snap) => {
      const match = snap.items.find((h) => h.key === productKey);
      if (!match) return null;
      return {
        date: new Date(snap.createdAt).toLocaleString("es-ES", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
        }),
        prestashop: match.prestashopPrice,
        mediamarkt: match.mediamarktPrice,
      };
    })
    .filter(
      (
        row
      ): row is {
        date: string;
        prestashop: number;
        mediamarkt: number | null;
      } => row !== null
    );

  // Ensure the current item is shown if not yet in history
  if (chartData.length === 0) {
    chartData.push({
      date: "Actual",
      prestashop: product.price,
      mediamarkt: item.mediamarktPrice,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
          <div className="flex items-center gap-3 min-w-0">
            {product.image && (
              <img
                src={product.image}
                alt={product.name}
                className="h-12 w-12 shrink-0 rounded-lg border border-zinc-200 bg-white object-contain p-0.5 dark:border-zinc-700"
              />
            )}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {product.name}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                ID: {product.id}
                {product.reference ? ` · Ref: ${product.reference}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="Tancar"
          >
            ✕
          </button>
        </div>

        {/* CSV Details Grid */}
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
          <div className="rounded-lg bg-zinc-50 px-2.5 py-2 dark:bg-zinc-800/60">
            <div className="text-[10px] uppercase text-zinc-500">Categoria</div>
            <div className="truncate font-medium text-zinc-900 dark:text-zinc-100">
              {product.category || "—"}
            </div>
          </div>
          <div className="rounded-lg bg-zinc-50 px-2.5 py-2 dark:bg-zinc-800/60">
            <div className="text-[10px] uppercase text-zinc-500">Estoc</div>
            <div className="font-medium text-zinc-900 dark:text-zinc-100">
              {product.stock ?? "—"}
            </div>
          </div>
          <div className="rounded-lg bg-zinc-50 px-2.5 py-2 dark:bg-zinc-800/60">
            <div className="text-[10px] uppercase text-zinc-500">IVA excl.</div>
            <div className="font-medium text-zinc-900 dark:text-zinc-100">
              {product.priceExclTax !== undefined
                ? formatEur(product.priceExclTax)
                : "—"}
            </div>
          </div>
          <div className="rounded-lg bg-zinc-50 px-2.5 py-2 dark:bg-zinc-800/60">
            <div className="text-[10px] uppercase text-zinc-500">EAN</div>
            <div className="truncate font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {product.ean13 || "—"}
            </div>
          </div>
        </div>

        {/* Competitor Comparison */}
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
          <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="text-[10px] uppercase text-zinc-500">PrestaShop</div>
            <div className="text-base font-bold text-[#0095D9] dark:text-sky-400">
              {formatEur(product.price)}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="text-[10px] uppercase text-zinc-500">MediaMarkt</div>
            <div className="text-base font-bold text-[#B31C63] dark:text-pink-400">
              {item.mediamarktPrice !== null
                ? formatEur(item.mediamarktPrice)
                : "No trobat"}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="text-[10px] uppercase text-zinc-500">PcComponentes</div>
            <div className="text-base font-bold text-[#D99B26] dark:text-amber-400">
              {item.pccomponentesPrice !== null && item.pccomponentesPrice !== undefined
                ? formatEur(item.pccomponentesPrice)
                : "No trobat"}
            </div>
          </div>
          <div className="rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-800">
            <div className="text-[10px] uppercase text-zinc-500">Dif. MM</div>
            <div className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              {item.differenceEur !== null && item.differencePct !== null
                ? `${item.differenceEur > 0 ? "+" : ""}${formatEur(item.differenceEur)}`
                : "—"}
            </div>
            {item.differencePct !== null && (
              <div className="text-[10px] text-zinc-500">
                {item.differencePct > 0 ? "+" : ""}
                {item.differencePct.toFixed(1)}%
              </div>
            )}
          </div>
        </div>

        {item.note && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            <strong>MediaMarkt:</strong> {item.note}
          </div>
        )}

        {item.pccomponentesNote && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
            <span>
              <strong>PcComponentes:</strong> {item.pccomponentesNote}
            </span>
            {item.pccomponentesUrl && (
              <a
                href={item.pccomponentesUrl}
                target="_blank"
                rel="noreferrer"
                className="font-semibold underline hover:opacity-80 whitespace-nowrap"
              >
                Obrir a PcComponentes ↗
              </a>
            )}
          </div>
        )}

        {/* Price History Chart (Recharts) */}
        <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">
              Historial de preu
            </span>
            <span className="text-zinc-500">
              {chartData.length} {chartData.length === 1 ? "registre" : "registres"}
            </span>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${v}€`}
                  width={56}
                />
                <Tooltip
                  formatter={(value) =>
                    typeof value === "number" ? formatEur(value) : "—"
                  }
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="prestashop"
                  name="PrestaShop"
                  stroke="#0095D9"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="mediamarkt"
                  name="MediaMarkt"
                  stroke="#B31C63"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
