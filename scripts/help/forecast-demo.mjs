// Beispieldaten für die Ziel-Prognose (Hilfe-Screenshots, Funktionsvideos): je ein aktives Gewichtsziel und
// 8 Wochen Gewichtsverlauf mit leichtem Rauschen. Nur lokal, wiederholbar (feste Ziel-IDs, Messwerte im Zeitraum werden ersetzt).

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const TZ = "Europe/Berlin";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
// feste, mittelwertfreie Schwankung (kein Zufall, damit Bilder und Videos gleich bleiben)
const NOISE = [0.2, -0.15, 0.1, -0.25, 0.05, 0.15, -0.1, 0.25, -0.2, 0.0, 0.1, -0.15, 0.2, -0.05, -0.1, 0.15, -0.2, 0.05, 0.1, -0.1];

/**
 * - Jana (Selbst-Trackerin): 64,3 kg, −0,4 kg pro Woche, Ziel 61 kg in 60 Tagen → „Im Plan“
 * - Lena (Kundin des Coaches): Gewichtsverlauf aus dem Erfolgspost-Beispiel (66,1 kg, gut −0,6 kg pro Woche, siehe social-post-demo.mjs),
 *   Ziel 63 kg in 21 Tagen → „Hinter dem Plan“, nötiges Tempo und Hinweis auf sehr ehrgeiziges Tempo sichtbar.
 *   Muss nach seedSocialPost laufen.
 */
export async function seedForecast(sb, { jana, lena }) {
  const day = today();
  const plans = [
    { client: jana, goalId: "f0eca570-0000-4000-8000-000000000001", current: 64.3, perWeek: -0.4, start: 67.5, target: 61, targetIn: 60 },
    { client: lena, goalId: "f0eca570-0000-4000-8000-000000000002", keepWeights: true, start: 72.4, target: 63, targetIn: 21 },
  ];
  for (const p of plans) {
    const row = must(await sb.from("clients").select("id, organization_id, user_id").eq("id", p.client.id).single(), "Kunde");
    if (!p.keepWeights) await seedWeights(sb, row, p, day);
    must(await sb.from("goals").delete().eq("client_id", row.id).eq("metric_key", "weight"), "alte Ziele");
    must(await sb.from("goals").insert({ id: p.goalId, organization_id: row.organization_id, client_id: row.id, metric_key: "weight", start_value: p.start, target_value: p.target,
      start_date: addDays(day, -60), target_date: addDays(day, p.targetIn), status: "active", created_by: row.user_id }), "Ziel");
  }
}

async function seedWeights(sb, row, p, day) {
  const from = addDays(day, -56);
  must(await sb.from("body_measurements").delete().eq("client_id", row.id).eq("metric_key", "weight").gte("measured_on", from).is("checkin_id", null), "alte Gewichtswerte");
  // alle 3 bis 4 Tage gewogen, letzter Wert heute
  const rows = [];
  for (let i = 0, back = 56; back >= 0; i++, back -= i % 2 ? 3 : 4) {
    const value = Math.round((p.current - (p.perWeek / 7) * back + NOISE[i % NOISE.length]) * 10) / 10;
    rows.push({ id: crypto.randomUUID(), organization_id: row.organization_id, client_id: row.id, metric_key: "weight", measured_on: addDays(day, -back), value, source: "manual", created_by: row.user_id });
  }
  if (rows[rows.length - 1].measured_on !== day) rows.push({ ...rows[rows.length - 1], id: crypto.randomUUID(), measured_on: day, value: p.current });
  must(await sb.from("body_measurements").insert(rows), "Gewichtswerte");
}
