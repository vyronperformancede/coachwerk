/**
 * Wochenauswertung Ernährung (Mo–So): Durchschnitt je eingetragenem Tag, Makroverteilung nach Energieanteil,
 * Zucker/Salz/Ballaststoffe, Wasser, Protein je kg Körpergewicht und häufigste Lebensmittel.
 * Reine Berechnung ohne Datenbankzugriff. Fehlende Angaben werden nie geschätzt, sondern gezählt.
 */
export interface WeekLogRow {
  log_date: string; name: string; food_id: string | null; recipe_id: string | null;
  amount: number; unit: string;
  kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; fiber_g: number | null;
}
export interface WeekFoodInfo { sugar_g: number | null; salt_g: number | null; serving_size: number | null }
export interface WeekDayGoal { kcal: number | null; protein_g: number | null; fiber_g: number | null; water_ml: number | null }

export interface WeekAnalysis {
  days: { date: string; kcal: number; protein_g: number; count: number; goalKcal: number | null; goalProtein: number | null }[];
  trackedDays: number;
  avg: { kcal: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number; sugar_g: number | null; salt_g: number | null; water_ml: number | null };
  avgGoal: { kcal: number | null; protein_g: number | null; fiber_g: number | null; water_ml: number | null };
  /** Anteil an der Energie aus Makros in Prozent (Summe 100) oder null ohne Makroangaben */
  macroPct: { protein: number; carbs: number; fat: number } | null;
  missing: { sugar: number; salt: number };
  proteinPerKg: number | null;
  topFoods: { name: string; count: number }[];
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const avgOf = (vals: (number | null)[]) => {
  const xs = vals.filter((v): v is number => v !== null && v > 0);
  return xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null;
};

/** Gramm einer Position für Angaben pro 100 g/ml (Portionen über die Portionsgröße, sonst unbekannt). */
function gramsOf(row: WeekLogRow, food: WeekFoodInfo | undefined): number | null {
  if (row.unit === "serving") return food?.serving_size ? row.amount * Number(food.serving_size) : null;
  return row.amount;
}

/** Prozentwerte, die zusammen genau 100 ergeben (größter Rest wird aufgerundet). */
export function roundShares(parts: number[]): number[] {
  const total = parts.reduce((s, v) => s + v, 0);
  if (total <= 0) return parts.map(() => 0);
  const raw = parts.map((v) => (v / total) * 100);
  const out = raw.map(Math.floor);
  const order = raw.map((v, i) => ({ i, rest: v - Math.floor(v) })).sort((a, b) => b.rest - a.rest);
  const gap = 100 - out.reduce((s, v) => s + v, 0);
  for (let k = 0; k < gap; k++) out[order[k % order.length].i]++;
  return out;
}

export function analyzeWeek(input: {
  dates: string[]; logs: WeekLogRow[]; foods: Map<string, WeekFoodInfo>;
  water: { log_date: string; ml: number }[]; goals: WeekDayGoal[]; bodyWeightKg: number | null;
}): WeekAnalysis {
  const { dates, logs, foods, water, goals } = input;
  const days = dates.map((date, i) => {
    const rows = logs.filter((l) => l.log_date === date);
    return {
      date,
      kcal: rows.reduce((s, r) => s + Number(r.kcal ?? 0), 0),
      protein_g: rows.reduce((s, r) => s + Number(r.protein_g ?? 0), 0),
      count: rows.length,
      goalKcal: goals[i]?.kcal ?? null,
      goalProtein: goals[i]?.protein_g ?? null,
    };
  });
  const tracked = new Set(days.filter((d) => d.count > 0).map((d) => d.date));
  const n = Math.max(1, tracked.size);
  const sum = (k: "kcal" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g") => logs.reduce((s, r) => s + Number(r[k] ?? 0), 0);

  let sugar = 0, salt = 0;
  const missing = { sugar: 0, salt: 0 };
  for (const row of logs) {
    const food = row.food_id ? foods.get(row.food_id) : undefined;
    const g = food ? gramsOf(row, food) : null;
    if (g !== null && food?.sugar_g !== null && food?.sugar_g !== undefined) sugar += (Number(food.sugar_g) * g) / 100; else missing.sugar++;
    if (g !== null && food?.salt_g !== null && food?.salt_g !== undefined) salt += (Number(food.salt_g) * g) / 100; else missing.salt++;
  }

  const p = sum("protein_g") * 4, c = sum("carbs_g") * 4, f = sum("fat_g") * 9;
  const shares = roundShares([p, c, f]);
  const trackedWater = water.filter((w) => w.ml > 0);
  const avgProtein = sum("protein_g") / n;

  const counts = new Map<string, { name: string; count: number }>();
  for (const row of logs) {
    const key = row.food_id ?? row.recipe_id ?? `name:${row.name.trim().toLowerCase()}`;
    const cur = counts.get(key);
    if (cur) cur.count++; else counts.set(key, { name: row.name.trim(), count: 1 });
  }
  const topFoods = [...counts.values()].filter((x) => x.count >= 2).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 6);

  const trackedGoals = goals.filter((_, i) => tracked.has(dates[i]));
  const goalBase = trackedGoals.length ? trackedGoals : goals;
  return {
    days,
    trackedDays: tracked.size,
    avg: {
      kcal: sum("kcal") / n, protein_g: avgProtein, carbs_g: sum("carbs_g") / n, fat_g: sum("fat_g") / n, fiber_g: sum("fiber_g") / n,
      sugar_g: logs.length && missing.sugar < logs.length ? r1(sugar / n) : null,
      salt_g: logs.length && missing.salt < logs.length ? r1(salt / n) : null,
      water_ml: trackedWater.length ? trackedWater.reduce((s, w) => s + w.ml, 0) / trackedWater.length : null,
    },
    avgGoal: {
      kcal: avgOf(goalBase.map((g) => g.kcal)), protein_g: avgOf(goalBase.map((g) => g.protein_g)),
      fiber_g: avgOf(goalBase.map((g) => g.fiber_g)), water_ml: avgOf(goalBase.map((g) => g.water_ml)),
    },
    macroPct: p + c + f > 0 ? { protein: shares[0], carbs: shares[1], fat: shares[2] } : null,
    missing,
    proteinPerKg: input.bodyWeightKg && input.bodyWeightKg > 0 && tracked.size ? r1(avgProtein / input.bodyWeightKg) : null,
    topFoods,
  };
}
