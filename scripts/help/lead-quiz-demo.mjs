// Beispieldaten fürs Lead-Quiz (Hilfe-Screenshots, Funktionsvideos): veröffentlichte Demo-Website mit aktivem Quiz
// und drei fiktiven Quiz-Interessenten (heiß, warm, kalt). Nur lokal, wiederholbar (feste IDs).

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const HOUR = 3_600_000;

const MIA = "1ead0012-0000-4000-8000-00000000a001";
export const SITE = {
  de: { headline: "Online-Coaching für Kraft und Figur", about: "Ich begleite dich mit Training, Ernährung und wöchentlichen Check-ins, online und in Berlin.", message: "Am liebsten abends anrufen, danke!" },
  en: { headline: "Online coaching for strength and shape", about: "I guide you with training, nutrition and weekly check-ins, online and in Berlin.", message: "Please call in the evening, thanks!" },
  tr: { headline: "Güç ve form için online koçluk", about: "Antrenman, beslenme ve haftalık check-in'lerle online ve Berlin'de yanındayım.", message: "Lütfen akşam ara, teşekkürler!" },
};
const LEADS = [
  { id: MIA, first_name: "Mia", last_name: "Hoffmann", phone: "0151 2345678", hours: 1,
    a: { goal: "fat_loss", level: "beginner", days: "3", place: "home", obstacle: "motivation", start: "now" }, message: true },
  { id: "1ead0012-0000-4000-8000-00000000a002", first_name: "Jonas", last_name: "Weber", phone: null, hours: 20,
    a: { goal: "muscle_gain", level: "intermediate", days: "4", place: "gym", obstacle: "nutrition", start: "month" } },
  { id: "1ead0012-0000-4000-8000-00000000a003", first_name: "Selin", last_name: "Kaya", phone: null, hours: 50,
    a: { goal: "fitness", level: "beginner", days: "2", place: "outdoor", obstacle: "time", start: "later" } },
];

/** Website veröffentlichen, Quiz einschalten, Quiz-Interessenten neu anlegen. Gibt die ID des „heißen“ Interessenten zurück. */
export async function seedLeadQuiz(sb, { org, locale = "de" }) {
  const t = SITE[locale] ?? SITE.de;
  const imprint = "Demo Coaching\nMusterstraße 1\n10115 Berlin";
  const cur = (await sb.from("coach_sites").select("organization_id").eq("organization_id", org).maybeSingle()).data;
  if (cur) must(await sb.from("coach_sites").update({ headline: t.headline, about: t.about, published: true, imprint }).eq("organization_id", org), "Website");
  else must(await sb.from("coach_sites").insert({ organization_id: org, headline: t.headline, about: t.about, published: true, formats: ["online"], imprint }), "Website");
  must(await sb.from("lead_quizzes").upsert({ organization_id: org, enabled: true, headline: null, intro: null }), "Quiz");
  await sb.from("leads").delete().in("id", LEADS.map((l) => l.id));
  must(await sb.from("leads").insert(LEADS.map((l) => ({
    id: l.id, organization_id: org, status: "new", first_name: l.first_name, last_name: l.last_name, phone: l.phone,
    email: `${l.first_name.toLowerCase()}@example.invalid`, source: "quiz", privacy_consent_at: new Date(Date.now() - l.hours * HOUR).toISOString(),
    created_at: new Date(Date.now() - l.hours * HOUR).toISOString(),
    answers: { ...Object.fromEntries(Object.entries(l.a).map(([k, v]) => [`quiz_${k}`, v])), ...(l.message ? { message: t.message } : {}) },
  }))), "Interessenten");
  must(await sb.from("lead_activities").insert(LEADS.map((l) => ({ organization_id: org, lead_id: l.id, kind: "system", body: "quiz_submitted",
    created_at: new Date(Date.now() - l.hours * HOUR).toISOString() }))), "Aktivitäten");
  return MIA;
}
