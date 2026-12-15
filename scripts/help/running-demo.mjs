// Beispieldaten fürs Lauftraining (Hilfe-Screenshots, Funktionsvideos, E2E): Halbmarathon-Plan, Läufe der letzten
// Wochen und GPX-Strecken als Runden durch einen Park (Olympiapark München, synthetisch, nur lokal, fiktiv).
// Auswertung über denselben Code wie in der App (src/lib/running, per jiti geladen).
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url);
const gpx = await jiti.import("../../src/lib/running/gpx.ts");
const plans = await jiti.import("../../src/lib/running/plans.ts");
const pace = await jiti.import("../../src/lib/running/pace.ts");

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

// Runde um See und Olympiaberg (ca. 3,7 km), im Uhrzeigersinn
const LOOP = [
  [48.17545, 11.54640], [48.17680, 11.54920], [48.17745, 11.55300], [48.17720, 11.55710], [48.17600, 11.56090],
  [48.17420, 11.56270], [48.17180, 11.56200], [48.16970, 11.55960], [48.16850, 11.55560], [48.16900, 11.55120],
  [48.16990, 11.54800], [48.17160, 11.54560], [48.17360, 11.54480],
];
const HILL = { lat: 48.16935, lng: 11.55290, height: 40, radius: 380 };

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
}

/** Glatte Runde mit ~5 m Punktabstand. */
function loopPoints() {
  const out = [];
  const n = LOOP.length;
  for (let i = 0; i < n; i++) {
    const p0 = LOOP[(i - 1 + n) % n], p1 = LOOP[i], p2 = LOOP[(i + 1) % n], p3 = LOOP[(i + 2) % n];
    const segM = gpx.haversine({ lat: p1[0], lng: p1[1] }, { lat: p2[0], lng: p2[1] });
    const steps = Math.max(2, Math.round(segM / 5));
    for (let s = 0; s < steps; s++) out.push(catmull(p0, p1, p2, p3, s / steps));
  }
  return out;
}
const LOOP_PTS = loopPoints().map(([lat, lng]) => [48.1728 + (lat - 48.1730) * 0.8 - 0.0006, 11.5525 + (lng - 11.5525) * 0.85]);

/** Deterministischer Zufall (gleiche Daten bei jedem Lauf des Skripts). */
function rng(seed) {
  let x = seed >>> 0 || 1;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) % 100000) / 100000; };
}

/**
 * GPX-Text für einen Lauf über `km` Kilometer (Runden im Park) mit Grund-Pace `paceS` (s/km), optional Intervallen.
 * Start: `start` (Date).
 */
export function makeGpx({ km, paceS, start, seed = 1, intervals = null, name = "Lauf" }) {
  const r = rng(seed);
  const target = km * 1000;
  const pts = [];
  let dist = 0, t = start.getTime(), idx = Math.floor(r() * 40);
  let prev = null;
  while (dist < target) {
    const [lat, lng] = LOOP_PTS[idx % LOOP_PTS.length];
    const jLat = (r() - 0.5) * 0.00003, jLng = (r() - 0.5) * 0.00004;
    const cur = { lat: lat + jLat, lng: lng + jLng };
    if (prev) {
      const d = gpx.haversine(prev, cur);
      dist += d;
      const hillD = gpx.haversine(cur, HILL);
      const climb = hillD < HILL.radius * 1.5 ? 1.08 : 1;
      let p = paceS * climb * (0.97 + r() * 0.06);
      if (intervals) {
        const inRep = dist > 2000 && dist < target - 1500 && ((dist - 2000) % (intervals.repM + intervals.recM)) < intervals.repM;
        p = inRep ? intervals.repPace * (0.98 + r() * 0.04) : paceS * 1.12;
      }
      t += (d / 1000) * p * 1000;
    }
    const hd = gpx.haversine(cur, HILL);
    const ele = 512 + HILL.height * Math.exp(-((hd / HILL.radius) ** 2)) + Math.sin(idx / 90) * 3 + (r() - 0.5) * 0.8;
    const hr = Math.round(132 + Math.min(22, dist / 900) + (hd < HILL.radius ? 8 : 0) + (intervals && dist > 2000 ? 12 : 0) + r() * 4);
    pts.push({ ...cur, ele, t, hr });
    prev = cur;
    idx += 1;
  }
  const body = pts.map((p) => `<trkpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}"><ele>${p.ele.toFixed(1)}</ele><time>${new Date(p.t).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${p.hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="A-I-1 Demo" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
<metadata><name>${name}</name></metadata>
<trk><name>${name}</name><trkseg>
${body}
</trkseg></trk></gpx>
`;
}

const berlinToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());

const RACE_NAMES = { de: "Isarlauf Halbmarathon", en: "River Half Marathon", tr: "Nehir Yarı Maratonu" };

/**
 * Halbmarathon-Plan (Woche 6 von 12), erledigte Planeinheiten der letzten Wochen (einige mit GPX) und ein paar freie Läufe.
 * @param admin Service-Client (umgeht RLS – nur lokal)
 * @param opts.planBy  Nutzer-ID, die den Plan angelegt hat (Coach → „Von deinem Coach erstellt“)
 */
export async function seedRunning(admin, { org, clientId, userId, planBy = userId, locale = "de", currentWeek = 6 }) {
  await admin.from("activities").delete().eq("client_id", clientId).in("activity_type", ["running", "treadmill"]);
  await admin.from("running_plans").delete().eq("client_id", clientId);
  const today = berlinToday();
  const start = plans.addDays(plans.mondayOf(today), -7 * (currentWeek - 1));
  const raceDate = plans.addDays(start, 7 * 12 - 1);
  const planId = randomUUID();
  must(await admin.from("running_plans").insert({
    id: planId, organization_id: org, client_id: clientId, race: "half", level: "beginner", race_date: raceDate,
    race_name: RACE_NAMES[locale] ?? RACE_NAMES.de, days: [2, 4, 7], long_day: 7, goal_time_s: 6900, created_by: planBy,
  }), "Laufplan");
  const sessions = plans.generatePlan({ race: "half", level: "beginner", raceDate, days: [2, 4, 7], longDay: 7 });
  const targets = plans.paceTargets("half", 6900);
  const rows = [];
  const tracks = [];
  let seed = 7;
  for (const s of sessions) {
    if (s.date >= today) continue;
    if (s.key === "3-1") continue; // eine verpasste Einheit
    seed += 1;
    const basePace = s.kind === "tempo" ? targets.tempo.min + 5 : s.kind === "long" ? targets.long.min + 10 : targets.easy.min + 5;
    const withGpx = s.kind === "long" || s.kind === "interval" || s.week >= currentWeek - 1;
    const id = randomUUID();
    const startTime = new Date(`${s.date}T${s.kind === "long" ? "08:30" : "18:15"}:00+01:00`);
    let durationS, distanceKm, avgHr = null, maxHr = null, elevation = null, best = {};
    if (withGpx) {
      const xml = makeGpx({ km: s.distanceKm, paceS: basePace, start: startTime, seed,
        intervals: s.kind === "interval" ? { repM: s.repM, recM: s.recoveryM, repPace: targets.interval.min } : null });
      const a = gpx.analyzeTrack(gpx.parseGpx(xml));
      durationS = Math.round(a.movingS); distanceKm = Math.round(a.distanceM / 10) / 100;
      avgHr = a.avgHr; maxHr = a.maxHr; elevation = a.elevationGainM; best = a.bestEfforts;
      tracks.push({ activity_id: id, organization_id: org, client_id: clientId, track: gpx.trimTrack(a.track, 200), profile: a.profile, splits: a.splits, privacy_trim_m: 200 });
    } else {
      distanceKm = s.distanceKm;
      durationS = Math.round(distanceKm * basePace * (0.98 + ((seed * 37) % 7) / 100));
      avgHr = 138 + (seed % 9);
      best = pace.manualBestEfforts(distanceKm * 1000, durationS);
    }
    rows.push({
      id, organization_id: org, client_id: clientId, activity_type: "running", status: "completed", created_by: userId,
      performed_on: s.date, duration_s: durationS, duration_min: Math.round(durationS / 6) / 10, distance_km: distanceKm,
      avg_heart_rate: avgHr, max_heart_rate: maxHr, elevation_gain_m: elevation, rpe: s.kind === "easy" ? 4 : s.kind === "long" ? 6 : 8,
      run_kind: s.kind, source: withGpx ? "gpx" : "manual", best_efforts: best, running_plan_id: planId, plan_session: s.key,
    });
  }
  // Ältere freie Läufe vor dem Plan (für Wochenkilometer, Bestzeiten und 5-km-Parkrun)
  for (const [ago, km, p, kind] of [[45, 5, 318, "race"], [52, 7, 372, "easy"], [59, 8.5, 380, "long"], [66, 6, 365, "easy"], [73, 10, 360, "long"]]) {
    const date = plans.addDays(start, -ago + 35);
    if (date >= start) continue;
    const durationS = Math.round(km * p);
    rows.push({
      id: randomUUID(), organization_id: org, client_id: clientId, activity_type: "running", status: "completed", created_by: userId,
      performed_on: date, duration_s: durationS, duration_min: Math.round(durationS / 6) / 10, distance_km: km, avg_heart_rate: kind === "race" ? 171 : 142,
      run_kind: kind, source: "manual", best_efforts: pace.manualBestEfforts(km * 1000, durationS),
    });
  }
  must(await admin.from("activities").insert(rows), "Läufe");
  if (tracks.length) must(await admin.from("activity_tracks").insert(tracks), "Strecken");
  return { planId, runs: rows.length, gpxRuns: tracks.length, sessions };
}

/** Name des Wettkampfs in der Sprache der Aufnahme. */
export async function localizeRunning(admin, locale) {
  for (const [, name] of Object.entries(RACE_NAMES)) {
    await admin.from("running_plans").update({ race_name: RACE_NAMES[locale] ?? RACE_NAMES.de }).eq("race_name", name);
  }
}

// Direkt aufgerufen: Beispiel-GPX schreiben (z. B. für E2E-Tests und Funktionsvideos)
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const out = process.argv[2] ?? "tests/fixtures/lauf-beispiel.gpx";
  writeFileSync(out, makeGpx({ km: 8.4, paceS: 340, start: new Date("2026-12-14T07:30:00Z"), seed: 3, name: "Morgenlauf" }));
  console.log(`GPX geschrieben: ${out}`);
}
