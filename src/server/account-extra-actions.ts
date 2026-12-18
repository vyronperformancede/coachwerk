"use server";

import { createHash, randomBytes, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireSuperAdmin, requireUser } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { toLocale } from "@/i18n/config";
import { brand } from "@/config/brand";
import { deviceLabel } from "@/lib/device-label";
import { nextNewsletter } from "@/lib/newsletter";
import { monthLabel, newsletterBody, releasesOf } from "@/server/newsletter";

type Result = { ok: true } | { ok: false; error: string };

// ---------- Monats-Newsletter ----------

/** Eigene Einstellung (jedes angemeldete Konto; Berechtigung prüft die RPC über auth.uid()). */
export async function setNewsletterAction(input: { on: boolean }): Promise<Result> {
  await requireUser();
  const parsed = z.object({ on: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "errors.invalidInput" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_newsletter", { p_opt_out: !parsed.data.on });
  return error ? { ok: false, error: "errors.generic" } : { ok: true };
}

/** Abmeldung ohne Login über den Link aus der Mail (oder Rücknahme). */
export async function newsletterLinkAction(input: { token: string; undo?: boolean }): Promise<Result> {
  const parsed = z.object({ token: z.uuid(), undo: z.boolean().optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "accountExtra.newsletter.page.invalid" };
  if (!rateLimit(`nl:${await clientIp()}`, 30, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(parsed.data.undo ? "newsletter_resubscribe" : "newsletter_unsubscribe", { p_token: parsed.data.token });
  if (error) return { ok: false, error: "errors.generic" };
  return data === true ? { ok: true } : { ok: false, error: "accountExtra.newsletter.page.invalid" };
}

/** Super-Admin: Vorschau der nächsten Ausgabe an die eigene Adresse (über den normalen E-Mail-Ausgang). */
export async function sendNewsletterTestAction(): Promise<Result> {
  const user = await requireSuperAdmin();
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("locale").eq("id", user.id).maybeSingle();
  const locale = toLocale(profile?.locale);
  const { month } = nextNewsletter(new Date());
  const releases = await releasesOf(month, locale);
  if (!releases.length) return { ok: false, error: "errors.generic" };
  const db = createServiceClient();
  const { error } = await db.from("email_outbox").insert({
    to_user_id: user.id, locale, subject_key: "emails.newsletter.subject",
    subject_params: { product: brand.productName, month: monthLabel(month, locale) },
    body: newsletterBody(locale, month, releases, null),
  });
  return error ? { ok: false, error: "errors.generic" } : { ok: true };
}

// ---------- Geräte-Wechsel per QR-Code ----------

const COOKIE = "cw_device_login";
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/**
 * Neues Gerät (nicht angemeldet): Anfrage anlegen. Das Geheimnis bleibt im httpOnly-Cookie dieses Browsers;
 * nur wer es hat, kann die Anmeldung nach der Bestätigung abholen. Anmeldung vor dem Login ist ein Systemvorgang,
 * daher Service-Rolle (wie die Demo-Anmeldung), begrenzt pro IP.
 */
export async function startDeviceLoginAction(): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  if (!rateLimit(`devlogin:${await clientIp()}`, 12, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };
  const code = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
  const secret = randomBytes(32).toString("hex");
  const agent = deviceLabel((await headers()).get("user-agent") ?? "");
  const db = createServiceClient();
  const { data: id, error } = await db.rpc("device_login_start", { p_code: code, p_secret_hash: sha256(secret), p_agent: agent });
  if (error || !id) return { ok: false, error: "errors.generic" };
  (await cookies()).set(COOKIE, `${id}.${secret}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 5 * 60,
  });
  return { ok: true, code };
}

type PollState = "pending" | "approved" | "denied" | "expired" | "failed";

/** Neues Gerät: Status abfragen; nach Bestätigung genau einmal anmelden (Sitzung landet in den Cookies). */
export async function pollDeviceLoginAction(): Promise<{ state: PollState }> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value ?? "";
  const [id, secret] = raw.split(".");
  if (!z.uuid().safeParse(id).success || !/^[0-9a-f]{64}$/.test(secret ?? "")) return { state: "expired" };
  const db = createServiceClient();
  const { data, error } = await db.rpc("device_login_claim", { p_id: id, p_secret_hash: sha256(secret) });
  if (error) return { state: "failed" };
  const r = (data ?? {}) as { state?: string; userId?: string; email?: string };
  if (r.state === "pending") return { state: "pending" };
  jar.delete(COOKIE);
  if (r.state === "denied") return { state: "denied" };
  if (r.state !== "approved" || !r.email || !r.userId) return { state: "expired" };
  const { data: gen, error: genError } = await db.auth.admin.generateLink({ type: "magiclink", email: r.email });
  if (genError || !gen.properties?.hashed_token || gen.user?.id !== r.userId) return { state: "failed" };
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  const { error: otpError } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: gen.properties.hashed_token });
  return { state: otpError ? "failed" : "approved" };
}

const codeSchema = z.string().trim().toUpperCase().regex(/^[A-Z2-9]{8}$/);

/** Angemeldetes Gerät: Anfrage bestätigen oder ablehnen (RPC setzt auth.uid() als Konto). */
export async function decideDeviceLoginAction(input: { code: string; approve: boolean }): Promise<Result> {
  await requireUser();
  const code = codeSchema.safeParse(input.code);
  if (!code.success || typeof input.approve !== "boolean") return { ok: false, error: "accountExtra.device.invalid" };
  if (!rateLimit(`devdecide:${await clientIp()}`, 20, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("device_login_decide", { p_code: code.data, p_approve: input.approve });
  if (error || data === "expired") return { ok: false, error: "accountExtra.device.invalid" };
  return { ok: true };
}
