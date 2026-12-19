// Beispieldaten für Runde 4 Coach (Zufriedenheits-Puls, Bewertungs-Anfragen) in der Demo-Organisation; nur lokal, fiktiv.
const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const ago = (d, h = 10) => new Date(Date.now() - d * 86_400_000 - h * 3_600_000).toISOString();

const COMMENTS = {
  de: ["Die Trainingspläne passen perfekt, danke!", "Mehr Abwechslung bei den Rezepten wäre super.", null, "Antworten kommen manchmal spät.", "Bin sehr zufrieden!", null],
  en: ["The training plans fit perfectly, thanks!", "More variety in the recipes would be great.", null, "Replies sometimes come late.", "Very happy!", null],
  tr: ["Antrenman planları mükemmel uyuyor, teşekkürler!", "Tariflerde daha fazla çeşitlilik harika olurdu.", null, "Yanıtlar bazen geç geliyor.", "Çok memnunum!", null],
};
const SCORES = [10, 8, 9, 5, 10, 7];
const MILESTONES = [["weeks_12", "requested", 3], ["workouts_50", "requested", 9], ["goal", "exists", 20]];

const BLOCK2 = { de: "Ganzkörper Block 2", en: "Full body block 2", tr: "Tüm vücut blok 2" };

/** Zielplan für den Sammel-Planwechsel: veröffentlichte Vorlage „Block 2“ (Kopie des Demo-Programms, als Coach angelegt). */
async function ensureBlock2(admin, org) {
  const names = Object.values(BLOCK2);
  const have = must(await admin.from("workout_programs").select("id").eq("organization_id", org).in("name", names).is("archived_at", null).limit(1), "block2");
  if (have.length || !process.env.DEMO_PASSWORD) return;
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  must(await sb.auth.signInWithPassword({ email: "coach@demo.coachwerk.invalid", password: process.env.DEMO_PASSWORD }), "coach login");
  const src = must(await admin.from("workout_programs").select("id").eq("organization_id", org).is("client_id", null).eq("is_template", false).is("archived_at", null).order("created_at").limit(1).single(), "source");
  const copy = must(await sb.rpc("duplicate_workout_program", { p_program: src.id, p_name: BLOCK2.de, p_is_template: true, p_client: null }), "duplicate");
  const ver = must(await admin.from("workout_program_versions").select("id").eq("program_id", copy).eq("status", "draft").single(), "draft");
  must(await sb.rpc("publish_program_version", { p_version: ver.id, p_effective_from: new Date().toISOString().slice(0, 10) }), "publish");
}

export async function seedCoachS3(admin, { org, locale = "de", lenaId }) {
  await ensureBlock2(admin, org);
  must(await admin.from("workout_programs").update({ name: BLOCK2[locale] ?? BLOCK2.de }).eq("organization_id", org).in("name", Object.values(BLOCK2)), "block2 name");
  must(await admin.from("coach_feedback_settings").upsert({ organization_id: org, review_enabled: true, review_milestones: ["goal", "workouts_50", "weeks_12"], pulse_enabled: true, pulse_weeks: 8 }, { onConflict: "organization_id" }), "settings");
  const clients = must(await admin.from("clients").select("id").eq("organization_id", org).eq("status", "active").order("created_at").limit(7), "clients");
  const ids = clients.map((c) => c.id);
  must(await admin.from("client_pulses").delete().eq("organization_id", org), "pulses delete");
  must(await admin.from("review_milestone_log").delete().eq("organization_id", org), "log delete");
  const comments = COMMENTS[locale] ?? COMMENTS.de;
  const rows = ids.filter((id) => id !== lenaId).map((id, i) => ({
    organization_id: org, client_id: id, asked_at: ago(i * 3 + 2), score: SCORES[i % SCORES.length], comment: comments[i % comments.length], answered_at: ago(i * 3 + 1),
  }));
  if (rows.length) must(await admin.from("client_pulses").insert(rows), "pulses");
  // Lena: offene Frage (für die Kunden-Startseite)
  if (lenaId) must(await admin.from("client_pulses").insert({ organization_id: org, client_id: lenaId, asked_at: ago(0, 1) }), "open pulse");
  const logRows = ids.slice(0, MILESTONES.length).map((id, i) => ({ organization_id: org, client_id: id, milestone: MILESTONES[i][0], result: MILESTONES[i][1], created_at: ago(MILESTONES[i][2]) }));
  if (logRows.length) must(await admin.from("review_milestone_log").insert(logRows), "log");
}
