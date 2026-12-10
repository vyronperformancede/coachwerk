import { NextResponse } from "next/server";
import { checkHealth } from "@/server/health";

export const dynamic = "force-dynamic";

/** Öffentlicher Health-Check für Uptime-Monitoring: 200 bei "ok"/"degraded", 503 bei "down". */
export async function GET() {
  const report = await checkHealth();
  return NextResponse.json(report, {
    status: report.status === "down" ? 503 : 200,
    headers: { "cache-control": "no-store" },
  });
}
