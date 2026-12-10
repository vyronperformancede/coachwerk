import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = () => process.env.SUPABASE_URL!;
export const admin = () =>
  createClient(url(), process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

export interface TestUser { id: string; email: string; client: SupabaseClient }

/** Legt einen synthetischen Testnutzer an und gibt einen angemeldeten Client zurück. */
export async function createUser(label: string): Promise<TestUser> {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: label } });
  if (error) throw error;
  const client = createClient(url(), process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

export const slug = (p: string) => `${p}-${randomUUID().slice(0, 6)}`;

/** RFC-6238-TOTP (SHA-1, 6 Stellen, 30 s) für Tests mit Zwei-Faktor-Anmeldung. */
export function totp(secretBase32: string, at = Date.now()): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secretBase32.replace(/=+$/, "").toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHmac } = require("node:crypto") as typeof import("node:crypto");
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  const code = ((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
  return code;
}

/** Plattform-Admin mit abgeschlossener Zwei-Faktor-Anmeldung (aal2). */
export async function createSuperAdmin(label: string, opts: { mfa?: boolean } = {}): Promise<TestUser> {
  const u = await createUser(label);
  await admin().from("platform_admins").insert({ user_id: u.id });
  if (opts.mfa === false) return u;
  const { data: factor, error } = await u.client.auth.mfa.enroll({ factorType: "totp" });
  if (error) throw error;
  const { data: challenge, error: cErr } = await u.client.auth.mfa.challenge({ factorId: factor.id });
  if (cErr) throw cErr;
  const { error: vErr } = await u.client.auth.mfa.verify({ factorId: factor.id, challengeId: challenge.id, code: totp(factor.totp.secret) });
  if (vErr) throw vErr;
  return u;
}
