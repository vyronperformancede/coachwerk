import { NextResponse, type NextRequest } from "next/server";
import { toCsv } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getPermissions, getSessionUser } from "@/server/auth";
import { periodFor } from "@/server/reporting";
import { loadTrainingData } from "@/server/training-analytics";
import { estimate1rm } from "@/lib/training/analytics";

/** CSV-Export aller dokumentierten Sätze eines Kunden im Zeitraum (nur Team mit Kundenzugriff, RLS). */
export async function GET(request: NextRequest, ctx: RouteContext<"/app/kunden/[id]/training-analyse/export">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not Found", { status: 404 });
  const user = await getSessionUser();
  const membership = user ? await getActiveMembership("staff") : null;
  if (!membership) return new NextResponse("Unauthorized", { status: 401 });
  if (!(await getPermissions(membership.organizationId)).has("progress.view")) return new NextResponse("Forbidden", { status: 403 });
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, client_number").eq("id", id).maybeSingle();
  if (!client) return new NextResponse("Not Found", { status: 404 });
  const period = await periodFor(membership.organizationId, Object.fromEntries(request.nextUrl.searchParams), "90", 1100);
  const { sessions, sets } = await loadTrainingData(id, period.from, period.to);
  const status = new Map(sessions.map((s) => [s.id, s.status]));
  const rows = sets.filter((s) => s.completed).map((s) => [
    s.startedAt.slice(0, 10), s.sessionId, status.get(s.sessionId) ?? "", s.exerciseName, s.muscle ?? "", s.setType,
    s.weightKg ?? "", s.reps ?? "", s.rpe ?? "", s.rir ?? "", estimate1rm(s.weightKg, s.reps) ?? "",
  ]);
  const csv = toCsv(["date", "session_id", "session_status", "exercise", "muscle", "set_type", "weight_kg", "reps", "rpe", "rir", "e1rm_epley"], rows);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="training-${client.client_number ?? "kunde"}-${period.from}-${period.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
