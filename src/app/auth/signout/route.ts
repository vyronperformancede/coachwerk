import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Abmeldung (POST, damit kein Logout per Link/Prefetch ausgelöst wird). */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const res = NextResponse.redirect(url, { status: 303 });
  res.cookies.delete("cw_org");
  // Browser-Speicher (Cache, Storage, IndexedDB) beim Logout leeren
  res.headers.set("Clear-Site-Data", '"cache", "storage"');
  return res;
}
