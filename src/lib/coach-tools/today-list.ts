/** M16 Heute-Liste: was der Coach heute erledigen sollte, sortiert nach Dringlichkeit, mit geschätzter Zeit. */
export type TodayKind = "checkinReview" | "checkinOverdue" | "churn" | "question" | "birthday" | "memory";

export interface TodayItem {
  kind: TodayKind;
  clientId: string;
  name: string;
  href: string;
  /** zusätzliche Angabe, z. B. Anzahl offener Fragen oder gemerkter Text */
  detail?: string;
  count?: number;
}

/** Geschätzte Minuten pro Aufgabe (Erfahrungswerte, bewusst grob). */
export const TODAY_MINUTES: Record<TodayKind, number> = {
  checkinReview: 6, checkinOverdue: 2, churn: 4, question: 3, birthday: 1, memory: 2,
};
const ORDER: TodayKind[] = ["churn", "checkinReview", "question", "checkinOverdue", "memory", "birthday"];

export function todayMinutes(item: TodayItem) {
  return item.kind === "question" ? TODAY_MINUTES.question * Math.max(1, item.count ?? 1) : TODAY_MINUTES[item.kind];
}

/** Sortiert und kürzt; liefert auch die Gesamtzeit aller Einträge. */
export function buildTodayList(items: TodayItem[], limit = 12) {
  const sorted = [...items].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.name.localeCompare(b.name));
  const total = sorted.reduce((s, i) => s + todayMinutes(i), 0);
  return { items: sorted.slice(0, limit), more: Math.max(0, sorted.length - limit), totalMinutes: total };
}

/** Hat der Kunde heute (MM-DD in Org-Zeitzone) Geburtstag? 29.02. wird in Nicht-Schaltjahren am 28.02. gefeiert. */
export function isBirthday(birthDate: string, today: string) {
  const md = birthDate.slice(5, 10);
  const t = today.slice(5, 10);
  if (md === t) return true;
  const year = Number(today.slice(0, 4));
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return md === "02-29" && !leap && t === "02-28";
}
