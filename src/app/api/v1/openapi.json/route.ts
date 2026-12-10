import { NextResponse } from "next/server";
import { openApiSpec } from "@/lib/api/openapi";
import { publicEnv } from "@/lib/env";

export const dynamic = "force-static";

/** Öffentliche OpenAPI-Beschreibung (enthält keine Daten). */
export function GET() {
  return NextResponse.json(openApiSpec(publicEnv.NEXT_PUBLIC_SITE_URL), { headers: { "Access-Control-Allow-Origin": "*" } });
}
