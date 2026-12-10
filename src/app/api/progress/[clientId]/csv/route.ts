import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/csv";

/** CSV-Export der Messwerte eines Kunden (RLS: nur Kunde selbst bzw. berechtigtes Team). */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/progress/[clientId]/csv">) {
  const { clientId } = await ctx.params;
  if (!z.string().uuid().safeParse(clientId).success) return new NextResponse(null, { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse(null, { status: 401 });
  const { data: client } = await supabase.from("clients").select("id").eq("id", clientId).maybeSingle();
  if (!client) return new NextResponse(null, { status: 404 });
  const { data } = await supabase.from("body_measurements").select("measured_on, metric_key, value, source, source_note")
    .eq("client_id", clientId).order("measured_on").order("metric_key").limit(20000);
  const csv = toCsv(["date", "metric", "value", "source", "method"], (data ?? []).map((m) => [m.measured_on, m.metric_key, String(m.value), m.source, m.source_note ?? ""]));
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="fortschritt-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
