// Ernährungstagebuch-Beispieldaten für Hilfe-Screenshots und Funktionsvideos (nur lokal, fiktiv).
// Lebensmittel stammen aus der Grunddatenbank (BLS 4.0); Namen und Portionen werden je Aufnahmesprache umgestellt,
// damit Tagebuch und Wochenauswertung in Deutsch, Englisch und Türkisch passende Bezeichnungen zeigen.

/** [BLS-Code, Mahlzeit, Portion (Index in portions), Anzahl] je Tag; Varianten wechseln von Tag zu Tag. */
const MENU = [
  [["C133000", "breakfast", 0, 2], ["M141200", "breakfast", 0, 1], ["F304100", "breakfast", 0, 1], ["C352032", "lunch", 0, 1], ["V416172", "lunch", 0, 1], ["G312100", "lunch", 0, 1], ["B101000", "dinner", 0, 2], ["E111132", "dinner", 0, 2], ["G561100", "dinner", 0, 1], ["F503100", "snack", 0, 1]],
  [["M710100", "breakfast", 0, 1], ["F503100", "breakfast", 0, 1], ["H210100", "breakfast", 0, 1], ["E401032", "lunch", 0, 1], ["T410100", "lunch", 0, 1], ["G312100", "lunch", 0, 1], ["K110132", "dinner", 0, 2], ["M713100", "dinner", 0, 1], ["F110100", "snack", 0, 1]],
  [["B101000", "breakfast", 0, 2], ["E111100", "breakfast", 0, 2], ["G561100", "breakfast", 0, 1], ["C352032", "lunch", 0, 1], ["V416172", "lunch", 0, 1], ["Q120000", "lunch", 1, 1], ["M713100", "dinner", 0, 1], ["F304100", "dinner", 0, 1], ["C532700", "snack", 0, 3]],
];
const CODES = [...new Set(MENU.flat().map(([c]) => c))];
const nameIn = (b, lang) => (lang === "en" ? b.name_en : lang === "tr" ? (b.name_tr ?? b.name_en) : null) ?? b.name_de;
const scaled = (b, g) => {
  const v = (n) => (n === null || n === undefined ? null : Math.round((Number(n) * g) / 10) / 10);
  return { kcal: v(b.kcal), protein_g: v(b.protein_g), carbs_g: v(b.carbs_g), fat_g: v(b.fat_g), fiber_g: v(b.fiber_g) };
};

/** Kalendertag in Europe/Berlin (wie die App), Versatz in Tagen. */
export function berlinDay(offset = 0) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

async function baseFoods(admin) {
  const { data, error } = await admin.from("base_foods")
    .select("source_code, name_de, name_en, name_tr, unit, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, salt_g, portions").in("source_code", CODES);
  if (error) throw new Error(`Grunddatenbank: ${error.message}`);
  return Object.fromEntries(data.map((b) => [b.source_code, b]));
}

/**
 * Legt für die Selbst-Trackerin ein Tagesziel, die Lebensmittel und die Einträge der letzten 6 Tage sowie Mittag- und
 * Abendessen von heute an (Frühstück bleibt frei – das trägt das Funktionsvideo ein).
 */
export async function seedNutrition(admin, { org, clientId, userId, day = berlinDay }) {
  const base = await baseFoods(admin);
  const foodIds = {};
  const foods = CODES.filter((c) => base[c]).map((c) => {
    const b = base[c]; const id = crypto.randomUUID(); foodIds[c] = id;
    return { id, organization_id: org, owner_client_id: clientId, created_by: userId, name: b.name_de, unit: b.unit, kcal: b.kcal, protein_g: b.protein_g,
      carbs_g: b.carbs_g, fat_g: b.fat_g, fiber_g: b.fiber_g, sugar_g: b.sugar_g, salt_g: b.salt_g, serving_size: b.portions[0]?.g ?? null,
      serving_label: b.portions[0]?.de ?? null, portions: b.portions.map((p) => ({ label: p.de, g: p.g })), source: "bls", source_ref: c, source_retrieved_at: new Date().toISOString() };
  });
  let res = await admin.from("foods").insert(foods);
  if (res.error) throw new Error(`Lebensmittel: ${res.error.message}`);
  const logs = []; const water = [];
  for (let i = 6; i >= 0; i--) {
    for (const [c, slot, p, count] of MENU[i % MENU.length]) {
      if (i === 0 && slot === "breakfast") continue;
      if (i === 0 && slot === "snack") continue;
      const b = base[c]; if (!b) continue;
      const portion = b.portions[p]; const g = portion.g * count;
      logs.push({ id: crypto.randomUUID(), organization_id: org, client_id: clientId, log_date: day(-i), slot, food_id: foodIds[c], name: b.name_de,
        amount: g, unit: b.unit, portion_label: `${count} × ${portion.de}`, ...scaled(b, g) });
    }
    water.push({ organization_id: org, client_id: clientId, log_date: day(-i), ml: i === 0 ? 1000 : 1750 + (i % 3) * 250 });
  }
  res = await admin.from("nutrition_logs").insert(logs);
  if (res.error) throw new Error(`Ernährungseinträge: ${res.error.message}`);
  res = await admin.from("water_logs").insert(water);
  if (res.error) throw new Error(`Wasser: ${res.error.message}`);
  res = await admin.from("client_nutrition_settings").upsert({ client_id: clientId, organization_id: org, kcal_goal: 2000, protein_goal_g: 130, carbs_goal_g: 220, fat_goal_g: 65 });
  if (res.error) throw new Error(`Tagesziel: ${res.error.message}`);
}

/** Selbst-Trackerin der Hilfe-Daten (aus .help-shots.json). */
export async function selfClient(admin, email) {
  let uid;
  // Lokal können durch RLS-Tests viele Konten existieren: seitenweise suchen
  for (let page = 1; !uid && page < 50; page++) {
    const users = (await admin.auth.admin.listUsers({ page, perPage: 1000 })).data.users;
    uid = users.find((u) => u.email === email)?.id;
    if (users.length < 1000) break;
  }
  const { data } = await admin.from("clients").select("id, organization_id").eq("user_id", uid).single();
  return data;
}

/** Namen und Portionen der Grunddatenbank-Lebensmittel und ihrer Einträge auf die Aufnahmesprache umstellen. */
export async function localizeNutrition(admin, clientId, locale) {
  const lang = ["en", "tr"].includes(locale) ? locale : "de";
  const { data: foods } = await admin.from("foods").select("id, source_ref").eq("owner_client_id", clientId).eq("source", "bls");
  if (!foods?.length) return;
  const { data: rows } = await admin.from("base_foods").select("source_code, name_de, name_en, name_tr, portions").in("source_code", foods.map((f) => f.source_ref));
  const base = Object.fromEntries((rows ?? []).map((b) => [b.source_code, b]));
  for (const f of foods) {
    const b = base[f.source_ref]; if (!b) continue;
    const name = nameIn(b, lang).slice(0, 160);
    await admin.from("foods").update({ name, serving_label: b.portions[0]?.[lang] ?? null, portions: b.portions.map((p) => ({ label: p[lang], g: p.g })) }).eq("id", f.id);
    const { data: logs } = await admin.from("nutrition_logs").select("id, portion_label").eq("food_id", f.id);
    for (const l of logs ?? []) {
      // „2 × 1 Portion“ → Portion in der Aufnahmesprache (gleiche Grammzahl)
      const m = /^(\d+(?:[.,]\d+)?) × (.+)$/.exec(l.portion_label ?? "");
      const p = m && b.portions.find((x) => [x.de, x.en, x.tr].includes(m[2]));
      await admin.from("nutrition_logs").update({ name, ...(p ? { portion_label: `${m[1]} × ${p[lang]}` } : {}) }).eq("id", l.id);
    }
  }
}

/** Frühstück und Snack von heute leeren (Ausgangslage des Funktionsvideos). */
export async function resetTodayBreakfast(admin, clientId, today) {
  await admin.from("nutrition_logs").delete().eq("client_id", clientId).eq("log_date", today).in("slot", ["breakfast", "snack"]);
}
