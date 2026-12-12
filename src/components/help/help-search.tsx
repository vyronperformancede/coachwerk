"use client";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { HelpSearchEntry } from "@/content/help";

/** Kleinbuchstaben ohne Akzente (ä→a, ş→s, ı→i), damit „ubung“ auch „Übung“ findet. */
const norm = (s: string) => s.toLocaleLowerCase("de").replaceAll("ı", "i").normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Sucht in Titel, Kurzbeschreibung und Schritten; Treffer im Titel stehen oben. */
export function rankHelp(entries: HelpSearchEntry[], query: string): HelpSearchEntry[] {
  const words = norm(query).split(/\s+/).filter((w) => w.length >= 2);
  if (words.length === 0) return [];
  const scored: { e: HelpSearchEntry; score: number }[] = [];
  for (const e of entries) {
    const title = norm(e.title), summary = norm(e.summary), text = norm(e.text);
    let score = 0;
    for (const w of words) {
      if (title.includes(w)) score += 5;
      else if (summary.includes(w)) score += 3;
      else if (text.includes(w)) score += 1;
      else { score = 0; break; }
    }
    if (score > 0) scored.push({ e, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, 10).map((s) => s.e);
}

export function HelpSearch({ entries, label, placeholder, noResults, resultsLabel, areaTitles }: {
  entries: HelpSearchEntry[];
  label: string;
  placeholder: string;
  noResults: string;
  /** z. B. „{count} Treffer“ */
  resultsLabel: string;
  areaTitles: Record<string, string>;
}) {
  const [q, setQ] = useState("");
  const id = useId();
  const results = useMemo(() => rankHelp(entries, q), [entries, q]);
  const active = q.trim().length >= 2;
  return (
    <div role="search" className="w-full max-w-2xl">
      <label htmlFor={id} className="sr-only">{label}</label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-fg-3" aria-hidden />
        <input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoComplete="off"
          className="h-14 w-full rounded-xl border border-line bg-surface pl-12 pr-4 text-base text-fg placeholder:text-fg-3 focus:border-gold focus:outline-none" />
      </div>
      {active && (
        <div className="mt-3" aria-live="polite">
          {results.length === 0 ? (
            <p className="rounded-xl border border-line bg-surface p-4 text-sm text-fg-2">{noResults}</p>
          ) : (
            <>
              <p className="sr-only">{resultsLabel.replace("{count}", String(results.length))}</p>
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
                {results.map((r) => (
                  <li key={r.href}>
                    <Link href={r.href} className="block px-4 py-3 hover:bg-bg-2">
                      <span className="block font-medium text-fg">{r.title}</span>
                      <span className="mt-0.5 block text-sm text-fg-2">{r.summary}</span>
                      <span className="mt-1 block text-xs uppercase tracking-wider text-gold">{areaTitles[r.area]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}
