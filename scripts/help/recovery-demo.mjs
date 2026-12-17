// Beispieldaten für die Erholungsampel (Hilfe-Screenshots, Funktionsvideos): 3 Wochen Schlaf, Ruhepuls und HRV mit
// natürlicher Schwankung, heute eine kurze Nacht mit niedriger HRV und erhöhtem Puls (rote Ampel). Für Jana
// (Selbst-Trackerin) und Lena (betreute Kundin, Freigabe an ihren Coach). Nur lokal, fiktive Daten.

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
// „Heute“ wie in der App (Zeitzone der Demo-Organisation), sonst landet der Tag kurz nach Mitternacht beim Vortag
const berlinToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const shift = (days) => { const d = new Date(`${berlinToday()}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };

// Feste „Zufallswerte“, damit Bilder und Videos reproduzierbar bleiben
const HRV = [61, 58, 64, 60, 57, 63, 66, 59, 62, 60, 55, 61, 64, 58, 62, 60, 63, 57, 61, 59];
const RHR = [52, 53, 51, 52, 54, 51, 50, 53, 52, 52, 55, 52, 51, 53, 52, 51, 52, 54, 52, 53];
const SLEEP = [452, 431, 468, 440, 415, 462, 478, 437, 455, 446, 402, 449, 470, 428, 458, 441, 466, 419, 447, 433];
/** Heute je nach gewünschter Ampel. */
const TODAY = { red: { hrv_ms: 45, resting_hr: 60, sleep_minutes: 338 }, yellow: { hrv_ms: 53, resting_hr: 55, sleep_minutes: 372 }, green: { hrv_ms: 63, resting_hr: 51, sleep_minutes: 458 } };

/** Ersetzt vorhandene Erholungsdaten der Person; schaltet lokal den globalen Schalter ein. */
export async function seedRecovery(admin, { org, clientId, shareWithMember = null, today = "red" }) {
  if (!/^(http:\/\/(127\.0\.0\.1|localhost))/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) throw new Error("Nur lokal.");
  must(await admin.from("feature_flags").update({ enabled: true }).eq("key", "module.recovery"), "flag");
  await admin.from("recovery_logs").delete().eq("client_id", clientId);
  await admin.from("recovery_ingest_tokens").delete().eq("client_id", clientId);
  await admin.from("health_shares").delete().eq("client_id", clientId).eq("module", "recovery");
  await admin.from("recovery_settings").delete().eq("client_id", clientId);
  must(await admin.from("recovery_settings").insert({ client_id: clientId, organization_id: org, consent_at: new Date(Date.now() - 22 * 86_400_000).toISOString(), adapt_training: true }), "settings");
  const rows = HRV.map((hrv, i) => ({
    organization_id: org, client_id: clientId, log_date: shift(-(HRV.length - i)), hrv_ms: hrv, resting_hr: RHR[i], sleep_minutes: SLEEP[i],
    source: i % 5 === 3 ? "manual" : "apple_health",
  }));
  rows.push({ organization_id: org, client_id: clientId, log_date: shift(0), ...TODAY[today], source: "apple_health" });
  must(await admin.from("recovery_logs").insert(rows), "logs");
  if (shareWithMember) must(await admin.from("health_shares").insert({ organization_id: org, client_id: clientId, member_id: shareWithMember, module: "recovery" }), "share");
}
