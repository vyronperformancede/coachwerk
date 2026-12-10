import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@/lib/csv";
import { getActiveMembership, getPermissions, getSessionUser } from "@/server/auth";
import { loadEntitlements } from "@/server/billing";
import { loadOrgReport, periodFor } from "@/server/reporting";

/** CSV-Export der Kennzahlen (Schlüssel/Wert) und Monatsentwicklung für den gewählten Zeitraum. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser();
  const membership = user ? await getActiveMembership("staff") : null;
  if (!membership) return new NextResponse("Unauthorized", { status: 401 });
  if (!(await getPermissions(membership.organizationId)).has("reports.view")) return new NextResponse("Forbidden", { status: 403 });
  if (!(await loadEntitlements(membership.organizationId))?.features.includes("analytics")) return new NextResponse("Forbidden", { status: 403 });
  const period = await periodFor(membership.organizationId, Object.fromEntries(request.nextUrl.searchParams));
  const r = await loadOrgReport(membership.organizationId, period.from, period.to);
  if (!r) return new NextResponse("Bad Request", { status: 400 });

  const rows: unknown[][] = [["period_from", r.from, ""], ["period_to", r.to, ""], ["scope", r.scope, ""]];
  const flat = (prefix: string, obj: Record<string, unknown> | null) => {
    if (!obj) return;
    for (const [k, v] of Object.entries(obj)) rows.push([`${prefix}.${k}`, v ?? "", ""]);
  };
  flat("clients", r.clients);
  flat("contracts", r.contracts);
  flat("revenue", r.revenue);
  flat("checkins", r.checkins);
  flat("training", r.training);
  flat("tasks", r.tasks);
  flat("appointments", r.appointments);
  for (const m of r.monthly) {
    rows.push([`monthly.${m.month}.new`, m.new, ""], [`monthly.${m.month}.cancelled`, m.cancelled, ""], [`monthly.${m.month}.active`, m.active, ""]);
    if (m.revenueCents != null) rows.push([`monthly.${m.month}.revenue_cents`, m.revenueCents, ""]);
  }
  for (const s of r.staff ?? []) {
    rows.push([`staff.${s.name}`, `clients=${s.clients}; checkins_reviewed=${s.checkinsReviewed}; appointments_held=${s.appointmentsHeld}; tasks_done=${s.tasksDone}; messages_sent=${s.messagesSent}`, s.role]);
  }
  const csv = toCsv(["metric", "value", "note"], rows);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="statistiken-${r.from}-${r.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
