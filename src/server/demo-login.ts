import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { ACTIVE_ORG_COOKIE } from "@/server/auth";
import { DEMO_ROLES, DEMO_TARGET, DEMO_TOKEN_RE, findDemoAccount, hashDemoToken, repairDemoAccount, type DemoRole } from "@/server/demo";

/**
 * Demo-Anmeldung ohne Passwort: per geheimem Link (token) oder per Kurzadresse der Rolle (role, nur wenn freigeschaltet).
 * Gültig nur für Konten, die ausschließlich in Demo-Organisationen sind.
 */
export async function demoLogin(request: NextRequest, by: { token: string } | { role: DemoRole }) {
  const fail = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "?error=demo";
    return withHeaders(NextResponse.redirect(url, { status: 303 }));
  };
  if (!rateLimit(`demo:${await clientIp()}`, 20, 10 * 60_000)) return fail();
  if ("token" in by && !DEMO_TOKEN_RE.test(by.token)) return fail();

  const db = createServiceClient();
  const base = db.from("demo_access_links").select("id, role, use_count").is("revoked_at", null);
  const { data: link } = await ("token" in by
    ? base.eq("token_hash", hashDemoToken(by.token)).eq("short", false)
    : base.eq("role", by.role).eq("short", true)).maybeSingle();
  if (!link || !(DEMO_ROLES as readonly string[]).includes(link.role)) return fail();
  const role = link.role as DemoRole;
  // Nur Konten, die ausschließlich in Demo-Organisationen sind (niemals ein echtes Konto)
  const account = await findDemoAccount(db, role);
  if (!account) return fail();
  if (!(await repairDemoAccount(db, account.userId, account.email))) return fail();

  const { data: gen, error: genError } = await db.auth.admin.generateLink({ type: "magiclink", email: account.email });
  if (genError || !gen.properties?.hashed_token || gen.user?.id !== account.userId) return fail();

  const supabase = await createClient();
  // Laufende Sitzung (z. B. anderes Demo-Konto) vorher beenden
  await supabase.auth.signOut({ scope: "local" });
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: gen.properties.hashed_token });
  if (error) return fail();

  await db.from("demo_access_links").update({ last_used_at: new Date().toISOString(), use_count: link.use_count + 1 }).eq("id", link.id);

  const url = request.nextUrl.clone();
  url.pathname = DEMO_TARGET[role];
  url.search = "";
  const res = NextResponse.redirect(url, { status: 303 });
  res.cookies.delete(ACTIVE_ORG_COOKIE);
  return withHeaders(res);
}

function withHeaders(res: NextResponse) {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("Cache-Control", "no-store");
  return res;
}
