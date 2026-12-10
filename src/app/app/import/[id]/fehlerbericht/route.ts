import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";
import { getActiveMembership, getSessionUser } from "@/server/auth";
import { analyzeImport, type ImportJob } from "@/server/imports";
import type { ImportEntity } from "@/lib/import";

/** Fehlerbericht als CSV: Zeilennummer der Importdatei und Fehlercodes (keine Inhalte der Zeile). RLS begrenzt den Zugriff. */
export async function GET(_req: Request, ctx: RouteContext<"/app/import/[id]/fehlerbericht">) {
  const { id } = await ctx.params;
  const user = await getSessionUser();
  const membership = user ? await getActiveMembership("staff") : null;
  if (!membership) return new NextResponse("Unauthorized", { status: 401 });
  const supabase = await createClient();
  const { data: job } = await supabase.from("import_jobs").select("id, organization_id, entity, headers, rows, mapping, skip_duplicates, status, error_report").eq("id", id).maybeSingle();
  if (!job) return new NextResponse("Not found", { status: 404 });
  let report = job.error_report as unknown as { row: number; errors: string[] }[];
  if (job.status === "draft") {
    const a = await analyzeImport(supabase, { ...job, entity: job.entity as ImportEntity, rows: job.rows as unknown as string[][], mapping: job.mapping as Record<string, number | null> } as ImportJob);
    report = [
      ...a.results.filter((r) => !r.values).map((r) => ({ row: r.row, errors: r.errors })),
      ...[...a.duplicates.entries()].map(([row, kind]) => ({ row, errors: [`duplicate:${kind}`] })),
    ].sort((x, y) => x.row - y.row);
  }
  const csv = toCsv(["row", "errors"], report.map((r) => [r.row, r.errors.join(" | ")]));
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="import-fehler-${id.slice(0, 8)}.csv"`, "Cache-Control": "no-store" },
  });
}
