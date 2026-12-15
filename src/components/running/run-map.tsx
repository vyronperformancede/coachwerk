"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { TILE_ATTRIBUTION, TILE_MAX_ZOOM, TILE_URL } from "@/lib/running/map";

/**
 * Laufstrecke auf OpenStreetMap (Leaflet, erst im Browser geladen). Kacheln werden im dunklen Design per CSS-Filter
 * abgedunkelt; Start (grün) und Ziel (gold) als Kreise, damit keine Marker-Bilder nötig sind.
 */
export function RunMap({ track, label, className }: { track: [number, number][]; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current || track.length < 2) return;
    let cancelled = false;
    let map: import("leaflet").Map | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !ref.current) return;
      map = L.map(ref.current, { scrollWheelZoom: false, attributionControl: true, zoomControl: true });
      L.tileLayer(TILE_URL, { maxZoom: TILE_MAX_ZOOM, attribution: TILE_ATTRIBUTION }).addTo(map);
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--cw-accent").trim() || "#cfae5a";
      const line = L.polyline(track, { color: accent, weight: 4, opacity: 0.95 }).addTo(map);
      L.circleMarker(track[0], { radius: 6, color: "#0b0b0b", weight: 2, fillColor: "#22c55e", fillOpacity: 1 }).addTo(map);
      L.circleMarker(track[track.length - 1], { radius: 6, color: "#0b0b0b", weight: 2, fillColor: accent, fillOpacity: 1 }).addTo(map);
      map.fitBounds(line.getBounds(), { padding: [16, 16] });
      map.attributionControl.setPrefix(false);
    })();
    return () => { cancelled = true; map?.remove(); };
  }, [track]);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      data-testid="run-map"
      className={`cw-run-map relative z-0 h-72 w-full overflow-hidden rounded-xl border border-line bg-bg-2 sm:h-96 ${className ?? ""}`}
    />
  );
}
