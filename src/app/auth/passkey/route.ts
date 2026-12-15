import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/request";

/**
 * Ziel nach einer Passkey-Anmeldung im Browser (Sitzung steckt bereits in den Cookies).
 * Gleiche Prüfungen wie beim Passwort-Login: Sperre, offene Registrierung, 2FA (aal2).
 */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next"), "/app");
  const supabase = await createClient();
  const target = request.nextUrl.clone();
  target.search = "";

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    target.pathname = "/login";
    target.searchParams.set("error", "passkey");
    return NextResponse.redirect(target);
  }
  if ((await supabase.rpc("my_account_locked")).data === true) {
    await supabase.auth.signOut();
    target.pathname = "/login";
    target.searchParams.set("gesperrt", "1");
    return NextResponse.redirect(target);
  }
  if ((await supabase.rpc("my_signup_pending")).data === true) {
    target.pathname = "/registrieren/abschliessen";
    target.searchParams.set("next", next);
    return NextResponse.redirect(target);
  }
  // Passkey ersetzt nur das Passwort: mit eingerichteter 2FA folgt der Code
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    target.pathname = "/login/mfa";
    target.searchParams.set("next", next);
    return NextResponse.redirect(target);
  }
  return NextResponse.redirect(new URL(next, request.nextUrl.origin));
}
