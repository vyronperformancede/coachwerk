import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator } from "@/i18n/translate";
import { de } from "@/i18n/messages/de";
import { en } from "@/i18n/messages/en";
import { getLocale } from "@/i18n/server";
import { sendOutbox, smtpConfigured } from "@/server/email";

/**
 * Legt die Einladungs-E-Mail in den Ausgang und versucht den sofortigen Versand.
 * Nur aufrufen, nachdem die Berechtigung des Einladenden geprüft und die Einladung per RLS angelegt wurde.
 * Ohne SMTP wird nichts eingereiht (sonst ginge ein evtl. widerrufener Link später noch hinaus).
 */
export async function emailInvitation(opts: {
  organizationId: string; organizationName: string; email: string; link: string; expiresAt: Date; kind: "client" | "team";
}): Promise<boolean> {
  if (!smtpConfigured()) return false;
  const locale = await getLocale();
  const t = createTranslator(locale === "en" ? en : de);
  const date = opts.expiresAt.toLocaleDateString(locale === "en" ? "en-GB" : "de-DE", { timeZone: "Europe/Berlin" });
  const body = t(opts.kind === "client" ? "emails.invitation.bodyClient" : "emails.invitation.bodyTeam", {
    organization: opts.organizationName, url: opts.link, date,
  });
  const db = createServiceClient();
  const { error } = await db.from("email_outbox").insert({
    organization_id: opts.organizationId, to_email: opts.email, locale,
    subject_key: "emails.invitation.subject", subject_params: { organization: opts.organizationName }, body,
  });
  if (error) return false;
  await sendOutbox(10);
  return true;
}
