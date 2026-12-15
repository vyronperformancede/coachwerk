import { describe, expect, it } from "vitest";
import { analyzeTrack, parseGpx, trimTrack, type TrackPoint } from "./gpx";
import { formatDuration, manualBestEfforts, parseDuration, predictRace } from "./pace";
import { generatePlan, isoWeekday, paceTargets, planStart, sessionsNear, TEMPLATES, weekKm } from "./plans";

/** Gerade Strecke nach Norden: 1 Punkt alle ~10 m, konstantes Tempo (s/km), optional Steigung. */
function straightRun(km: number, paceS: number, opts: { climb?: number; hr?: number } = {}): TrackPoint[] {
  const stepM = 10;
  const dLat = stepM / 111195;
  const pts: TrackPoint[] = [];
  const t0 = Date.parse("2026-05-03T07:00:00Z");
  for (let i = 0; i <= (km * 1000) / stepM; i++) {
    pts.push({ lat: 52.5 + i * dLat, lng: 13.4, ele: opts.climb ? 30 + (opts.climb * i * stepM) / (km * 1000) : 30, t: t0 + i * stepM * paceS * 1000, hr: opts.hr ?? null });
  }
  return pts;
}

describe("Zeiten und Pace", () => {
  it("formatiert und liest Zeiten", () => {
    expect(formatDuration(3725)).toBe("1:02:05");
    expect(formatDuration(325)).toBe("5:25");
    expect(parseDuration("1:52:30")).toBe(6750);
    expect(parseDuration("25:10")).toBe(1510);
    expect(parseDuration("45")).toBe(2700);
    expect(parseDuration("3h 30m")).toBe(12600);
    expect(parseDuration("1:75:00")).toBeNull();
    expect(parseDuration("abc")).toBeNull();
  });
  it("Prognose per Riegel, schnellster Lauf zählt", () => {
    const p = predictRace([
      { distanceM: 10000, timeS: 3000, date: "2026-05-01" },
      { distanceM: 5000, timeS: 1500, date: "2026-05-02" },
      { distanceM: 1000, timeS: 200, date: "2026-05-03" },
    ], 21097.5);
    // 10 km in 50:00 → HM ≈ 1:50:20
    expect(p!.from.distanceM).toBe(10000);
    expect(Math.round(p!.timeS / 60)).toBe(110);
    expect(predictRace([{ distanceM: 2000, timeS: 500, date: "x" }], 42195)).toBeNull();
  });
  it("Bestzeiten ohne GPS nur bei passender Strecke", () => {
    expect(manualBestEfforts(5050, 1515)).toEqual({ "5k": 1500 });
    expect(manualBestEfforts(7000, 2100)).toEqual({});
  });
});

describe("GPX", () => {
  it("liest Trackpunkte mit Namespaces, Höhe, Zeit und Puls", () => {
    const xml = `<?xml version="1.0"?><gpx xmlns:gpxtpx="x"><trk><trkseg>
      <trkpt lat="52.5" lon="13.4"><ele>34.2</ele><time>2026-05-03T07:00:00Z</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>140</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>
      <trkpt lat='52.501' lon='13.4'><ele>36</ele><time>2026-05-03T07:00:30Z</time></trkpt>
      <trkpt lat="999" lon="13.4"/>
    </trkseg></trk></gpx>`;
    const pts = parseGpx(xml);
    expect(pts).toHaveLength(2);
    expect(pts[0]).toMatchObject({ lat: 52.5, lng: 13.4, ele: 34.2, hr: 140 });
    expect(pts[1].t! - pts[0].t!).toBe(30000);
    expect(() => parseGpx("<gpx></gpx>")).toThrow("gpx_empty");
  });
  it("wertet einen 10-km-Lauf aus: Distanz, Zeit, Splits, Bestzeiten, Höhenmeter, Puls", () => {
    const a = analyzeTrack(straightRun(10, 0.3, { climb: 60, hr: 150 })); // 0,3 s je m = 5:00 /km
    expect(Math.round(a.distanceM)).toBe(10000);
    expect(Math.round(a.elapsedS!)).toBe(3000);
    expect(a.splits).toHaveLength(10);
    expect(a.splits[0].s).toBe(300);
    expect(a.bestEfforts["5k"]).toBe(1500);
    expect(a.bestEfforts["10k"]).toBe(3000);
    expect(a.bestEfforts.half).toBeUndefined();
    expect(a.elevationGainM).toBeGreaterThanOrEqual(57);
    expect(a.avgHr).toBe(150);
    expect(a.startDate).toMatch(/^2026-05-0[23]$/);
    expect(a.track.length).toBeLessThanOrEqual(3000);
    expect(a.profile.length).toBeLessThanOrEqual(260);
  });
  it("zieht Pausen von der Bewegungszeit ab", () => {
    const pts = straightRun(2, 0.3);
    const pause = 120_000;
    const shifted = pts.map((p, i) => (i > 100 ? { ...p, t: p.t! + pause } : p));
    shifted.splice(101, 0, { ...shifted[100], t: shifted[100].t! + pause });
    const a = analyzeTrack(shifted);
    expect(Math.round(a.elapsedS!)).toBe(600 + 120);
    expect(Math.round(a.movingS!)).toBe(600);
  });
  it("kürzt Start und Ziel für den Datenschutz", () => {
    const a = analyzeTrack(straightRun(3, 0.3));
    const trimmed = trimTrack(a.track, 200);
    const full = trimTrack(a.track, 0);
    expect(trimmed.length).toBeLessThan(full.length);
    expect(trimmed[0][0]).toBeGreaterThan(full[0][0] + 0.0017);
  });
});

describe("Laufpläne", () => {
  const raceDate = "2027-04-25"; // Sonntag
  it("Marathon: 16 Wochen, Start am Montag, Wettkampf am Wettkampftag", () => {
    const plan = generatePlan({ race: "marathon", level: "beginner", raceDate, days: [2, 4, 7], longDay: 7 });
    expect(planStart("marathon", raceDate)).toBe("2027-01-04");
    expect(isoWeekday(plan[0].date)).toBe(2);
    expect(plan.at(-1)).toMatchObject({ kind: "race", date: raceDate, week: 16, distanceKm: 42.2 });
    expect(Math.max(...plan.filter((s) => s.kind === "long").map((s) => s.distanceKm))).toBe(32);
    // Entlastungswoche 4 kürzer als Woche 3
    expect(weekKm(plan, 4)).toBeLessThan(weekKm(plan, 3));
    // Tapering: Woche 15 weniger als Woche 13
    expect(weekKm(plan, 15)).toBeLessThan(weekKm(plan, 13));
    expect(new Set(plan.map((s) => s.key)).size).toBe(plan.length);
  });
  it("Anzahl Einheiten folgt den Trainingstagen; Wettkampfwoche ohne Einheiten nach dem Rennen", () => {
    for (const race of ["5k", "10k", "half", "marathon"] as const) {
      const plan = generatePlan({ race, level: "advanced", raceDate: "2027-04-21", days: [1, 3, 5, 6], longDay: 6 }); // Mittwoch-Rennen
      const w1 = plan.filter((s) => s.week === 1);
      expect(w1).toHaveLength(4);
      expect(w1.map((s) => s.kind).sort()).toEqual(["easy", "interval", "long", "tempo"]);
      const last = plan.filter((s) => s.week === TEMPLATES[race].weeks);
      expect(last.every((s) => s.date <= "2027-04-21")).toBe(true);
    }
  });
  it("Zieltempos: Intervalle schneller als Tempo, locker langsamer als Renntempo", () => {
    const p = paceTargets("half", 6600); // 1:50:00 → 5:13 /km
    expect(p.race.min).toBe(313);
    expect(p.interval.max).toBeLessThan(p.tempo.min);
    expect(p.easy.min).toBeGreaterThan(p.race.max);
  });
  it("schlägt offene Einheiten rund um das Datum vor", () => {
    const plan = generatePlan({ race: "10k", level: "beginner", raceDate, days: [2, 4, 7], longDay: 7 });
    const near = sessionsNear(plan, new Set(), plan[0].date);
    expect(near[0].key).toBe(plan[0].key);
    expect(sessionsNear(plan, new Set([plan[0].key]), plan[0].date)[0].key).not.toBe(plan[0].key);
  });
});
