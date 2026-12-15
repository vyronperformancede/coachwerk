"use client";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { TOUR_STEPS, type TourKind } from "@/lib/tour";
import type { MessageKey } from "@/i18n/translate";
import { markTourSeenAction } from "@/app/workspace-actions";

const PAD = 6;
const GAP = 12;
const MARGIN = 12;

/** Erstes sichtbares Element mit passendem data-tour-Attribut (Desktop und Smartphone haben teils eigene Elemente). */
function findTarget(name: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
}

export const startTour = () => window.dispatchEvent(new Event("cw:start-tour"));

/**
 * Kurze Einführungstour: hebt nacheinander Menü, Suche, Benachrichtigungen, Hilfe und die Startliste hervor.
 * Startet einmalig automatisch auf der Startseite (neue Konten), danach jederzeit über „Tour starten“ (?tour=1).
 * Kein seitliches Verschieben: Karte und Hervorhebung bleiben innerhalb der Fensterbreite.
 */
export function TourGuide({ kind, auto }: { kind: TourKind; auto: boolean }) {
  const { t } = useT();
  const pathname = usePathname();
  const [steps, setSteps] = useState<{ key: string; target?: string }[] | null>(null);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [view, setView] = useState({ w: 0, h: 0 });
  const card = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const [cardH, setCardH] = useState(0);
  const autoDone = useRef(false);

  const start = useCallback(() => {
    // Schritte ohne sichtbares Ziel (z. B. keine Startliste, untere Leiste nur auf dem Smartphone) entfallen
    setSteps(TOUR_STEPS[kind].filter((s) => !s.target || findTarget(s.target)));
    setIndex(0);
  }, [kind]);

  useEffect(() => {
    const onStart = () => start();
    window.addEventListener("cw:start-tour", onStart);
    const home = pathname === "/app" || pathname === "/kunde";
    const url = new URL(window.location.href);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (url.searchParams.get("tour") === "1") {
      url.searchParams.delete("tour");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      timer = setTimeout(start, 400);
    } else if (auto && home && !autoDone.current && (!navigator.webdriver || localStorage.getItem("cw-tour-auto") === "1")) {
      // Automatisierte Browser (E2E-Tests, Screenshots, Videos) nur auf ausdrücklichen Wunsch – die Tour würde Klicks überdecken
      autoDone.current = true;
      timer = setTimeout(start, 800);
    }
    return () => { window.removeEventListener("cw:start-tour", onStart); if (timer) clearTimeout(timer); };
  }, [auto, pathname, start]);

  const step = steps?.[index];
  const measure = useCallback(() => {
    setView({ w: window.innerWidth, h: window.innerHeight });
    const el = step?.target ? findTarget(step.target) : null;
    setRect(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useLayoutEffect(() => {
    if (!step) return;
    const el = step.target ? findTarget(step.target) : null;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center" });
    }
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [step, measure]);

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight);
    primary.current?.focus();
  }, [step, rect]);

  const finish = useCallback(() => {
    setSteps(null);
    void markTourSeenAction(kind);
  }, [kind]);

  useEffect(() => {
    if (!step) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") finish(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [step, finish]);

  if (!steps || !step) return null;
  const last = index === steps.length - 1;
  const width = Math.min(360, (view.w || 360) - 2 * MARGIN);
  let style: React.CSSProperties;
  if (rect) {
    const below = rect.bottom + PAD + GAP;
    const fitsBelow = below + cardH + MARGIN <= view.h;
    const top = fitsBelow ? below : Math.max(MARGIN, rect.top - PAD - GAP - cardH);
    const left = Math.min(Math.max(MARGIN, rect.left + rect.width / 2 - width / 2), view.w - width - MARGIN);
    // Ziel am linken Rand (Seitenleiste): Karte rechts daneben, wenn Platz ist
    const beside = rect.right + PAD + GAP + width + MARGIN <= view.w && rect.height > view.h * 0.5;
    style = beside
      ? { top: Math.max(MARGIN, Math.min(rect.top + 40, view.h - cardH - MARGIN)), left: rect.right + PAD + GAP, width }
      : { top, left, width };
  } else {
    style = { top: Math.max(MARGIN, (view.h - cardH) / 2), left: Math.max(MARGIN, (view.w - width) / 2), width };
  }
  const base = `workspace.tour.${kind}.${step.key}`;
  return (
    <div className="fixed inset-0 z-[60] print:hidden" data-testid="tour" data-step={step.key}>
      {/* Abdunkelung; die Hervorhebung lässt das Ziel frei (großer Schatten) */}
      {rect ? (
        <div aria-hidden className="pointer-events-none fixed rounded-xl ring-2 ring-gold transition-all duration-200"
          style={{ top: rect.top - PAD, left: Math.max(2, rect.left - PAD), width: Math.min(rect.width + 2 * PAD, view.w - 4), height: rect.height + 2 * PAD, boxShadow: "0 0 0 9999px rgba(0,0,0,0.68)" }} />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-black/70" />
      )}
      <div ref={card} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body"
        className="fixed rounded-xl border border-gold/40 bg-surface p-5 text-fg shadow-2xl" style={style}>
        <div className="mb-2 flex items-start justify-between gap-3">
          <p className="text-xs font-medium uppercase tracking-wider text-gold">{t("workspace.tour.progress", { step: index + 1, total: steps.length })}</p>
          <button type="button" onClick={finish} className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-fg-2 hover:bg-surface-2 hover:text-fg" aria-label={t("workspace.tour.skip")}>
            <X className="size-5" aria-hidden />
          </button>
        </div>
        <h2 id="tour-title" className="text-lg font-semibold">{t(`${base}.title` as MessageKey)}</h2>
        <p id="tour-body" className="mt-1.5 text-sm text-fg-2">{t(`${base}.body` as MessageKey)}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          {index === 0
            ? <Button variant="ghost" onClick={finish} data-testid="tour-skip">{t("workspace.tour.skip")}</Button>
            : <Button variant="ghost" onClick={() => setIndex((i) => i - 1)}>{t("workspace.tour.back")}</Button>}
          <Button ref={primary} onClick={() => (last ? finish() : setIndex((i) => i + 1))} data-testid="tour-next">
            {t(last ? "workspace.tour.finish" : index === 0 ? "workspace.tour.start" : "workspace.tour.next")}
          </Button>
        </div>
      </div>
    </div>
  );
}
