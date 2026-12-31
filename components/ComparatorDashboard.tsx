"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { Lottie } from "lottie-react";
import uploadAnimation from "@/public/upload-lottie.json";
import { exportComparisonCsv, parseProductsFile } from "@/lib/csv";
import type {
  ComparisonItem,
  ComparisonResponse,
  HistorySnapshot,
  PrestaShopProduct,
  PriceStatus,
} from "@/lib/types";
import ProductDetailModal from "./ProductDetailModal";
import ComparatorSkeleton from "./ComparatorSkeleton";

const HISTORY_STORAGE_KEY = "prestashop_mm_history_v1";

const formatEur = (value: number) =>
  new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(value);

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function ComparatorDashboard() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dropzoneRef = useRef<HTMLElement | null>(null);
  const [products, setProducts] = useState<PrestaShopProduct[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ComparisonResponse | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PriceStatus>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedItem, setSelectedItem] = useState<ComparisonItem | null>(null);
  const [history, setHistory] = useState<HistorySnapshot[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as HistorySnapshot[];
        queueMicrotask(() => setHistory(parsed));
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  // GSAP entrance animation for the file dropzone
  useEffect(() => {
    if (!dropzoneRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(dropzoneRef.current, {
        opacity: 0,
        y: -10,
        duration: 0.45,
        ease: "power2.out",
        clearProps: "transform",
      });
    });
    return () => ctx.revert();
  }, []);

  // GSAP spring feedback when dragging a file over the dropzone
  useEffect(() => {
    if (!dropzoneRef.current) return;
    gsap.to(dropzoneRef.current, {
      scale: isDragging ? 1.012 : 1,
      duration: 0.22,
      ease: isDragging ? "back.out(2)" : "power2.out",
    });
  }, [isDragging]);

  const saveSnapshot = (data: ComparisonResponse, label: string) => {
    const snap: HistorySnapshot = {
      id: `${Date.now()}`,
      createdAt: data.checkedAt,
      label,
      summary: data.summary,
      items: data.items.map((item) => ({
        key: item.product.ean13 || item.product.reference || item.product.id,
        name: item.product.name,
        prestashopPrice: item.product.price,
        mediamarktPrice: item.mediamarktPrice,
        status: item.status,
      })),
    };
    setHistory((prev) => {
      const next = [snap, ...prev].slice(0, 15);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  const runComparison = async (
    itemsToCompare: PrestaShopProduct[],
    label: string
  ) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ products: itemsToCompare }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "No s'ha pogut completar la comparativa.");
      }

      setResult(data as ComparisonResponse);
      saveSnapshot(data as ComparisonResponse, label);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Error inesperat en comparar."
      );
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(products.length / pageSize));

  const runPageComparison = async (
    allProducts: PrestaShopProduct[],
    page: number,
    size: number,
    label: string
  ) => {
    const start = (page - 1) * size;
    const slice = allProducts.slice(start, start + size);
    if (slice.length === 0) return;
    await runComparison(slice, `${label} (pág. ${page})`);
  };

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const text = await file.text();
      const parsed = parseProductsFile(text, file.name);
      if (parsed.length === 0) {
        setError(
          "No s'han detectat productes vàlids. Comprova les columnes del CSV."
        );
        return;
      }
      setProducts(parsed);
      setSourceLabel(file.name);
      setCurrentPage(1);
      await runPageComparison(parsed, 1, pageSize, file.name);
    } catch {
      setError("No s'ha pogut llegir el fitxer. Comprova que sigui un CSV o JSON vàlid.");
    }
  };

  const handlePageChange = async (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages || loading) return;
    setCurrentPage(nextPage);
    await runPageComparison(products, nextPage, pageSize, sourceLabel || "CSV");
  };

  const handlePageSizeChange = async (nextSize: number) => {
    setPageSize(nextSize);
    setCurrentPage(1);
    if (products.length > 0) {
      await runPageComparison(products, 1, nextSize, sourceLabel || "CSV");
    }
  };

  const handleExportCsv = () => {
    if (!result) return;
    triggerDownload(
      exportComparisonCsv(filteredItems),
      `comparativa_mediamarkt_${new Date().toISOString().slice(0, 10)}.csv`,
      "text/csv;charset=utf-8;"
    );
  };

  const matchesQuery = (product: PrestaShopProduct, rawQuery: string): boolean => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return true;
    const qNorm = q.replace(",", ".");
    const priceStr = product.price.toFixed(2);
    const priceExclStr =
      product.priceExclTax !== undefined ? product.priceExclTax.toFixed(2) : "";
    return (
      product.name.toLowerCase().includes(q) ||
      product.id.toLowerCase().includes(q) ||
      (product.reference ?? "").toLowerCase().includes(q) ||
      (product.ean13 ?? "").toLowerCase().includes(q) ||
      (product.category ?? "").toLowerCase().includes(q) ||
      priceStr.includes(qNorm) ||
      priceStr.replace(".", ",").includes(q) ||
      (priceExclStr !== "" &&
        (priceExclStr.includes(qNorm) ||
          priceExclStr.replace(".", ",").includes(q)))
    );
  };

  const categories = Array.from(
    new Set(
      products
        .map((p) => p.category?.trim())
        .filter((c): c is string => Boolean(c))
    )
  ).sort((a, b) => a.localeCompare(b, "ca"));

  const hasSearch = searchQuery.trim().length > 0 || categoryFilter !== "all";

  const globalMatches: ComparisonItem[] = hasSearch
    ? products
        .filter(
          (p) =>
            (categoryFilter === "all" || p.category === categoryFilter) &&
            matchesQuery(p, searchQuery)
        )
        .slice(0, 200)
        .map((p) => {
          const existing = result?.items.find((i) => i.product.id === p.id);
          if (existing) return existing;
          const query = p.ean13 || p.name;
          return {
            product: p,
            mediamarktPrice: null,
            mediamarktUrl: `https://www.mediamarkt.es/es/search.html?query=${encodeURIComponent(query)}`,
            differenceEur: null,
            differencePct: null,
            status: "not_found" as PriceStatus,
            source: "not_found" as const,
          };
        })
    : (result?.items ?? []);

  const filteredItems: ComparisonItem[] = globalMatches.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    return true;
  });

  const statusBadge = (status: PriceStatus) => {
    switch (status) {
      case "cheaper":
        return (
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Més barat que MM
          </span>
        );
      case "more_expensive":
        return (
          <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
            Més car que MM
          </span>
        );
      case "equal":
        return (
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            Mateix preu
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            No trobat
          </span>
        );
    }
  };

  return (
    <div className="w-full px-4 py-5 sm:px-6 lg:px-8">
      {/* Compact Header */}
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="flex items-center gap-3">
          <img
            src="/logo-zb.jpg"
            alt="Zona Blava Informàtica"
            className="h-9 w-auto rounded bg-white object-contain px-1"
          />
          <h1 className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Zona Blava Informàtica
          </h1>
        </div>
      </header>

      {/* Upload Zone (click or drag & drop) */}
      <section
        ref={dropzoneRef}
        role="button"
        tabIndex={0}
        onClick={() => fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        className={`mb-5 flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed px-5 py-4 transition ${
          isDragging
            ? "border-[#0095D9] bg-sky-50/70 dark:bg-sky-950/30"
            : "border-zinc-300 hover:border-[#0095D9] dark:border-zinc-600 dark:hover:border-[#0095D9]"
        }`}
      >
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
              e.target.value = "";
            }}
          />
          <div className={`h-8 w-8 shrink-0 transition-transform ${isDragging ? "scale-125" : ""}`}>
            <Lottie src={uploadAnimation} className="h-8 w-8" loop={isDragging} autoplay={isDragging} />
          </div>
          <span className="text-xs font-medium text-zinc-800 dark:text-zinc-100">
            {isDragging
              ? "Deixa anar el fitxer aquí"
              : "Arrossega el teu CSV/JSON aquí o fes clic per seleccionar-lo"}
          </span>
          {sourceLabel && (
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              · <strong>{sourceLabel}</strong> ({products.length})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {products.length > 0 && (
            <button
              type="button"
              disabled={loading}
              onClick={(e) => {
                e.stopPropagation();
                if (hasSearch && globalMatches.length > 0) {
                  void runComparison(
                    globalMatches.map((m) => m.product),
                    `Cerca: ${searchQuery.trim()}`
                  );
                } else {
                  void runPageComparison(
                    products,
                    currentPage,
                    pageSize,
                    sourceLabel || "Recàrrega"
                  );
                }
              }}
              className="rounded-lg bg-zinc-900 px-3 py-1.5 font-medium text-white transition hover:bg-zinc-700 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
            >
              {loading
                ? "Cercant..."
                : hasSearch
                  ? `Comparar trobats (${globalMatches.length})`
                  : "Recarregar"}
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && <ComparatorSkeleton rows={10} />}

      {/* Results */}
      {!loading && result && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {filteredItems.length} productes
            </span>
            <button
              type="button"
              onClick={handleExportCsv}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Exportar CSV ({filteredItems.length})
            </button>
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && hasSearch && globalMatches.length > 0 && !loading) {
                    void runComparison(
                      globalMatches.map((m) => m.product),
                      `Cerca: ${searchQuery.trim()}`
                    );
                  }
                }}
                placeholder="Cercar per nom, preu, ref, EAN, categoria..."
                className="min-w-[200px] flex-1 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#0095D9] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              />
              {hasSearch && globalMatches.length > 0 && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    void runComparison(
                      globalMatches.map((m) => m.product),
                      `Cerca: ${searchQuery.trim()}`
                    )
                  }
                  className="rounded-lg bg-[#0095D9] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-600 disabled:opacity-60 whitespace-nowrap"
                >
                  {loading ? "Cercant..." : `Comparar (${globalMatches.length})`}
                </button>
              )}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="max-w-[200px] rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-[#0095D9] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="all">Totes les categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as "all" | PriceStatus)
                }
                className="rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-800 outline-none focus:border-[#0095D9] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                <option value="all">Tots ({result.summary.total})</option>
                <option value="more_expensive">Més cars que MM ({result.summary.moreExpensive})</option>
                <option value="cheaper">Més barats que MM ({result.summary.cheaper})</option>
                <option value="equal">Mateix preu ({result.summary.equal})</option>
                <option value="not_found">No trobats ({result.summary.notFound})</option>
              </select>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                Mostrant <strong>{filteredItems.length}</strong> de {result.summary.total}
              </span>
            </div>

            {/* Pagination bar (top) */}
            {products.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                <div className="flex items-center gap-2">
                  <span>Per pàgina:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => void handlePageSizeChange(Number(e.target.value))}
                    disabled={loading}
                    className="rounded-md border border-zinc-300 bg-zinc-50 px-2 py-1 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                  <span>
                    {(currentPage - 1) * pageSize + 1}–
                    {Math.min(currentPage * pageSize, products.length)} de{" "}
                    <strong>{products.length}</strong> productes
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1 || loading}
                    onClick={() => void handlePageChange(currentPage - 1)}
                    className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    ← Anterior
                  </button>
                  <span className="px-2">
                    Pàg. <strong>{currentPage}</strong> / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages || loading}
                    onClick={() => void handlePageChange(currentPage + 1)}
                    className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Següent →
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-200 text-[11px] uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                    <th className="px-4 py-2">Producte</th>
                    <th className="px-4 py-2">Ref / EAN</th>
                    <th className="px-4 py-2 text-right">PrestaShop</th>
                    <th className="px-4 py-2 text-right">MediaMarkt</th>
                    <th className="px-4 py-2 text-right">PcComponentes</th>
                    <th className="px-4 py-2 text-right">Dif. MM</th>
                    <th className="px-4 py-2">Estat</th>
                    <th className="px-4 py-2">Font</th>
                  </tr>
                </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {filteredItems.map((item) => (
                      <tr
                        key={`${item.product.id}-${item.product.ean13 ?? ""}`}
                        onClick={() => setSelectedItem(item)}
                        className="cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
                      >
                        <td className="px-4 py-3.5 font-medium text-zinc-900 dark:text-zinc-100">
                          <div className="flex items-center gap-3.5">
                            {item.product.image ? (
                              <img
                                src={item.product.image}
                                alt={item.product.name}
                                className="h-11 w-11 shrink-0 rounded-lg bg-white object-contain p-0.5 ring-1 ring-zinc-200 dark:ring-zinc-700"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-[10px] text-zinc-400 dark:bg-zinc-800">
                                —
                              </div>
                            )}
                            <div className="min-w-0">
                              <div
                                className="max-w-xs truncate text-[13px] font-semibold sm:max-w-lg lg:max-w-2xl"
                                title={item.product.name}
                              >
                                {item.product.name}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                                {item.product.category && <span>{item.product.category}</span>}
                                {item.product.stock !== undefined && (
                                  <span>· Estoc: {item.product.stock}</span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          <div>{item.product.ean13 || "—"}</div>
                          <div className="mt-0.5 opacity-75">{item.product.reference || ""}</div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                          <div>{formatEur(item.product.price)}</div>
                          {item.product.priceExclTax !== undefined && (
                            <div className="mt-0.5 text-[10px] font-normal text-zinc-500 dark:text-zinc-400">
                              {formatEur(item.product.priceExclTax)} sense IVA
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                          {item.mediamarktPrice !== null ? (
                            formatEur(item.mediamarktPrice)
                          ) : (
                            <span className="text-[11px] font-normal text-amber-700 dark:text-amber-400">
                              No trobat
                            </span>
                          )}
                        </td>
                        <td
                          className="px-4 py-3.5 text-right font-semibold tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap"
                          title={item.pccomponentesNote}
                        >
                          {item.pccomponentesPrice !== null && item.pccomponentesPrice !== undefined ? (
                            formatEur(item.pccomponentesPrice)
                          ) : (
                            <span className="text-[11px] font-normal text-zinc-400 dark:text-zinc-500">
                              No trobat
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right tabular-nums whitespace-nowrap">
                          {item.differenceEur !== null &&
                          item.differencePct !== null ? (
                            <span
                              className={`font-semibold ${
                                item.differenceEur > 0
                                  ? "text-rose-600 dark:text-rose-400"
                                  : item.differenceEur < 0
                                    ? "text-emerald-600 dark:text-emerald-400"
                                    : "text-zinc-500"
                              }`}
                            >
                              {item.differenceEur > 0 ? "+" : ""}
                              {formatEur(item.differenceEur)} (
                              {item.differencePct > 0 ? "+" : ""}
                              {item.differencePct.toFixed(1)}%)
                            </span>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {statusBadge(item.status)}
                        </td>
                        <td
                          className="px-3 py-2 text-[11px] text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                          title={item.note}
                        >
                          {item.source === "live" ? "En directe" : "No trobat"}
                        </td>
                      </tr>
                    ))}
                    {filteredItems.length === 0 && (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-3 py-6 text-center text-xs text-zinc-500 dark:text-zinc-400"
                        >
                          Sense resultats.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

            {/* Pagination bar (bottom) */}
            {products.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 px-3 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
                <div className="flex items-center gap-2">
                  <span>Per pàgina:</span>
                  <select
                    value={pageSize}
                    onChange={(e) => void handlePageSizeChange(Number(e.target.value))}
                    disabled={loading}
                    className="rounded-md border border-zinc-300 bg-zinc-50 px-2 py-1 text-xs text-zinc-800 outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  >
                    <option value={10}>10</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                  <span>
                    {(currentPage - 1) * pageSize + 1}–
                    {Math.min(currentPage * pageSize, products.length)} de{" "}
                    <strong>{products.length}</strong> productes
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1 || loading}
                    onClick={() => void handlePageChange(currentPage - 1)}
                    className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    ← Anterior
                  </button>
                  <span className="px-2">
                    Pàg. <strong>{currentPage}</strong> / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages || loading}
                    onClick={() => void handlePageChange(currentPage + 1)}
                    className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Següent →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ProductDetailModal
        item={selectedItem}
        history={history}
        onClose={() => setSelectedItem(null)}
      />
    </div>
  );
}
