import { NextResponse } from "next/server";
import { brand } from "@/config/brand";
import { buildIcs } from "@/lib/calendar";
import { addDays } from "@/lib/roadmap";
import { getActiveMembership, getSessionUser } from "@/server/auth";
import { loadRoadmap } from "@/server/roadmap";

/** Roadmap als Kalenderdatei (ganztägige Einträge, nur Titel ohne Gesundheitsdaten). */
export async function GET(_req: Request, ctx: RouteContext<"/app/kunden/[id]/roadmap/ics">) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not Found", { status: 404 });
  const user = await getSessionUser();
  if (!user || !(await getActiveMembership("staff"))) return new NextResponse("Unauthorized", { status: 401 });
  const { entries } = await loadRoadmap(id, "coach");
  const events = entries.filter((e) => e.source === "roadmap").map((e) => ({
    uid: `roadmap-${e.id}@a-i-1`, start: new Date(`${e.start}T00:00:00Z`), end: new Date(`${addDays(e.end ?? e.start, 1)}T00:00:00Z`), summary: e.title, cancelled: e.status === "skipped",
  }));
  return new NextResponse(buildIcs(events, brand.productName), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="roadmap.ics"`, "Cache-Control": "no-store" },
  });
}
