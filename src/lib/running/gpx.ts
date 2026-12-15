import { EFFORT_DISTANCES, EFFORT_KEYS, type EffortKey } from "./pace";

/**
 * GPX-Auswertung im Browser (Exporte aus Strava, Garmin Connect, Apple Health/Workout-Apps, Komoot …).
 * Bewusst ohne XML-Bibliothek: es werden nur Trackpunkte (trkpt, ersatzweise rtept) mit lat/lon, ele, time und
 * Herzfrequenz (Garmin-TrackPointExtension „hr“) gelesen. Die Datei selbst wird nie hochgeladen.
 */

export interface TrackPoint { lat: number; lng: number; ele: number | null; t: number | null; hr: number | null }

export interface Split { /** Länge des Abschnitts in m (1000, letzter ggf. kürzer) */ d: number; /** Sekunden */ s: number; /** Höhenmeter-Differenz */ e: number | null }

export interface RunAnalysis {
  distanceM: number;
  /** Gesamtzeit vom ersten bis letzten Punkt */
  elapsedS: number | null;
  /** Zeit in Bewegung (Pausen > 0,5 m/s Unterschreitung abgezogen) */
  movingS: number | null;
  elevationGainM: number | null;
  avgHr: number | null;
  maxHr: number | null;
  /** Startzeit als ISO-Datum (YYYY-MM-DD, lokale Zeit des Browsers) */
  startDate: string | null;
  splits: Split[];
  bestEfforts: Partial<Record<EffortKey, number>>;
  /** Höhenprofil [km, m] */
  profile: [number, number][];
  /** Vereinfachte Spur [lat, lng] inkl. kumulierter Distanz für das Kürzen von Start/Ziel */
  track: { lat: number; lng: number; dist: number }[];
}

export const MAX_GPX_BYTES = 25 * 1024 * 1024;
const MAX_POINTS = 200_000;
export const MAX_TRACK_POINTS = 3000;
export const MAX_PROFILE_POINTS = 250;

const num = (v: string | undefined | null): number | null => {
  if (v === undefined || v === null) return null;
  const n = Number(v.trim());
  return Number.isFinite(n) ? n : null;
};

function attr(attrs: string, name: string): string | undefined {
  const m = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(attrs);
  return m?.[1];
}

function tag(inner: string, name: string): string | undefined {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>([^<]*)<\\/(?:[\\w-]+:)?${name}>`, "i").exec(inner);
  return m?.[1];
}

/** Liest Trackpunkte aus einer GPX-Datei. Wirft "gpx_empty", wenn keine Punkte gefunden werden. */
export function parseGpx(xml: string): TrackPoint[] {
  const points: TrackPoint[] = [];
  for (const el of ["trkpt", "rtept"]) {
    const re = new RegExp(`<(?:[\\w-]+:)?${el}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${el}>)`, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(xml)) && points.length < MAX_POINTS) {
      const lat = num(attr(m[1], "lat"));
      const lng = num(attr(m[1], "lon"));
      if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
      const inner = m[2] ?? "";
      const time = tag(inner, "time");
      const t = time ? Date.parse(time.trim()) : NaN;
      const hr = num(tag(inner, "hr") ?? tag(inner, "heartrate"));
      points.push({ lat, lng, ele: num(tag(inner, "ele")), t: Number.isFinite(t) ? t : null, hr: hr !== null && hr >= 30 && hr <= 250 ? hr : null });
    }
    if (points.length) break;
  }
  if (points.length < 2) throw new Error("gpx_empty");
  return points;
}

const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function localIsoDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Wertet Trackpunkte aus: Distanz, Zeiten, Höhenmeter (3-m-Schwelle gegen GPS-Rauschen), Splits, Bestzeiten, Profil. */
export function analyzeTrack(points: readonly TrackPoint[]): RunAnalysis {
  const n = points.length;
  const dist = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) dist[i] = dist[i - 1] + haversine(points[i - 1], points[i]);
  const distanceM = dist[n - 1];

  const timed = points.every((p) => p.t !== null) && (points[n - 1].t as number) > (points[0].t as number);
  let elapsedS: number | null = null;
  let movingS: number | null = null;
  if (timed) {
    elapsedS = ((points[n - 1].t as number) - (points[0].t as number)) / 1000;
    let moving = 0;
    for (let i = 1; i < n; i++) {
      const dt = ((points[i].t as number) - (points[i - 1].t as number)) / 1000;
      if (dt <= 0) continue;
      const v = (dist[i] - dist[i - 1]) / dt;
      if (v >= 0.5) moving += dt;
    }
    movingS = moving > 0 ? moving : elapsedS;
  }

  // Höhenmeter mit Hysterese
  let gain: number | null = null;
  const eles = points.map((p) => p.ele);
  if (eles.filter((e) => e !== null).length >= 2) {
    gain = 0;
    let ref: number | null = null;
    for (const e of eles) {
      if (e === null) continue;
      if (ref === null) { ref = e; continue; }
      if (e - ref >= 3) { gain += e - ref; ref = e; } else if (ref - e >= 3) ref = e;
    }
    gain = Math.round(gain);
  }

  const hrs = points.map((p) => p.hr).filter((h): h is number => h !== null);
  const avgHr = hrs.length ? Math.round(hrs.reduce((s, h) => s + h, 0) / hrs.length) : null;
  const maxHr = hrs.length ? Math.max(...hrs) : null;

  // Kilometer-Splits (Zeit interpoliert); Pausen zählen mit (wie bei der Gesamtzeit der Uhr)
  const splits: Split[] = [];
  const eleAt = (i: number): number | null => {
    for (let k = i; k >= 0; k--) if (points[k].ele !== null) return points[k].ele;
    return null;
  };
  if (timed) {
    const timeAt = (target: number): { t: number; i: number } => {
      let lo = 0, hi = n - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (dist[mid] < target) lo = mid + 1; else hi = mid; }
      if (lo === 0) return { t: points[0].t as number, i: 0 };
      const span = dist[lo] - dist[lo - 1];
      const f = span > 0 ? (target - dist[lo - 1]) / span : 0;
      return { t: (points[lo - 1].t as number) + f * ((points[lo].t as number) - (points[lo - 1].t as number)), i: lo };
    };
    let prev = { t: points[0].t as number, i: 0 };
    for (let k = 1; k * 1000 <= distanceM && splits.length < 199; k++) {
      const cur = timeAt(k * 1000);
      const e0 = eleAt(prev.i), e1 = eleAt(cur.i);
      splits.push({ d: 1000, s: Math.round((cur.t - prev.t) / 1000), e: e0 !== null && e1 !== null ? Math.round(e1 - e0) : null });
      prev = cur;
    }
    const rest = distanceM - splits.length * 1000;
    if (rest >= 50 && splits.length < 200) {
      const e0 = eleAt(prev.i), e1 = eleAt(n - 1);
      splits.push({ d: Math.round(rest), s: Math.round(((points[n - 1].t as number) - prev.t) / 1000), e: e0 !== null && e1 !== null ? Math.round(e1 - e0) : null });
    }
  }

  // Schnellste Abschnitte (Zwei-Zeiger über die Spur)
  const bestEfforts: Partial<Record<EffortKey, number>> = {};
  if (timed) {
    for (const key of EFFORT_KEYS) {
      const D = EFFORT_DISTANCES[key];
      if (distanceM < D) continue;
      let best = Infinity;
      let i = 0;
      for (let j = 1; j < n; j++) {
        while (i + 1 < j && dist[j] - dist[i + 1] >= D) i++;
        const covered = dist[j] - dist[i];
        if (covered >= D) {
          const t = (((points[j].t as number) - (points[i].t as number)) / 1000) * (D / covered);
          if (t < best) best = t;
        }
      }
      if (Number.isFinite(best) && best > 0) bestEfforts[key] = Math.round(best);
    }
  }

  // Höhenprofil
  const profile: [number, number][] = [];
  if (gain !== null) {
    const step = Math.max(distanceM / MAX_PROFILE_POINTS, 10);
    let next = 0;
    for (let i = 0; i < n; i++) {
      const e = points[i].ele;
      if (e === null) continue;
      if (dist[i] >= next || i === n - 1) {
        profile.push([Math.round(dist[i]) / 1000, Math.round(e)]);
        next = dist[i] + step;
      }
    }
  }

  // Vereinfachte Spur: Mindestabstand so wählen, dass höchstens MAX_TRACK_POINTS übrig bleiben
  const spacing = Math.max(8, distanceM / (MAX_TRACK_POINTS - 2));
  const track: RunAnalysis["track"] = [];
  let last = -Infinity;
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === n - 1 || dist[i] - last >= spacing) {
      track.push({ lat: points[i].lat, lng: points[i].lng, dist: dist[i] });
      last = dist[i];
    }
  }

  return {
    distanceM, elapsedS, movingS, elevationGainM: gain, avgHr, maxHr,
    startDate: points[0].t !== null ? localIsoDate(points[0].t) : null,
    splits, bestEfforts, profile, track: track.slice(0, MAX_TRACK_POINTS),
  };
}

/**
 * Datenschutz: schneidet die ersten und letzten `trimM` Meter der Spur ab, damit Start/Ziel (oft die Wohnung)
 * auf der Karte nicht erkennbar sind. Distanz und Zeiten bleiben unverändert.
 */
export function trimTrack(track: RunAnalysis["track"], trimM: number): [number, number][] {
  const round = (v: number) => Math.round(v * 1e5) / 1e5;
  const total = track.length ? track[track.length - 1].dist : 0;
  const kept = trimM > 0 && total > trimM * 2 + 100 ? track.filter((p) => p.dist >= trimM && p.dist <= total - trimM) : track;
  return kept.map((p) => [round(p.lat), round(p.lng)]);
}
