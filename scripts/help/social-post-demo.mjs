// Beispieldaten für den Erfolgspost (Hilfe-Screenshots, Funktionsvideos): Lena gibt einen Erfolgspost frei,
// mit zwei fiktiven Vorher/Nachher-Bildern (gezeichnete Silhouetten, keine echten Personen), einem
// Gewichtsverlauf und einem Zitat. Nur lokal, wiederholbar (alte Beispieldaten werden ersetzt).
import { randomUUID } from "node:crypto";
import sharp from "sharp";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const dayAgo = (d) => new Date(Date.now() - d * DAY).toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

const QUOTES = {
  de: "Ich hätte nie gedacht, dass Training so viel Spaß machen kann. Danke für die Geduld!",
  en: "I never thought training could be this much fun. Thanks for your patience!",
  tr: "Antrenmanın bu kadar keyifli olabileceğini hiç düşünmezdim. Sabrın için teşekkürler!",
};

/** Stilisierte Figur (Silhouette) vor Studio-Hintergrund; `w` = Breite des Rumpfs (vorher breiter). */
export function figure(w, tone) {
  const cx = 450, waist = w * 0.78;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">
    <defs><radialGradient id="bg" cx="50%" cy="35%" r="75%"><stop offset="0%" stop-color="${tone}"/><stop offset="100%" stop-color="#1b1c20"/></radialGradient>
    <linearGradient id="body" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#2c2e34"/><stop offset="50%" stop-color="#4a4d55"/><stop offset="100%" stop-color="#2c2e34"/></linearGradient></defs>
    <rect width="900" height="1200" fill="url(#bg)"/>
    <rect y="1040" width="900" height="160" fill="#141518"/>
    <circle cx="${cx}" cy="210" r="78" fill="url(#body)"/>
    <rect x="${cx - 34}" y="270" width="68" height="60" rx="20" fill="url(#body)"/>
    <path d="M ${cx - w / 2 - 40} 340 Q ${cx} 300 ${cx + w / 2 + 40} 340 L ${cx + waist / 2} 640 Q ${cx} 660 ${cx - waist / 2} 640 Z" fill="url(#body)"/>
    <path d="M ${cx - w / 2 - 40} 345 L ${cx - w / 2 - 95} 640 L ${cx - w / 2 - 55} 650 L ${cx - w / 2 + 5} 420 Z" fill="url(#body)"/>
    <path d="M ${cx + w / 2 + 40} 345 L ${cx + w / 2 + 95} 640 L ${cx + w / 2 + 55} 650 L ${cx + w / 2 - 5} 420 Z" fill="url(#body)"/>
    <path d="M ${cx - waist / 2} 630 Q ${cx} 700 ${cx + waist / 2} 630 L ${cx + waist / 2 - 6} 720 L ${cx + 22} 1040 L ${cx + 80} 1040 L ${cx + 8} 730 L ${cx - 8} 730 L ${cx - 80} 1040 L ${cx - 22} 1040 L ${cx - waist / 2 + 6} 720 Z" fill="url(#body)"/>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
}

export async function seedSocialPost(sb, { org, locale = "de" }) {
  const lena = must(await sb.from("clients").select("id, user_id").eq("organization_id", org).eq("first_name", "Lena").single(), "Lena");
  await sb.from("organizations").update({ accent_color: "#CFAE5A" }).eq("id", org);

  // Gewichtsverlauf (fiktiv): 72,4 kg → 66,1 kg in gut 9 Wochen
  await sb.from("body_measurements").delete().eq("client_id", lena.id).eq("metric_key", "weight");
  const weights = [[64, 72.4], [57, 71.8], [50, 71.1], [43, 70.2], [36, 69.6], [29, 68.7], [22, 68.1], [15, 67.2], [8, 66.8], [1, 66.1]];
  must(await sb.from("body_measurements").insert(weights.map(([d, v]) => ({
    id: randomUUID(), organization_id: org, client_id: lena.id, metric_key: "weight", value: v, measured_on: dayAgo(d), source: "manual", created_by: lena.user_id,
  }))), "Gewicht");
  await sb.from("clients").update({ coaching_start: dayAgo(64) }).eq("id", lena.id);

  // Zwei Fortschrittsbilder mit Veröffentlichungs-Erlaubnis
  const old = must(await sb.from("progress_photos").select("file_id").eq("client_id", lena.id), "alte Fotos");
  for (const p of old) {
    const f = (await sb.from("files").select("path").eq("id", p.file_id).maybeSingle()).data;
    if (f) await sb.storage.from("client-files").remove([f.path]);
    await sb.from("files").delete().eq("id", p.file_id);
  }
  for (const [d, w, tone] of [[63, 330, "#3a3d46"], [2, 250, "#3f3a30"]]) {
    const id = randomUUID();
    const bytes = await figure(w, tone);
    const path = `${org}/${lena.id}/progress_photo/${id}.jpg`;
    must(await sb.from("files").insert({ id, organization_id: org, client_id: lena.id, uploaded_by: lena.user_id, purpose: "progress_photo", path, mime_type: "image/jpeg", size_bytes: bytes.length, width: 900, height: 1200 }), "Datei");
    must(await sb.storage.from("client-files").upload(path, bytes, { contentType: "image/jpeg", upsert: true }), "Upload");
    must(await sb.from("files").update({ status: "ready" }).eq("id", id), "Status");
    must(await sb.from("progress_photos").insert({ organization_id: org, client_id: lena.id, file_id: id, view: "front", taken_on: dayAgo(d), created_by: lena.user_id }), "Foto");
    // Erlaubnis wie durch Lena selbst (beim Einfügen nur durch den Kunden setzbar, danach auch als Systemprozess)
    must(await sb.from("progress_photos").update({ publication_consent_at: new Date().toISOString() }).eq("file_id", id), "Foto-Erlaubnis");
  }

  // Freigabe von Lena (alles außer nichts; Zitat in der Aufnahmesprache)
  await sb.from("client_social_consents").delete().eq("client_id", lena.id);
  must(await sb.from("client_social_consents").insert({
    organization_id: org, client_id: lena.id, status: "granted", allow_photos: true, allow_weight: true, allow_strength: true, allow_training: true,
    quote: QUOTES[locale] ?? QUOTES.de, name_mode: "first_initial", display_name: "Lena M.", consent_at: new Date().toISOString(), requested_at: new Date(Date.now() - 2 * DAY).toISOString(),
  }), "Freigabe");
  return { clientId: lena.id };
}

/** Zitat in der Aufnahmesprache (Freigabe bleibt bestehen). */
export async function localizeSocialPost(sb, { org, locale }) {
  const lena = must(await sb.from("clients").select("id").eq("organization_id", org).eq("first_name", "Lena").single(), "Lena");
  await sb.from("client_social_consents").update({ quote: QUOTES[locale] ?? QUOTES.de }).eq("client_id", lena.id);
}

// Direkt ausführbar: node scripts/help/social-post-demo.mjs [de|en|tr]
if (import.meta.url === `file://${process.argv[1]}`) {
  const { createClient } = await import("@supabase/supabase-js");
  const { readFileSync } = await import("node:fs");
  const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Nur gegen den lokalen Stack");
  const sb = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const org = must(await sb.from("organizations").select("id").eq("name", "Demo Coaching").single(), "Demo-Organisation").id;
  console.log(await seedSocialPost(sb, { org, locale: process.argv[2] ?? "de" }));
}
