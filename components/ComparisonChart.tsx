"use client";

import type { ComparisonItem, HistorySnapshot } from "@/lib/types";

interface ComparisonChartProps {
  items: ComparisonItem[];
  history: HistorySnapshot[];
  onClearHistory: () => void;
}

const formatEur = (value: number) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(value);

export default function ComparisonChart({
  items,
  history,
  onClearHistory,
}: ComparisonChartProps) {
  const comparable = items
    .filter((i) => i.mediamarktPrice !== null)
    .slice(0, 12);

  const maxPrice = comparable.reduce(
    (max, item) =>
      Math.max(max, item.product.price, item.mediamarktPrice ?? 0),
    1
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Comparativa visual de precios
            </h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Primeros {comparable.length} productos con coincidencia en MediaMarkt
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-zinc-600 dark:text-zinc-300">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
              Tu PrestaShop
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
              MediaMarkt
            </span>
          </div>
        </div>

        {comparable.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No hay productos con precio de MediaMarkt para graficar.
          </p>
        ) : (
          <div className="space-y-4">
            {comparable.map((item) => {
              const psPct = Math.max(
                2,
                (item.product.price / maxPrice) * 100
              );
              const mmPct = Math.max(
                2,
                ((item.mediamarktPrice ?? 0) / maxPrice) * 100
              );
              const diff = item.differencePct ?? 0;

              return (
                <div key={`${item.product.id}-${item.product.ean13 ?? ""}`} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                      {item.product.name}
                    </span>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        diff > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : diff < 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-zinc-500"
                      }`}
                    >
                      {diff > 0 ? `+${diff.toFixed(1)}%` : `${diff.toFixed(1)}%`}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                          style={{ width: `${psPct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {formatEur(item.product.price)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-rose-500 transition-all duration-500"
                          style={{ width: `${mmPct}%` }}
                        />
                      </div>
                      <span className="w-20 text-right text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {formatEur(item.mediamarktPrice ?? 0)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              Historial de comparativas
            </h3>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Guardado automáticamente en tu navegador (localStorage)
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Limpiar historial
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Aún no hay registros guardados. Ejecuta una comparativa para empezar tu historial.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="pb-2 pr-4">Fecha</th>
                  <th className="pb-2 pr-4">Origen</th>
                  <th className="pb-2 pr-4 text-right">Productos</th>
                  <th className="pb-2 pr-4 text-right">Más baratos</th>
                  <th className="pb-2 pr-4 text-right">Más caros</th>
                  <th className="pb-2 text-right">Dif. media</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {history.map((snap) => (
                  <tr key={snap.id} className="text-zinc-700 dark:text-zinc-300">
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      {new Date(snap.createdAt).toLocaleString("es-ES")}
                    </td>
                    <td className="py-2.5 pr-4">{snap.label}</td>
                    <td className="py-2.5 pr-4 text-right">{snap.summary.total}</td>
                    <td className="py-2.5 pr-4 text-right font-medium text-emerald-600 dark:text-emerald-400">
                      {snap.summary.cheaper}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-medium text-rose-600 dark:text-rose-400">
                      {snap.summary.moreExpensive}
                    </td>
                    <td className="py-2.5 text-right font-medium">
                      {snap.summary.avgDifferencePct !== null
                        ? `${snap.summary.avgDifferencePct > 0 ? "+" : ""}${snap.summary.avgDifferencePct.toFixed(1)}%`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
