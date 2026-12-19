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

export async function seedCoachS3(admin, { org, locale = "de", lenaId }) {
  must(await admin.from("coach_feedback_settings").upsert({ organization_id: org, review_enabled: true, review_milestones: ["goal", "workouts_50", "weeks_12"], pulse_enabled: true, pulse_weeks: 8 }, { onConflict: "organization_id" }), "settings");
  const clients = must(await admin.from("clients").select("id").eq("organization_id", org).eq("status", "active").not("user_id", "is", null).order("created_at").limit(6), "clients");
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
