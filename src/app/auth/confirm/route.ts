import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/request";

/** Bestätigt E-Mail-Links (Verifizierung, Passwort-Reset, Einladungen) und die Rückkehr von Google/Apple. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNext(searchParams.get("next"), "/app");
  const supabase = await createClient();

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  let ok = false;
  if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;

  const target = request.nextUrl.clone();
  target.search = "";
  // Ziel darf eine Abfrage/Sprungmarke enthalten (z. B. /kunde/einstellungen?email=geaendert#email)
  const dest = new URL(next, "https://ziel.invalid");
  const toNext = () => {
    target.pathname = dest.pathname;
    target.search = dest.search;
    target.hash = dest.hash;
    return NextResponse.redirect(target);
  };
  // Sichere E-Mail-Änderung: erster von zwei Links bestätigt (kein Code, nur Hinweis von Supabase)
  if (!ok && !code && !tokenHash && searchParams.get("message") && !searchParams.get("error")) {
    dest.searchParams.set("email", "teilweise");
    return toNext();
  }
  if (!ok) {
    target.pathname = "/login";
    // Abbruch oder Fehler beim Anbieter (Google/Apple) vs. abgelaufener E-Mail-Link
    target.searchParams.set("error", searchParams.get("error") ? "oauth" : "link");
    return NextResponse.redirect(target);
  }
  if (code) {
    // Gesperrte Konten (Plattform) sofort wieder abmelden
    if ((await supabase.rpc("my_account_locked")).data === true) {
      await supabase.auth.signOut();
      target.pathname = "/login";
      target.searchParams.set("gesperrt", "1");
      return NextResponse.redirect(target);
    }
    // Neu über Google/Apple: Registrierung (Einwilligungen, Kontoart) abschließen
    if ((await supabase.rpc("my_signup_pending")).data === true) {
      target.pathname = "/registrieren/abschliessen";
      target.searchParams.set("next", next);
      return NextResponse.redirect(target);
    }
    // 2FA: wie beim Passwort-Login AAL2 verlangen, wenn ein Faktor registriert ist
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      target.pathname = "/login/mfa";
      target.searchParams.set("next", next);
      return NextResponse.redirect(target);
    }
  }
  return toNext();
}
