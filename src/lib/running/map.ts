/**
 * Kartenkacheln für Laufstrecken: OpenStreetMap (kostenlos, Namensnennung Pflicht, Nutzungsrichtlinie der OSMF:
 * https://operations.osmfoundation.org/policies/tiles/). Bei starkem Wachstum auf einen Kachel-Anbieter mit Vertrag
 * wechseln – dann hier und in der CSP (src/proxy.ts, img-src) anpassen.
 */
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
export const TILE_MAX_ZOOM = 19;
