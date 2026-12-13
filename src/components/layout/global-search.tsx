"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, X, Users, UserPlus, Dumbbell, ListChecks, Salad, CookingPot, MessageCircle, CornerDownLeft, LayoutDashboard } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDateTime } from "@/i18n/format";
import { Avatar } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { SEARCH_MAX, SEARCH_MIN, type SearchGroup, type SearchHit } from "@/lib/search";
import type { NavItem } from "./nav-config";

type Row = { first?: boolean; key: string; group: SearchGroup | "pages"; title: string; subtitle?: string | null; href: string; avatar?: string | null; badge?: SearchHit["badge"]; at?: string | null };

const groupIcon = { pages: LayoutDashboard, clients: Users, leads: UserPlus, programs: Dumbbell, exercises: ListChecks, nutritionPlans: Salad, recipes: CookingPot, messages: MessageCircle } as const;
const ORDER: (SearchGroup | "pages")[] = ["pages", "clients", "leads", "programs", "exercises", "nutritionPlans", "recipes", "messages"];

const openSearch = () => window.dispatchEvent(new Event("cw:open-search"));

/** Knopf zum Öffnen der Suche (Seitenleiste bzw. Symbol in der mobilen Kopfzeile). */
export function SearchButton({ variant, onOpen }: { variant: "sidebar" | "icon"; onOpen?: () => void }) {
  const { t } = useT();
  const click = () => { onOpen?.(); openSearch(); };
  return variant === "sidebar" ? (
    <button type="button" onClick={click} data-tour="search" data-testid="search-open"
      className="mt-3 flex min-h-11 w-full items-center gap-2 rounded-lg border border-line bg-surface px-3 text-left text-sm text-fg-3 hover:border-gold/60 hover:text-fg-2">
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{t("workspace.search.open")}</span>
      <kbd className="hidden rounded border border-line px-1.5 text-[10px] font-medium text-fg-3 lg:inline">{t("workspace.search.shortcut")}</kbd>
    </button>
  ) : (
    <button type="button" onClick={click} data-tour="search" data-testid="search-open-mobile"
      className="flex size-11 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg">
      <Search className="size-5" aria-hidden />
      <span className="sr-only">{t("workspace.search.open")}</span>
    </button>
  );
}

/** Einmal je Portal gerendert: Tastenkürzel (Strg/⌘ + K) und Suchdialog; Treffer liefert /api/search (RLS). */
export function GlobalSearch({ items, area }: { items: NavItem[]; area: "coach" | "client" }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); }
    };
    const onOpen = () => setOpen(true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("cw:open-search", onOpen);
    return () => { document.removeEventListener("keydown", onKey); window.removeEventListener("cw:open-search", onOpen); };
  }, []);
  return open ? <SearchDialog items={items} area={area} onClose={() => setOpen(false)} /> : null;
}

function SearchDialog({ items, area, onClose }: { items: NavItem[]; area: "coach" | "client"; onClose: () => void }) {
  const { t, locale } = useT();
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    input.current?.focus();
  }, []);

  // Anfragen entprellen; veraltete Antworten verwerfen
  useEffect(() => {
    const term = q.trim();
    if (term.length < SEARCH_MIN) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setState("loading");
      try {
        const res = await fetch(`/api/search?area=${area}&q=${encodeURIComponent(term)}`, { signal: ctrl.signal, credentials: "same-origin" });
        const body = (await res.json()) as { hits?: SearchHit[] };
        if (!res.ok) throw new Error("search");
        setHits(body.hits ?? []);
        setState("done");
        setActive(0);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState("error");
      }
    }, 220);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [q, area]);

  const rows = useMemo<Row[]>(() => {
    const term = q.trim().toLowerCase();
    const pages: Row[] = term.length < 1 ? [] : items
      .filter((i) => !i.locked && t(i.label).toLowerCase().includes(term))
      .slice(0, 5)
      .map((i) => ({ key: `p:${i.href}`, group: "pages", title: t(i.label), href: i.href }));
    const found: Row[] = hits.map((h) => ({ key: `${h.group}:${h.id}`, ...h }));
    const sorted = [...pages, ...found].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
    return sorted.map((r, i) => ({ ...r, first: i === 0 || sorted[i - 1].group !== r.group }));
  }, [q, hits, items, t]);

  const go = useCallback((row: Row) => {
    ref.current?.close();
    router.push(row.href);
  }, [router]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(rows.length - 1, a + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === "Enter" && rows[active]) { e.preventDefault(); go(rows[active]); }
    // Suchfelder leeren bei Escape nur den Text – der Dialog soll sich trotzdem schließen
    else if (e.key === "Escape") { e.preventDefault(); ref.current?.close(); }
  };
  useEffect(() => {
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  const term = q.trim();
  return (
    <dialog ref={ref} onClose={onClose} aria-label={t("workspace.search.label")} data-testid="search-dialog"
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      className="mx-auto mt-[max(1rem,env(safe-area-inset-top))] mb-auto w-[min(640px,calc(100vw-1.5rem))] max-w-full overflow-hidden rounded-xl border border-line bg-bg-2 p-0 text-fg backdrop:bg-black/70 sm:mt-[12vh]">
      <div className="flex items-center gap-2 border-b border-line px-3 focus-within:border-gold/60">
        <Search className="size-5 shrink-0 text-fg-3" aria-hidden />
        <input ref={input} type="search" value={q} maxLength={SEARCH_MAX} onChange={(e) => {
            setQ(e.target.value);
            if (e.target.value.trim().length < SEARCH_MIN) { setHits([]); setState("idle"); }
          }} onKeyDown={onKeyDown}
          role="combobox" aria-expanded={rows.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={rows[active] ? `${listId}-${active}` : undefined}
          aria-label={t("workspace.search.label")} placeholder={t(area === "coach" ? "workspace.search.placeholder" : "workspace.search.placeholderClient")}
          style={{ outline: "none" }} className="h-14 min-w-0 flex-1 bg-transparent text-base placeholder:text-fg-3 [&::-webkit-search-cancel-button]:hidden" data-testid="search-input" />
        <button type="button" onClick={() => ref.current?.close()} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface hover:text-fg" aria-label={t("common.close")}>
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="max-h-[min(60vh,520px)] overflow-y-auto overflow-x-hidden p-2">
        {rows.length > 0 ? (
          <ul id={listId} role="listbox" aria-label={t("workspace.search.results")} data-testid="search-results">
            {rows.map((row, i) => {
              const Icon = groupIcon[row.group];
              const header = row.first ? t(`workspace.search.groups.${row.group}`) : null;
              return (
                <li key={row.key} role="presentation">
                  {header && <p className="px-2 pb-1 pt-3 text-[11px] font-medium uppercase tracking-wider text-fg-3 first:pt-1" role="presentation">{header}</p>}
                  <a id={`${listId}-${i}`} role="option" aria-selected={i === active} href={row.href} data-group={row.group}
                    onClick={(e) => { e.preventDefault(); go(row); }} onMouseMove={() => setActive(i)}
                    className={cn("flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 text-sm", i === active ? "bg-surface-2 text-fg" : "text-fg-2")}>
                    {row.group === "clients" ? <Avatar name={row.title} src={row.avatar} size={28} /> : (
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line text-fg-3"><Icon className="size-3.5" aria-hidden /></span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-fg">{row.title}</span>
                      {(row.subtitle || row.at) && (
                        <span className="block truncate text-xs text-fg-3">{row.at ? formatDateTime(row.at, locale) : row.subtitle}</span>
                      )}
                    </span>
                    {row.badge && <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] text-fg-3">{t(`workspace.search.badges.${row.badge}`)}</span>}
                    {i === active && <CornerDownLeft className="hidden size-4 shrink-0 text-fg-3 sm:block" aria-hidden />}
                  </a>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-2 py-6 text-center text-sm text-fg-2" role="status">
            {term.length < SEARCH_MIN ? t("workspace.search.minChars", { count: SEARCH_MIN })
              : state === "error" ? t("workspace.search.error")
              : state === "loading" || state === "idle" ? t("common.loading")
              : t("workspace.search.empty", { q: term })}
          </p>
        )}
        {rows.length > 0 && state === "loading" && <p className="px-2 pt-2 text-xs text-fg-3" role="status">{t("common.loading")}</p>}
      </div>
      <p className="hidden border-t border-line px-4 py-2 text-xs text-fg-3 sm:block">{t("workspace.search.keysHint")}</p>
    </dialog>
  );
}
