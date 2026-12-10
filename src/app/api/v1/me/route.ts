import { NextResponse } from "next/server";
import { withApi } from "@/server/api/handler";

export const dynamic = "force-dynamic";

/** Verbindungstest: Organisation, Modus und Bereiche des Schlüssels. */
export async function GET(req: Request) {
  return withApi(req, null, async ({ db, orgId, mode, scopes }) => {
    const { data } = await db.from("organizations").select("id, name").eq("id", orgId).single();
    return NextResponse.json({ organization: data, mode, scopes, api_version: "1" });
  });
}
