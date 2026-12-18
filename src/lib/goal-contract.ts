/* N13 Zielvertrag: Meilensteine werden aus den Messwerten abgehakt. */
export const CONTRACT_METRICS = ["weight", "waist", "hip", "chest", "thigh", "arm", "body_fat"] as const;
export type ContractMetric = (typeof CONTRACT_METRICS)[number];
export interface Milestone { label: string; metric_key: ContractMetric; start: number; target: number; due: string | null }
export interface MilestoneState { pct: number; reached: boolean; current: number | null; overdue: boolean }

/** Fortschritt 0–100 vom Start- zum Zielwert, in beide Richtungen (Abnahme oder Zunahme). */
export function milestoneState(m: Milestone, current: number | null, today: string): MilestoneState {
  const down = m.target < m.start;
  const reached = current != null && (down ? current <= m.target : current >= m.target);
  const pct = current == null || m.start === m.target ? 0 : Math.max(0, Math.min(100, Math.round(((m.start - current) / (m.start - m.target)) * 100)));
  return { pct: reached ? 100 : pct, reached, current, overdue: !reached && m.due != null && m.due < today };
}

export function contractProgress(states: MilestoneState[]): { reached: number; total: number } {
  return { reached: states.filter((s) => s.reached).length, total: states.length };
}
