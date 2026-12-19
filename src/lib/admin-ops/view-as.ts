/** Super-Admin „Ansicht wechseln“: eigene Test-Bereiche je Rolle (Slug av-<rolle>-<12 Hex der Nutzer-ID>, siehe Migration admin_view_as). */
export const VIEW_AS_ROLES = ["coach", "client", "self"] as const;
export type ViewAsRole = (typeof VIEW_AS_ROLES)[number];
/** Sonderwerte neben den Tarif-Schlüsseln: Testphase bzw. ohne aktiven Tarif. */
export const VIEW_AS_SPECIAL = ["trial", "none"] as const;

const SLUG = /^av-(coach|client|self)-[0-9a-f]{12}$/;

/** Rolle eines Test-Bereichs oder null, wenn es keine Admin-Ansicht ist. */
export function viewAsRoleOfSlug(slug: string | null | undefined): ViewAsRole | null {
  const m = slug ? SLUG.exec(slug) : null;
  return m ? (m[1] as ViewAsRole) : null;
}

/** Tarif-Auswahl aus Abo-Status ableiten (Testphase/abgelaufen/vergebener Tarif). */
export function viewAsPlanKey(status: string | null, planKey: string | null): string {
  if (status === "trialing") return "trial";
  if (status !== "active" || !planKey) return "none";
  return planKey;
}
