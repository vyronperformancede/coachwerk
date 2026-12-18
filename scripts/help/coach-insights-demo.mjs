// Beispieldaten für Coach-Einblicke (Kapazität, Plan-Wirksamkeit, Klienten-Zwillinge), Zielvertrag und
// Ergebnis-Siegel in der Demo-Organisation (Hilfe-Screenshots, Funktionsvideos; nur lokal, fiktiv).
import { SITE } from "./lead-quiz-demo.mjs";
import { randomUUID } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const addDays = (d, n) => iso(Date.parse(`${d}T12:00:00Z`) + n * DAY);

const TEXT = {
  de: { t1: "Ganzkörper Einsteiger (Demo)", t2: "Oberkörper/Unterkörper (Demo)", lose: "Abnehmen und fitter werden", strength: "Kraft aufbauen",
    ci: "Wöchentlicher Check-in", contract: "Fit für den Sommer", goal: "Lena nimmt bis Ende März 5 kg ab und trainiert 3× pro Woche. Ich gebe innerhalb von 48 Stunden Feedback auf jeden Check-in.",
    m1: "Erste 2 kg", m2: "Taille unter 76 cm", m3: "Zielgewicht" },
  en: { t1: "Full body beginner (demo)", t2: "Upper/lower (demo)", lose: "Lose weight and get fitter", strength: "Build strength",
    ci: "Weekly check-in", contract: "Fit for summer", goal: "Lena loses 5 kg by the end of March and trains 3× per week. I give feedback on every check-in within 48 hours.",
    m1: "First 2 kg", m2: "Waist under 76 cm", m3: "Target weight" },
  tr: { t1: "Tüm vücut başlangıç (demo)", t2: "Üst/alt vücut (demo)", lose: "Kilo vermek ve formda olmak", strength: "Güç kazanmak",
    ci: "Haftalık check-in", contract: "Yaza formda gir", goal: "Lena mart sonuna kadar 5 kg verir ve haftada 3 kez antrenman yapar. Her check-in'e 48 saat içinde geri bildirim veririm.",
    m1: "İlk 2 kg", m2: "Bel 76 cm altı", m3: "Hedef kilo" },
};

// Frühere Kunden: Profil, Startgewicht, kg-Verlauf in 12 Wochen, Vorlage
const PAST = [
  ["Anna", 1988, "beginner", "lose", 84, -4.6, 1], ["David", 1990, "intermediate", "strength", 78, 1.2, 2],
  ["Markus", 1985, "beginner", "lose", 92, -5.8, 1], ["Paul", 1987, "beginner", "lose", 88, -3.9, 1],
  ["Sophie", 1992, "intermediate", "lose", 71, -3.1, 2], ["Nora", 1991, "beginner", "lose", 80, -4.2, 1],
];

export async function seedCoachInsights(admin, { demoOrg, coachUserId, locale = "de", today = iso(Date.now()) }) {
  const tx = TEXT[locale] ?? TEXT.de;
  const clients = must(await admin.from("clients").select("id, first_name, coaching_start, created_at").eq("organization_id", demoOrg), "clients");
  const byName = (n) => clients.find((c) => c.first_name === n && c.coaching_start);
  // Vorlagen (wiederverwenden über Namen in allen Sprachen)
  const allNames = Object.values(TEXT).flatMap((x) => [x.t1, x.t2]);
  const old = must(await admin.from("workout_programs").select("id").eq("organization_id", demoOrg).in("name", allNames).is("client_id", null), "old tpl");
  if (old.length) {
    const copies = must(await admin.from("workout_programs").select("id").in("derived_from", old.map((o) => o.id)), "copies");
    if (copies.length) {
      await admin.from("program_assignments").delete().in("program_id", copies.map((c) => c.id));
      await admin.from("workout_programs").delete().in("id", copies.map((c) => c.id));
    }
    await admin.from("workout_programs").delete().in("id", old.map((o) => o.id));
  }
  const tpl = [randomUUID(), randomUUID()];
  must(await admin.from("workout_programs").insert([
    { id: tpl[0], organization_id: demoOrg, name: tx.t1, is_template: true, created_by: coachUserId },
    { id: tpl[1], organization_id: demoOrg, name: tx.t2, is_template: true, created_by: coachUserId },
  ]), "templates");

  for (const [name, year, exp, goal, kg, delta, t] of PAST) {
    const c = byName(name);
    if (!c) continue;
    const start = c.coaching_start;
    must(await admin.from("clients").update({ goals: tx[goal], training_experience: exp, birth_date: `${year}-05-14` }).eq("id", c.id), "profile");
    await admin.from("body_measurements").delete().eq("client_id", c.id).eq("metric_key", "weight");
    const weights = Array.from({ length: 7 }, (_, k) => ({ id: randomUUID(), organization_id: demoOrg, client_id: c.id, metric_key: "weight",
      measured_on: addDays(start, k * 14), value: Math.round((kg + (delta * k) / 6 + ((k % 2) * 0.2)) * 10) / 10 })).filter((w) => w.measured_on <= today);
    must(await admin.from("body_measurements").insert(weights), "weights");
    const copy = randomUUID();
    must(await admin.from("workout_programs").insert({ id: copy, organization_id: demoOrg, name: t === 1 ? tx.t1 : tx.t2, client_id: c.id, derived_from: tpl[t - 1], created_by: coachUserId }), "copy");
    must(await admin.from("program_assignments").insert({ id: randomUUID(), organization_id: demoOrg, program_id: copy, client_id: c.id, start_date: start, end_date: addDays(start, 84) < today ? addDays(start, 84) : null, status: "completed" }), "assign");
    // Check-ins der letzten 12 Wochen (wöchentlich, gelegentlich verpasst)
    await admin.from("checkins").delete().eq("client_id", c.id).like("title", "%(demo)%");
    const cis = Array.from({ length: 12 }, (_, k) => addDays(today, -7 * (k + 1))).map((d, k) => ({
      id: randomUUID(), organization_id: demoOrg, client_id: c.id, title: `${tx.ci} (demo)`, questions: [{ key: "notes", help: null, kind: "long_text", label: tx.ci, config: {}, required: false, metric_key: null }], due_date: d,
      status: (k + name.length) % 7 === 0 ? "open" : "reviewed", submitted_at: (k + name.length) % 7 === 0 ? null : `${d}T09:00:00Z`,
    }));
    must(await admin.from("checkins").insert(cis), "checkins");
    // Abgeschlossene Trainings (2–4 pro Woche je nach Vorlage) für die Plan-Wirksamkeit
    await admin.from("workout_sessions").delete().eq("client_id", c.id).like("notes", "%demo-coach-insights%");
    const perWeek = t === 1 ? 3 : 2 + (name.length % 2);
    const sess = [];
    for (let w = 0; w < 12; w++) for (let k = 0; k < perWeek; k++) {
      const d = addDays(start, w * 7 + k * 2);
      if (d > today) continue;
      sess.push({ id: randomUUID(), organization_id: demoOrg, client_id: c.id, title: t === 1 ? tx.t1 : tx.t2, status: "completed", started_at: `${d}T17:00:00Z`, finished_at: `${d}T18:00:00Z`, notes: "demo-coach-insights" });
    }
    if (sess.length) must(await admin.from("workout_sessions").insert(sess), "sessions");
  }

  // Lena: Profil wie die Abnehm-Kunden, Zielvertrag (vom Coach unterschrieben, Bestätigung offen)
  const lena = clients.find((c) => c.first_name === "Lena");
  if (lena) {
    must(await admin.from("clients").update({ goals: tx.lose, training_experience: "beginner", birth_date: "1989-03-02" }).eq("id", lena.id), "lena");
    const coachName = (await admin.from("profiles").select("full_name").eq("id", coachUserId).maybeSingle()).data?.full_name ?? null;
    await admin.from("goal_contracts").delete().eq("client_id", lena.id);
    const { data: w } = await admin.from("body_measurements").select("value").eq("client_id", lena.id).eq("metric_key", "weight").order("measured_on", { ascending: false }).limit(1);
    const now = w?.[0] ? Number(w[0].value) : 66;
    must(await admin.from("goal_contracts").insert({
      id: randomUUID(), organization_id: demoOrg, client_id: lena.id, title: tx.contract, goal: tx.goal, start_date: addDays(today, -21), end_date: addDays(today, 100),
      coach_signed_by: coachUserId, coach_signed_name: coachName, coach_signed_at: new Date(Date.now() - 21 * DAY).toISOString(),
      milestones: [
        { label: tx.m1, metric_key: "weight", start: Math.round((now + 2.4) * 10) / 10, target: Math.round((now + 0.4) * 10) / 10, due: addDays(today, -3) },
        { label: tx.m2, metric_key: "waist", start: 80, target: 76, due: addDays(today, 40) },
        { label: tx.m3, metric_key: "weight", start: Math.round((now + 2.4) * 10) / 10, target: Math.round((now - 2.6) * 10) / 10, due: addDays(today, 100) },
      ],
    }), "contract");
    await admin.from("body_measurements").delete().eq("client_id", lena.id).eq("metric_key", "waist").eq("measured_on", today);
    must(await admin.from("body_measurements").insert({ id: randomUUID(), organization_id: demoOrg, client_id: lena.id, metric_key: "waist", measured_on: today, value: 78.5 }), "waist");
  }
  // Ergebnis-Siegel auf der Demo-Website einschalten
  const site = SITE[locale] ?? SITE.de;
  await admin.from("coach_sites").update({ show_results_seal: true, headline: site.headline, about: site.about }).eq("organization_id", demoOrg);
}
