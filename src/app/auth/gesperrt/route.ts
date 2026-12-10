import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Meldet ein durch die Plattform gesperrtes Konto ab (nur wenn tatsächlich gesperrt). */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: locked } = await supabase.rpc("my_account_locked");
  const url = request.nextUrl.clone();
  url.search = "";
  if (locked !== true) {
    url.pathname = "/app";
    return NextResponse.redirect(url, { status: 303 });
  }
  await supabase.auth.signOut();
  url.pathname = "/login";
  url.searchParams.set("gesperrt", "1");
  const res = NextResponse.redirect(url, { status: 303 });
  res.cookies.delete("cw_org");
  res.headers.set("Clear-Site-Data", '"cache", "storage"');
  return res;
}
