"use client";
import { useState, useTransition, type DragEvent } from "react";
import { ChevronDown, ChevronUp, GripVertical, LayoutDashboard, Lock } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { navIcons } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-message";
import { cn } from "@/components/ui/cn";
import { initialState, type ActionState } from "@/lib/action-state";
import { moveItem } from "@/lib/nav-order";
import { saveNavOrderAction } from "./actions";

export interface NavOrderEntry { href: string; label: MessageKey; icon: string; locked: boolean }

/**
 * Persönliche Menü-Reihenfolge: Ziehen (Maus) oder Pfeil-Buttons (Touch, Tastatur, Screenreader).
 * Gespeichert wird nur die Reihenfolge der Pfade; Sichtbarkeit bestimmt weiterhin der Server.
 */
export function NavOrderForm({ items, defaults }: { items: NavOrderEntry[]; defaults: NavOrderEntry[] }) {
  const { t } = useT();
  const [list, setList] = useState(items);
  const [saved, setSaved] = useState(items);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const [state, setState] = useState<ActionState>(initialState);
  const [busy, setBusy] = useState<"save" | "reset" | null>(null);
  const [, startTransition] = useTransition();
  const same = (a: NavOrderEntry[], b: NavOrderEntry[]) => a.length === b.length && a.every((x, i) => x.href === b[i].href);
  const dirty = !same(list, saved);
  const isDefault = same(list, defaults) && same(saved, defaults);

  const move = (from: number, to: number, focus?: "up" | "down") => {
    if (to < 0 || to >= list.length || from === to) return;
    const next = moveItem(list, from, to);
    setList(next);
    setAnnounce(t("settings.navOrder.moved", { item: t(list[from].label), pos: to + 1, total: list.length }));
    // Fokus folgt dem verschobenen Eintrag (Tastaturbedienung)
    if (focus) setTimeout(() => document.getElementById(`nav-order-${focus}-${to}`)?.focus(), 0);
  };

  // Speichern/Zurücksetzen explizit (ohne Formular-Submitter), Zustand erst nach Serverantwort übernehmen
  const submit = (reset: boolean) => {
    const order = reset ? defaults : list;
    const fd = new FormData();
    if (reset) fd.set("reset", "1");
    else order.forEach((x) => fd.append("item", x.href));
    setBusy(reset ? "reset" : "save");
    setState(initialState);
    startTransition(async () => {
      const res = await saveNavOrderAction(initialState, fd);
      startTransition(() => {
        if (res.ok) { setList(order); setSaved(order); }
        setState(res);
        setBusy(null);
      });
    });
  };

  const onDrop = (e: DragEvent, to: number) => {
    e.preventDefault();
    if (drag !== null) move(drag, to);
    setDrag(null);
    setOver(null);
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2">{t("settings.navOrder.hint")}</p>
      <p className="sr-only" aria-live="polite">{announce}</p>
      <ol className="space-y-1" data-testid="nav-order">
        {list.map((item, i) => {
          const Icon = navIcons[item.icon as keyof typeof navIcons] ?? LayoutDashboard;
          const label = t(item.label);
          return (
            <li key={item.href} draggable data-href={item.href}
              onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", item.href); }}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over !== i) setOver(i); }}
              onDragLeave={() => setOver((o) => (o === i ? null : o))}
              onDrop={(e) => onDrop(e, i)}
              onDragEnd={() => { setDrag(null); setOver(null); }}
              className={cn(
                "flex min-h-12 items-center gap-2 rounded-lg border bg-bg-2 pl-2 pr-1 text-sm transition-colors",
                over === i && drag !== null && drag !== i ? "border-gold" : "border-line",
                drag === i && "opacity-50",
              )}>
              <GripVertical className="hidden size-4 shrink-0 cursor-grab text-fg-3 sm:block" aria-hidden />
              <span className="w-6 shrink-0 text-right text-xs tabular-nums text-fg-3">{i + 1}</span>
              <Icon className={cn("size-[18px] shrink-0", item.locked ? "text-fg-3" : "text-gold")} aria-hidden />
              <span className={cn("min-w-0 flex-1 truncate", item.locked && "text-fg-3")}>{label}</span>
              {item.locked && (
                <span className="flex shrink-0 items-center gap-1 text-xs text-fg-3">
                  <Lock className="size-3 text-gold" aria-hidden /><span className="hidden sm:inline">{t("settings.navOrder.locked")}</span>
                </span>
              )}
              <button type="button" id={`nav-order-up-${i}`} onClick={() => move(i, i - 1, "up")} disabled={i === 0}
                aria-label={t("settings.navOrder.moveUp", { item: label })}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg disabled:opacity-30">
                <ChevronUp className="size-5" aria-hidden />
              </button>
              <button type="button" id={`nav-order-down-${i}`} onClick={() => move(i, i + 1, "down")} disabled={i === list.length - 1}
                aria-label={t("settings.navOrder.moveDown", { item: label })}
                className="flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg disabled:opacity-30">
                <ChevronDown className="size-5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
      <FormError error={state.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => submit(false)} loading={busy === "save"} disabled={!dirty || busy !== null}>{t("common.save")}</Button>
        {!isDefault && (
          <Button variant="secondary" onClick={() => submit(true)} loading={busy === "reset"} disabled={busy !== null}>
            {t("settings.navOrder.reset")}
          </Button>
        )}
        {dirty ? <span className="text-xs text-gold">{t("settings.navOrder.unsaved")}</span>
          : state.ok && <span role="status" className="text-sm text-success">✓ {t((state.message ?? "common.savedSuccess") as MessageKey)}</span>}
      </div>
    </div>
  );
}
