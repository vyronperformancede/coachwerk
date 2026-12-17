// Beispieldaten für den Check-in per Sprache (Hilfe-Screenshots, Funktionsvideos; nur lokal, fiktiv, wiederholbar):
// Schalter an, Funktion für die Demo-Organisation, Aktivierung, Einwilligung von Lena; ein offener Check-in zum Einsprechen
// und ein eingereichter mit Zusammenfassung für die Coach-Ansicht – jeweils in der Aufnahmesprache.
// Das Ausfüllen übernimmt der lokale KI-Ersatz (node tests/e2e/support/fake-anthropic.mjs 4010).
import { VOICE_TRANSCRIPT, voiceAiResponse } from "../../tests/e2e/support/voice-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
export const VOICE_IDS = { open: "5e1ce0c1-0000-4000-8000-00000000c101", submitted: "5e1ce0c1-0000-4000-8000-00000000c102" };

const LABELS = {
  de: { title: "Wöchentlicher Check-in", weight: "Körpergewicht", training_adherence: "Trainingsbeteiligung", nutrition_adherence: "Ernährungsumsetzung", sleep_hours: "Schlafdauer pro Nacht (Durchschnitt)", sleep_quality: "Schlafqualität", energy: "Energielevel", stress: "Stresslevel", steps: "Schritte pro Tag (Durchschnitt)", photo_front: "Fortschrittsbild vorne", week_review: "Wie lief deine Woche?" },
  en: { title: "Weekly check-in", weight: "Body weight", training_adherence: "Training adherence", nutrition_adherence: "Nutrition adherence", sleep_hours: "Sleep per night (average)", sleep_quality: "Sleep quality", energy: "Energy level", stress: "Stress level", steps: "Steps per day (average)", photo_front: "Progress photo front", week_review: "How was your week?" },
  tr: { title: "Haftalık check-in", weight: "Vücut ağırlığı", training_adherence: "Antrenmana katılım", nutrition_adherence: "Beslenmeye uyum", sleep_hours: "Gecelik uyku (ortalama)", sleep_quality: "Uyku kalitesi", energy: "Enerji seviyesi", stress: "Stres seviyesi", steps: "Günlük adım (ortalama)", photo_front: "İlerleme fotoğrafı önden", week_review: "Haftan nasıl geçti?" },
};
const scale = { min: 1, max: 10, step: 1 };
const SHAPE = [
  ["weight", "number", { min: 20, max: 400, step: 0.1, unit: "kg" }, true], ["training_adherence", "scale", scale], ["nutrition_adherence", "scale", scale],
  ["sleep_hours", "number", { min: 0, max: 24, step: 0.5, unit: "h" }], ["sleep_quality", "scale", scale], ["energy", "scale", scale], ["stress", "scale", scale],
  ["steps", "number", { min: 0, max: 100000, step: 1 }], ["photo_front", "photo", {}], ["week_review", "long_text", {}],
];
const questions = (l) => SHAPE.map(([key, kind, config, required]) => ({ key, kind, label: l[key], required: !!required, config, metric_key: null }));
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Freischaltung + zwei Check-ins von Lena in der Aufnahmesprache. */
export async function prepareVoiceCheckin(sb, { org, locale = "de" }) {
  const l = LABELS[locale] ?? LABELS.de;
  must(await sb.from("feature_flags").update({ enabled: true }).eq("key", "module.ai_voice_checkin"), "Schalter");
  const cur = (await sb.from("organization_entitlement_overrides").select("extra_features").eq("organization_id", org).maybeSingle()).data;
  must(await sb.from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: [...new Set([...(cur?.extra_features ?? []), "ai_voice_checkin"])], ai_requests_month: 300 }), "Freischaltung");
  await sb.from("subscriptions").update({ status: "active", trial_end: null }).eq("organization_id", org);
  const owner = must(await sb.from("organization_members").select("user_id").eq("organization_id", org).eq("role", "owner").limit(1).single(), "Inhaber");
  must(await sb.from("organization_ai_settings").upsert({ organization_id: org, voice_checkin_enabled: true, changed_by: owner.user_id }), "Aktivierung");
  const lena = must(await sb.from("clients").select("id, user_id").eq("organization_id", org).eq("first_name", "Lena").single(), "Lena");
  const doc = must(await sb.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_voice_checkin").single(), "Einwilligungstext");
  if (!(await sb.from("consent_records").select("id").eq("user_id", lena.user_id).eq("consent_document_id", doc.id).is("withdrawn_at", null).limit(1)).data?.length) {
    must(await sb.from("consent_records").insert({ user_id: lena.user_id, consent_document_id: doc.id, granted: true, source: "web" }), "Einwilligung");
  }
  await sb.from("ai_usage_events").delete().eq("organization_id", org).eq("feature", "voice_checkin");

  // Offener Check-in (zum Einsprechen) und ein eingereichter mit Zusammenfassung
  await sb.from("checkins").delete().in("id", Object.values(VOICE_IDS));
  const qs = questions(l);
  must(await sb.from("checkins").insert([
    { id: VOICE_IDS.open, organization_id: org, client_id: lena.id, title: l.title, questions: qs, due_date: day(2), status: "open" },
    { id: VOICE_IDS.submitted, organization_id: org, client_id: lena.id, title: l.title, questions: qs, due_date: day(-7), status: "submitted",
      submitted_at: new Date(Date.now() - 7 * 86_400_000).toISOString(), client_note: voiceAiResponse(locale, "").note },
  ]), "Check-ins");
  const out = voiceAiResponse(locale, qs.map((q) => `key=${q.key}`).join("\n"));
  const byKey = Object.fromEntries(qs.map((q) => [q.key, q]));
  must(await sb.from("checkin_answers").insert(out.answers.map((a) => {
    const q = byKey[a.key];
    const base = { checkin_id: VOICE_IDS.submitted, question_key: a.key, organization_id: org, client_id: lena.id, kind: q.kind, metric_key: null };
    return q.kind === "long_text" ? { ...base, value_text: a.value } : { ...base, value_number: Number(a.value) };
  })), "Antworten");
  must(await sb.from("checkin_voice_notes").insert({
    checkin_id: VOICE_IDS.submitted, organization_id: org, client_id: lena.id, transcript: VOICE_TRANSCRIPT[locale] ?? VOICE_TRANSCRIPT.de,
    summary: out.summary, points: out.points, filled_keys: out.answers.map((a) => a.key),
  }), "Zusammenfassung");
  return VOICE_IDS;
}
