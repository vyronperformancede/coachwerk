"use client";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Rahmen der Chat-Seite: füllt fest den Platz unter der Kopfleiste (Desktop: neben der Seitenleiste), die Seite
 * selbst scrollt nicht mehr – nur der Nachrichtenverlauf. So bleibt die Eingabezeile unten stehen und lässt sich
 * nicht mit dem Verlauf wegschieben (iPhone: auch nicht nach dem Ein-/Ausblenden der Tastatur).
 * Mit offener Bildschirmtastatur endet der Rahmen über der Tastatur (visualViewport).
 */
export function ChatFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const el = ref.current;
    if (!vv || !el) return;
    const update = () => {
      // Sichtbarer Bereich (ohne Tastatur) in Koordinaten des Layout-Viewports. Nicht window.innerHeight verwenden:
      // iOS Safari meldet dort teils schon die verkleinerte Höhe, dann blieb die Eingabezeile hinter der Tastatur.
      const visibleTop = vv.offsetTop;
      const visibleBottom = vv.offsetTop + vv.height;
      const header = document.querySelector("[data-shell-header]")?.getBoundingClientRect();
      const headerBottom = header && header.height > 0 ? header.bottom : 0;
      const top = Math.max(headerBottom, visibleTop);
      // Verlauf, der unten stand, bleibt unten (letzte Nachricht über der Tastatur sichtbar)
      const log = el.querySelector<HTMLElement>("[role=log]");
      const atBottom = log ? log.scrollHeight - log.scrollTop - log.clientHeight < 48 : false;
      el.style.top = `${Math.round(top)}px`;
      el.style.bottom = "auto";
      el.style.height = `${Math.max(0, Math.round(visibleBottom - top))}px`;
      // Bei offener Tastatur kein Abstand für den Home-Balken
      const keyboard = document.documentElement.clientHeight - vv.height > 120;
      el.style.paddingBottom = keyboard ? "0px" : "";
      if (log && atBottom) log.scrollTop = log.scrollHeight;
    };
    // iOS schiebt die Seite beim Fokussieren eines Felds hoch und nach dem Schließen nicht immer zurück
    const reset = () => { if (window.scrollY !== 0) window.scrollTo(0, 0); };
    const onResize = () => { reset(); update(); };
    // Manche iOS-Versionen melden die Tastatur erst verzögert
    const later = () => { update(); window.setTimeout(update, 100); window.setTimeout(update, 400); };
    update();
    document.addEventListener("focusin", later);
    document.addEventListener("focusout", later);
    window.addEventListener("resize", update);
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", onResize);
      vv.removeEventListener("scroll", update);
      document.removeEventListener("focusin", later);
      document.removeEventListener("focusout", later);
      window.removeEventListener("resize", update);
    };
  }, []);
  return (
    <div ref={ref} data-chat-frame
      className="fixed inset-x-0 bottom-0 top-[calc(3.5rem+1px+env(safe-area-inset-top))] z-20 flex flex-col bg-bg pb-[env(safe-area-inset-bottom)] lg:left-[260px] lg:top-0">
      {children}
    </div>
  );
}
