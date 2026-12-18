/** Coach-Gesundheit: Ampel je Coach aus Rohwerten (Anmeldung, Kunden, offene Check-ins, unbeantwortete Nachrichten). */
export interface CoachHealthRow {
  id: string;
  name: string;
  createdAt: string;
  plan: string | null;
  subscriptionStatus: string | null;
  lastSignInAt: string | null;
  activeClients: number;
  newClients30: number;
  lostClients30: number;
  staleReviews: number;
  unanswered: number;
  clientSessions14: number;
}
export type HealthReason =
  | { key: "inactive"; days: number }
  | { key: "neverSignedIn" }
  | { key: "noClients" }
  | { key: "losingClients"; lost: number; added: number }
  | { key: "staleReviews"; count: number }
  | { key: "unanswered"; count: number }
  | { key: "clientsIdle" }
  | { key: "paymentProblem" };
export type HealthLevel = "good" | "watch" | "risk";

export function scoreCoach(r: CoachHealthRow, now: Date): { score: number; level: HealthLevel; reasons: HealthReason[] } {
  const reasons: HealthReason[] = [];
  let score = 100;
  const ageDays = (now.getTime() - new Date(r.createdAt).getTime()) / 86400000;
  if (!r.lastSignInAt) { score -= 35; reasons.push({ key: "neverSignedIn" }); }
  else {
    const days = Math.floor((now.getTime() - new Date(r.lastSignInAt).getTime()) / 86400000);
    if (days >= 14) { score -= 35; reasons.push({ key: "inactive", days }); }
    else if (days >= 7) { score -= 15; reasons.push({ key: "inactive", days }); }
  }
  // Neue Konten (unter 7 Tagen) nicht wegen fehlender Kunden abwerten
  if (r.activeClients === 0 && ageDays >= 7) { score -= 20; reasons.push({ key: "noClients" }); }
  if (r.lostClients30 > r.newClients30 && r.lostClients30 >= 2) {
    score -= Math.min(20, (r.lostClients30 - r.newClients30) * 5);
    reasons.push({ key: "losingClients", lost: r.lostClients30, added: r.newClients30 });
  }
  if (r.staleReviews > 0) { score -= Math.min(20, r.staleReviews * 4); reasons.push({ key: "staleReviews", count: r.staleReviews }); }
  if (r.unanswered > 0) { score -= Math.min(20, r.unanswered * 5); reasons.push({ key: "unanswered", count: r.unanswered }); }
  if (r.activeClients >= 3 && r.clientSessions14 === 0) { score -= 10; reasons.push({ key: "clientsIdle" }); }
  if (r.subscriptionStatus && ["past_due", "unpaid", "incomplete"].includes(r.subscriptionStatus)) { score -= 15; reasons.push({ key: "paymentProblem" }); }
  score = Math.max(0, Math.min(100, score));
  const level: HealthLevel = score >= 75 ? "good" : score >= 50 ? "watch" : "risk";
  return { score, level, reasons };
}
