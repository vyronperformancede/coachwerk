/* -------------------------------------------------------------------------
 * Wenn-Dann-Pläne (N8) und Gewohnheits-Ketten (N9): reine Hilfsfunktionen.
 * Eine Kette entsteht, wenn eine Gewohnheit „nach“ einer anderen folgt.
 * ----------------------------------------------------------------------- */

export interface HabitPlan { habit_id: string; cue: string | null; after_habit_id: string | null }

/**
 * Ketten aus den Plänen bilden (nur Gewohnheiten aus `ids`, Reihenfolge stabil nach `ids`).
 * Jede Kette hat mindestens 2 Glieder; verzweigt eine Gewohnheit (zwei folgen auf dieselbe), folgt nur die erste.
 */
export function buildChains(ids: string[], plans: HabitPlan[]): string[][] {
  const known = new Set(ids);
  const next = new Map<string, string>();
  const hasPrev = new Set<string>();
  for (const id of ids) {
    const p = plans.find((x) => x.habit_id === id);
    const prev = p?.after_habit_id;
    if (!prev || !known.has(prev) || next.has(prev)) continue;
    next.set(prev, id);
    hasPrev.add(id);
  }
  const chains: string[][] = [];
  for (const id of ids) {
    if (hasPrev.has(id) || !next.has(id)) continue;
    const chain = [id];
    const seen = new Set(chain);
    let cur = next.get(id);
    while (cur && !seen.has(cur)) { chain.push(cur); seen.add(cur); cur = next.get(cur); }
    chains.push(chain);
  }
  return chains;
}

/** Nächstes offenes Glied einer Kette (erstes nicht erledigtes), sonst null = Kette geschafft. */
export function nextInChain(chain: string[], done: (id: string) => boolean): string | null {
  return chain.find((id) => !done(id)) ?? null;
}

/** Würde „habit folgt nach after“ einen Kreis bilden? */
export function wouldCycle(habit: string, after: string | null, plans: HabitPlan[]): boolean {
  let cur = after;
  for (let i = 0; cur && i < 50; i++) {
    if (cur === habit) return true;
    cur = plans.find((p) => p.habit_id === cur)?.after_habit_id ?? null;
  }
  return false;
}
