"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * Umschalter Monatlich/Jährlich für die Preisseite. Die Preise werden serverseitig für beide Intervalle gerendert;
 * der Umschalter setzt nur `data-interval` am Container (Tailwind: `group-data-[interval=year]:…`).
 * Ohne JavaScript bleibt die Monatsansicht sichtbar.
 */
export function IntervalSwitch({ labels, children }: { labels: { group: string; month: string; year: string; yearHint?: string }; children: ReactNode }) {
  const [interval, setInterval] = useState<"month" | "year">("month");
  const opt = (iv: "month" | "year", label: string, hint?: string) => (
    <button
      type="button"
      aria-pressed={interval === iv}
      onClick={() => setInterval(iv)}
      data-interval-option={iv}
      className={cn(
        "rounded-full px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-gold",
        interval === iv ? "bg-gold text-on-gold" : "text-fg-2 hover:text-fg",
      )}
    >
      {label}
      {hint && <span className={cn("ml-1.5 text-xs", interval === iv ? "text-on-gold/70" : "text-gold")}>{hint}</span>}
    </button>
  );
  return (
    <div className="group space-y-6" data-interval={interval}>
      <div role="group" aria-label={labels.group} className="inline-flex rounded-full border border-line bg-surface p-1">
        {opt("month", labels.month)}
        {opt("year", labels.year, labels.yearHint)}
      </div>
      {children}
    </div>
  );
}
