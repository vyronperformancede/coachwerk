/** Frist für Datenschutzanfragen: ein Monat ab Eingang (Art. 12 Abs. 3 DSGVO). */
export type DeadlineTone = "ok" | "soon" | "urgent" | "overdue" | "done";

export function privacyDeadline(createdAt: string | Date): Date {
  const d = new Date(createdAt);
  const day = d.getUTCDate();
  const out = new Date(d);
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + 1);
  // Monatsende beachten (31.01. -> 28./29.02.)
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, lastDay));
  return out;
}

export function deadlineState(createdAt: string, status: string, now: Date): { deadline: Date; daysLeft: number; tone: DeadlineTone } {
  const deadline = privacyDeadline(createdAt);
  const daysLeft = Math.ceil((deadline.getTime() - now.getTime()) / 86400000);
  if (status === "completed" || status === "rejected") return { deadline, daysLeft, tone: "done" };
  const tone: DeadlineTone = daysLeft < 0 ? "overdue" : daysLeft <= 2 ? "urgent" : daysLeft <= 7 ? "soon" : "ok";
  return { deadline, daysLeft, tone };
}
