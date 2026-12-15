import type { NextRequest } from "next/server";
import { demoLogin } from "@/server/demo-login";

/** Demo-Zugang per geheimem Link (siehe /admin/demo). */
export async function GET(request: NextRequest, { params }: RouteContext<"/demo/[token]">) {
  return demoLogin(request, { token: (await params).token });
}
