"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

interface ComparatorSkeletonProps {
  rows?: number;
}

export default function ComparatorSkeleton({ rows = 10 }: ComparatorSkeletonProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from(".sk-kpi", {
        opacity: 0,
        y: 8,
        duration: 0.32,
        stagger: 0.05,
        ease: "power2.out",
        clearProps: "transform",
      });
      gsap.from(".sk-row", {
        opacity: 0,
        y: 10,
        duration: 0.35,
        stagger: 0.03,
        delay: 0.08,
        ease: "power2.out",
        clearProps: "transform",
      });
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className="space-y-4 animate-pulse"
      aria-busy="true"
      aria-label="Carregant"
    >
      {/* KPI Strip Skeleton */}
      <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2 border-b border-zinc-200 pb-4 dark:border-zinc-800">
        {["w-16", "w-24", "w-24", "w-24"].map((labelW, idx) => (
          <div key={idx} className="sk-kpi space-y-1.5">
            <div className={`h-2.5 ${labelW} rounded bg-zinc-200 dark:bg-zinc-800`} />
            <div className="h-6 w-12 rounded bg-zinc-200 dark:bg-zinc-800" />
          </div>
        ))}
      </div>

      {/* Toolbar Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="h-3.5 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-7 w-28 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
      </div>

      {/* Search & Filter Bar Skeleton */}
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
        <div className="h-8 min-w-[200px] flex-1 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-8 w-36 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-3.5 w-28 rounded bg-zinc-200 dark:bg-zinc-800" />
      </div>

      {/* Table Skeleton */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 text-[11px] uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <th className="px-4 py-2">Producte</th>
              <th className="px-4 py-2">Ref / EAN</th>
              <th className="px-4 py-2 text-right">PrestaShop</th>
              <th className="px-4 py-2 text-right">MediaMarkt</th>
              <th className="px-4 py-2 text-right">Dif.</th>
              <th className="px-4 py-2">Estat</th>
              <th className="px-4 py-2">Font</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {Array.from({ length: rows }).map((_, i) => (
              <tr key={i} className="sk-row">
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-3.5">
                    <div className="h-11 w-11 shrink-0 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
                    <div className="space-y-2 flex-1">
                      <div
                        className="h-3.5 rounded bg-zinc-200 dark:bg-zinc-800"
                        style={{ width: `${55 + ((i * 17) % 35)}%` }}
                      />
                      <div className="h-2.5 w-32 rounded bg-zinc-100 dark:bg-zinc-800/70" />
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="space-y-1.5">
                    <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="h-2.5 w-14 rounded bg-zinc-100 dark:bg-zinc-800/70" />
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="ml-auto space-y-1.5 flex flex-col items-end">
                    <div className="h-3.5 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
                    <div className="h-2.5 w-20 rounded bg-zinc-100 dark:bg-zinc-800/70" />
                  </div>
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="ml-auto h-3.5 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
                </td>
                <td className="px-4 py-3.5 text-right">
                  <div className="ml-auto h-3.5 w-20 rounded bg-zinc-200 dark:bg-zinc-800" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-5 w-24 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-3 w-16 rounded bg-zinc-200 dark:bg-zinc-800" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
