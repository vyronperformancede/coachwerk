"use server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { emailSchema } from "@/lib/validation/auth";
import type { ActionState } from "@/lib/action-state";
import { requireUser } from "@/server/auth";
import { demoBlocked } from "@/server/demo";

/** Seiten, auf die der Bestätigungslink zurückführt. */
const RETURN = z.enum(["/app/einstellungen", "/kunde/einstellungen", "/sicherheit"]);

/**
 * E-Mail-Adresse des eigenen Kontos ändern. Supabase schickt (sichere E-Mail-Änderung) je einen Bestätigungslink
 * an die alte und die neue Adresse; erst nach beiden Klicks gilt die neue Adresse. Passwort, 2FA und Passkeys bleiben.
 */
export async function changeEmailAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const demo = await demoBlocked();
  if (demo) return demo;
  const email = emailSchema.safeParse(form.get("email"));
  if (!email.success) return { fieldErrors: { email: "errors.invalidEmail" } };
  if (email.data === user.email?.toLowerCase()) return { fieldErrors: { email: "accountExtra.emailChange.same" } };
  if (!rateLimit(`email-change:${user.id}`, 3, 60 * 60_000)) return { error: "errors.rateLimited" };
  const back = RETURN.catch("/sicherheit").parse(form.get("from"));
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser(
    { email: email.data },
    { emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=${encodeURIComponent(`${back}?email=geaendert#email`)}` },
  );
  if (error) {
    if (error.code === "email_exists" || /already been registered/i.test(error.message)) return { fieldErrors: { email: "accountExtra.emailChange.taken" } };
    if (error.status === 429 || error.code === "over_email_send_rate_limit") return { error: "errors.rateLimited" };
    return { error: "errors.generic" };
  }
  return { ok: true, message: "accountExtra.emailChange.sent", data: { email: email.data } };
}
