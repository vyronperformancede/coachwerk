import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { totp } from "../rls/helpers";

/** Lokale Supabase-Werte aus der Umgebung oder .env.local (nur für Tests). */
function env(name: string) {
  if (process.env[name]) return process.env[name]!;
  const line = readFileSync(".env.local", "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim() ?? "";
}

const service = () => createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });

/** Synthetisches Konto (bestätigt); optional als Plattform-Admin mit eingerichteter TOTP-2FA. */
export async function createE2EUser(label: string, opts: { superAdmin?: boolean; withMfa?: boolean } = {}) {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `E2e!${randomUUID()}`;
  const { data, error } = await service().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `${label} Synthetisch` } });
  if (error) throw error;
  let secret = "";
  if (opts.superAdmin) {
    await service().from("platform_admins").insert({ user_id: data.user.id });
  }
  if (opts.superAdmin && opts.withMfa !== false) {
    const client = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: sErr } = await client.auth.signInWithPassword({ email, password });
    if (sErr) throw sErr;
    const { data: factor, error: fErr } = await client.auth.mfa.enroll({ factorType: "totp" });
    if (fErr) throw fErr;
    const { error: vErr } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: totp(factor.totp.secret) });
    if (vErr) throw vErr;
    secret = factor.totp.secret;
  }
  return { id: data.user.id, email, password, totp: () => totp(secret) };
}

/** Setzt Wartungsmodus/Ankündigung zurück (Aufräumen nach dem Test). */
export async function resetSystemNotice() {
  await service().from("system_settings").upsert([
    { key: "system.maintenance", value: { enabled: false, message: "" } },
    { key: "system.announcement", value: { enabled: false, message: "", tone: "info" } },
  ]);
}
