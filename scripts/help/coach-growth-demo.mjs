// Beispieldaten für Warteliste, Kunden werben Kunden und Erfolgs-Galerie (Runde 3, R3b). Nur lokal, fiktiv, wiederholbar.
import { SITE } from "./lead-quiz-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;

const T = {
  de: {
    note: "Ich bin bis Februar ausgebucht. Trag dich ein, ich melde mich, sobald ein Platz frei wird.",
    reward: "1 Monat Coaching gratis",
    goals: ["Nach der Babypause wieder fit werden", "10 kg abnehmen bis zum Sommer", "Ersten Klimmzug schaffen", "Rücken stärken, viel Büroarbeit"],
    quotes: { Lena: "Ich hätte nie gedacht, dass ich Training mal vermisse, wenn ich es auslasse.", Anna: "Endlich ein Plan, der zu meinem Schichtdienst passt.", Markus: "Nach 40 Wochen fühle ich mich stärker als mit 25." },
  },
  en: {
    note: "I'm fully booked until February. Join the list and I'll get in touch as soon as a spot opens.",
    reward: "1 month of coaching free",
    goals: ["Get fit again after maternity leave", "Lose 10 kg by summer", "Do my first pull-up", "Strengthen my back, lots of desk work"],
    quotes: { Lena: "I never thought I'd miss training when I skip it.", Anna: "Finally a plan that fits my shift work.", Markus: "After 40 weeks I feel stronger than at 25." },
  },
  tr: {
    note: "Şubat'a kadar doluyum. Listeye yazıl, yer açılır açılmaz sana ulaşırım.",
    reward: "1 ay ücretsiz koçluk",
    goals: ["Doğum izninden sonra yeniden forma girmek", "Yaza kadar 10 kg vermek", "İlk barfiksimi çekmek", "Sırtımı güçlendirmek, çok masa başı iş"],
    quotes: { Lena: "Antrenmanı kaçırdığımda özleyeceğimi hiç düşünmezdim.", Anna: "Sonunda vardiyalı işime uyan bir plan.", Markus: "40 hafta sonra kendimi 25 yaşımdakinden daha güçlü hissediyorum." },
  },
};
const WAIT = [["Clara", "Neumeier"], ["Jonas", "Albers"], ["Mira", "Kaya"], ["Felix", "Brandt"]];
const REF = [["Sophie", "Lindner", "won", 18, true], ["Daniel", "Ortmann", "won", 9, false], ["Hannah", "Vogt", "contacted", 3, false], ["Ben", "Kurz", "new", 1, false]];

export async function seedCoachGrowth(admin, { org, locale = "de" }) {
  const t = T[locale] ?? T.de;
  const now = Date.now();
  must(await admin.from("coach_sites").update({ waitlist_enabled: true, waitlist_note: t.note, show_success_gallery: true, headline: (SITE[locale] ?? SITE.de).headline, about: (SITE[locale] ?? SITE.de).about }).eq("organization_id", org), "Website");
  // Warteliste
  await admin.from("leads").delete().eq("organization_id", org).like("email", "%@warteliste.demo.invalid");
  for (const [i, [first, last]] of WAIT.entries()) {
    must(await admin.from("leads").insert({ organization_id: org, status: "waitlist", source: "waitlist", first_name: first, last_name: last,
      email: `${first.toLowerCase()}@warteliste.demo.invalid`, answers: { goal: t.goals[i] }, privacy_consent_at: new Date(now - (12 - i * 3) * DAY).toISOString(),
      created_at: new Date(now - (12 - i * 3) * DAY).toISOString() }), "Warteliste");
  }
  // Kunden werben Kunden
  must(await admin.from("client_referral_programs").upsert({ organization_id: org, enabled: true, reward: t.reward }, { onConflict: "organization_id" }), "Programm");
  const clients = must(await admin.from("clients").select("id, first_name").eq("organization_id", org).in("first_name", ["Lena", "Anna", "Markus"]).eq("status", "active"), "Kunden");
  const byName = Object.fromEntries(clients.map((c) => [c.first_name, c.id]));
  await admin.from("leads").delete().eq("organization_id", org).like("email", "%@empfehlung.demo.invalid");
  const codes = {};
  for (const name of ["Anna", "Markus"]) {
    if (!byName[name]) continue;
    const code = `${name.toUpperCase()}-DEMO`;
    await admin.from("referral_codes").delete().eq("organization_id", org).eq("code", code);
    codes[name] = must(await admin.from("referral_codes").insert({ organization_id: org, code, label: "Kunden werben Kunden", client_id: byName[name] }).select("id").single(), "Code").id;
  }
  for (const [i, [first, last, status, ago, rewarded]] of REF.entries()) {
    const code = codes[i % 2 === 0 ? "Anna" : "Markus"];
    if (!code) continue;
    const at = new Date(now - ago * DAY).toISOString();
    must(await admin.from("leads").insert({ organization_id: org, status, source: "website", first_name: first, last_name: last, email: `${first.toLowerCase()}@empfehlung.demo.invalid`,
      referral_code_id: code, answers: {}, privacy_consent_at: at, created_at: at, reward_given_at: rewarded ? new Date(now - (ago - 4) * DAY).toISOString() : null }), "Empfehlung");
  }
  // Erfolgs-Galerie: Freigaben mit Website-Anzeige
  const rows = [
    ["Lena", { allow_weight: true, allow_training: true, name_mode: "first_initial", display_name: "Lena M." }],
    ["Anna", { allow_training: true, name_mode: "first", display_name: "Anna" }],
    ["Markus", { allow_training: true, name_mode: "first_initial", display_name: "Markus W." }],
  ];
  for (const [i, [name, extra]] of rows.entries()) {
    if (!byName[name]) continue;
    must(await admin.from("client_social_consents").upsert({ organization_id: org, client_id: byName[name], status: "granted", allow_photos: false, allow_weight: false,
      allow_strength: false, allow_training: false, allow_website: true, quote: t.quotes[name], consent_at: new Date(now - (i + 1) * DAY).toISOString(), ...extra }, { onConflict: "client_id" }), "Freigabe");
  }
}
