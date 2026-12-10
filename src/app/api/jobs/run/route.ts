import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runScheduledJobs } from "@/server/jobs";

export const dynamic = "force-dynamic";

/** Cron-Endpunkt. Nur mit `Authorization: Bearer <CRON_SECRET>` (mind. 32 Zeichen). */
function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET ?? "";
  const header = req.headers.get("authorization") ?? "";
  if (secret.length < 32 || !header.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7)), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(await runScheduledJobs(), { headers: { "cache-control": "no-store" } });
}

export const GET = handle;
export const POST = handle;
