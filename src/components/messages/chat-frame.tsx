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
      // Von der Tastatur verdeckter Teil unten im Layout-Viewport
      const covered = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      el.style.bottom = `${covered}px`;
      el.style.paddingBottom = covered > 0 ? "0px" : "";
    };
    // iOS schiebt die Seite beim Fokussieren eines Felds hoch und nach dem Schließen nicht immer zurück
    const reset = () => { if (window.scrollY !== 0) window.scrollTo(0, 0); };
    const onResize = () => { update(); reset(); };
    update();
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", onResize);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return (
    <div ref={ref} data-chat-frame
      className="fixed inset-x-0 bottom-0 top-[calc(3.5rem+1px+env(safe-area-inset-top))] z-20 flex flex-col bg-bg pb-[env(safe-area-inset-bottom)] lg:left-[260px] lg:top-0">
      {children}
    </div>
  );
}
