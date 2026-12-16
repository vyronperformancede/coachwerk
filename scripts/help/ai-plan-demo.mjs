// Beispieldaten für den KI-Planentwurf (Hilfe-Screenshots und Funktionsvideos; nur lokal, fiktiv):
// Schalter an, Funktion + KI-Kontingent für die Demo-Organisation, Abo aktiv, Aktivierung durch die Organisation,
// Anamnesebogen, Körperdaten und Einwilligung der Demo-Kundin Lena.
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

const ANAMNESIS = {
  de: {
    goals: "Muskeln aufbauen, straffer werden und im Alltag fitter sein. Langfristig 3–4 kg Muskelmasse.",
    available_times: "Mo, Mi, Fr abends ab 18 Uhr, ca. 60 Minuten",
    equipment: "Fitnessstudio mit Kurzhanteln, Kabelzug und Maschinen",
    nutrition_preferences: "Vegetarisch, leichte Laktoseunverträglichkeit",
    restrictions: "Linkes Knie: Meniskus-Operation vor 2 Jahren, tiefe Kniebeugen sind unangenehm",
  },
  en: {
    goals: "Build muscle, tone up and feel fitter in everyday life. Long term 3–4 kg of muscle.",
    available_times: "Mon, Wed, Fri evenings from 6 pm, about 60 minutes",
    equipment: "Gym with dumbbells, cable machine and machines",
    nutrition_preferences: "Vegetarian, mild lactose intolerance",
    restrictions: "Left knee: meniscus surgery 2 years ago, deep squats feel uncomfortable",
  },
  tr: {
    goals: "Kas kazanmak, sıkılaşmak ve günlük hayatta daha zinde olmak. Uzun vadede 3–4 kg kas.",
    available_times: "Pzt, Çar, Cum akşam 18'den sonra, yaklaşık 60 dakika",
    equipment: "Dambıl, kablo istasyonu ve makineli spor salonu",
    nutrition_preferences: "Vejetaryen, hafif laktoz intoleransı",
    restrictions: "Sol diz: 2 yıl önce menisküs ameliyatı, derin squat rahatsız ediyor",
  },
};

/** @param opts.consent Einwilligung erteilt (false: Hinweis „Einwilligung fehlt“ zeigen) */
export async function prepareAiPlan(admin, { demoOrg, locale = "de", consent = true, email = "kundin1@demo.coachwerk.invalid" }) {
  must(await admin.from("feature_flags").update({ enabled: true }).eq("key", "module.ai_plan_draft"), "Schalter");
  const cur = (await admin.from("organization_entitlement_overrides").select("extra_features").eq("organization_id", demoOrg).maybeSingle()).data;
  const extra = [...new Set([...(cur?.extra_features ?? []), "nutrition", "ai_plan_draft"])];
  must(await admin.from("organization_entitlement_overrides").upsert({ organization_id: demoOrg, extra_features: extra, ai_requests_month: 300 }), "Freischaltung");
  await admin.from("subscriptions").update({ status: "active", trial_end: null }).eq("organization_id", demoOrg);
  const owner = must(await admin.from("organization_members").select("user_id").eq("organization_id", demoOrg).eq("role", "owner").limit(1).single(), "Inhaber");
  must(await admin.from("organization_ai_settings").upsert({ organization_id: demoOrg, plan_draft_enabled: true, changed_by: owner.user_id }), "Aktivierung");
  await admin.from("ai_usage_events").delete().eq("organization_id", demoOrg);

  const users = must(await admin.auth.admin.listUsers({ perPage: 1000 }), "Konten").users;
  const user = users.find((u) => u.email === email);
  if (!user) throw new Error(`Konto ${email} fehlt (pnpm demo:seed)`);
  const client = must(await admin.from("clients").select("id, organization_id").eq("user_id", user.id).eq("organization_id", demoOrg).single(), "Kundin");
  const a = ANAMNESIS[locale] ?? ANAMNESIS.de;
  await admin.from("onboarding_responses").delete().eq("client_id", client.id);
  must(await admin.from("onboarding_responses").insert({
    organization_id: demoOrg, client_id: client.id, goals: a.goals, experience: "beginner", training_days: 3, available_times: a.available_times,
    facilities: ["gym"], equipment: a.equipment, nutrition_preferences: a.nutrition_preferences, restrictions: a.restrictions, health_consent_at: new Date().toISOString(),
  }), "Anamnese");
  must(await admin.from("clients").update({ birth_date: "1995-04-12" }).eq("id", client.id), "Geburtsdatum");
  await admin.from("body_measurements").delete().eq("client_id", client.id).in("metric_key", ["height"]);
  const today = new Date().toISOString().slice(0, 10);
  const hasWeight = (await admin.from("body_measurements").select("id").eq("client_id", client.id).eq("metric_key", "weight").limit(1)).data?.length;
  const rows = [{ id: randomUUID(), organization_id: demoOrg, client_id: client.id, metric_key: "height", measured_on: today, value: 168 }];
  if (!hasWeight) rows.push({ id: randomUUID(), organization_id: demoOrg, client_id: client.id, metric_key: "weight", measured_on: today, value: 64.5 });
  must(await admin.from("body_measurements").insert(rows), "Körperdaten");

  const doc = must(await admin.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_plan_draft").single(), "Einwilligungstext");
  await admin.from("consent_records").delete().eq("user_id", user.id).eq("consent_document_id", doc.id);
  if (consent) must(await admin.from("consent_records").insert({ user_id: user.id, consent_document_id: doc.id, granted: true, source: "web" }), "Einwilligung");
  return { clientId: client.id };
}
