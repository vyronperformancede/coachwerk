import type { NextRequest } from "next/server";
import { demoLogin } from "@/server/demo-login";

/** Kurzadresse des Demo-Zugangs (nur aktiv, wenn in /admin/demo freigeschaltet). */
export async function GET(request: NextRequest) {
  return demoLogin(request, { role: "client" });
}
