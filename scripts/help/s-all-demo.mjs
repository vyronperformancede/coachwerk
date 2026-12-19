// Beispieldaten für Runde 4 Alle (angemeldete Geräte, Familien-Link) bei der Demo-Selbst-Trackerin und dem Demo-Coach
// (Hilfe-Screenshots und Funktionsvideos); nur lokal, fiktiv.
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const FAKE = [
  { browser: "Safari", os: "iOS", kind: "mobile", hoursAgo: 2, daysOld: 41 },
  { browser: "Edge", os: "Windows", kind: "desktop", hoursAgo: 30, daysOld: 9 },
];
const FAKE_BROWSERS = new Set(FAKE.map((f) => `${f.browser}|${f.os}`));

/** Zwei zusätzliche Anmeldungen (Handy, Büro-PC) mit echten Sitzungen; alte Demo-Sitzungen werden vorher abgemeldet. */
export async function seedDevices(admin, { email, password }) {
  const anon = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const first = anon();
  const { data: auth, error } = await first.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`devices sign-in: ${error.message}`);
  await first.rpc("touch_device", { p_browser: FAKE[0].browser, p_os: FAKE[0].os, p_kind: FAKE[0].kind });
  const old = (await first.rpc("my_devices")).data ?? [];
  for (const d of old) if (!d.current && FAKE_BROWSERS.has(`${d.browser}|${d.os}`)) await first.rpc("revoke_device", { p_session: d.session_id });
  const second = anon();
  await second.auth.signInWithPassword({ email, password });
  await second.rpc("touch_device", { p_browser: FAKE[1].browser, p_os: FAKE[1].os, p_kind: FAKE[1].kind });
  const uid = auth.user.id;
  const rows = (await admin.from("user_devices").select("session_id, browser, os").eq("user_id", uid)).data ?? [];
  for (const r of rows) {
    const f = FAKE.find((x) => x.browser === r.browser && x.os === r.os);
    if (!f) continue;
    await admin.from("user_devices").update({
      alert_state: "sent",
      first_seen: new Date(Date.now() - f.daysOld * 86_400_000).toISOString(),
      last_seen: new Date(Date.now() - f.hoursAgo * 3_600_000).toISOString(),
    }).eq("session_id", r.session_id);
  }
  // Anmeldung des Browsers selbst nicht als „neu“ mailen
  await admin.from("user_devices").update({ alert_state: "sent" }).eq("user_id", uid).eq("alert_state", "pending");
}

const LINKS = {
  de: [["Mama & Papa", "Jana", 7, 90, null], ["Trainingsgruppe", "Jana", 3, 30, null], ["Bruder", "", 2, null, 5]],
  en: [["Mum & Dad", "Jana", 7, 90, null], ["Training group", "Jana", 3, 30, null], ["Brother", "", 2, null, 5]],
  tr: [["Annem & Babam", "Jana", 7, 90, null], ["Antrenman grubu", "Jana", 3, 30, null], ["Kardeşim", "", 2, null, 5]],
};

/** Familien-Links der Selbst-Trackerin: zwei aktive, einer zurückgezogen. */
export async function seedFamilyLinks(admin, { org, clientId, userId, locale = "de" }) {
  await admin.from("progress_share_links").delete().eq("client_id", clientId);
  const now = Date.now();
  const rows = LINKS[locale].map(([label, name, views, days, revokedDaysAgo], i) => ({
    id: randomUUID(), organization_id: org, client_id: clientId, created_by: userId,
    token_hash: createHash("sha256").update(`demo-family-${i}-${randomUUID()}`).digest("hex"),
    label, display_name: name, show_workouts: true, show_streak: true, show_weight: i === 0, show_activities: i === 1,
    expires_at: days ? new Date(now + days * 86_400_000).toISOString() : null,
    revoked_at: revokedDaysAgo ? new Date(now - revokedDaysAgo * 86_400_000).toISOString() : null,
    view_count: views, last_viewed_at: new Date(now - (i + 1) * 20 * 3_600_000).toISOString(),
    created_at: new Date(now - (12 - i * 3) * 86_400_000).toISOString(),
  }));
  const { error } = await admin.from("progress_share_links").insert(rows);
  if (error) throw new Error(`family links: ${error.message}`);
}

/** Öffentlichen Link für das Video anlegen (Token bekannt), liefert den Pfad. */
const DEMO_LABEL = { de: "Freundin Sarah", en: "My friend Sarah", tr: "Arkadaşım Ayşe" };
export async function seedFamilyDemoLink(admin, { org, clientId, userId, locale = "de" }) {
  const token = "DemoFamilienLink_Jana_2026";
  await admin.from("progress_share_links").delete().eq("token_hash", createHash("sha256").update(token).digest("hex"));
  await admin.from("progress_share_links").insert({
    organization_id: org, client_id: clientId, created_by: userId, token_hash: createHash("sha256").update(token).digest("hex"),
    label: DEMO_LABEL[locale] ?? DEMO_LABEL.de, display_name: "Jana", show_workouts: true, show_streak: true, show_weight: true, show_activities: false,
    expires_at: new Date(Date.now() + 90 * 86_400_000).toISOString(), view_count: 4,
    created_at: new Date(Date.now() - 20 * 86_400_000).toISOString(), last_viewed_at: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  });
  return `/familie/${token}`;
}
