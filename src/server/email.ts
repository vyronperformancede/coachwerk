import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator, type MessageKey } from "@/i18n/translate";
import { de } from "@/i18n/messages/de";
import { en } from "@/i18n/messages/en";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import { renderEmail, textToEmailHtml } from "@/lib/email-layout";

/** SMTP-Konfiguration aus Umgebungsvariablen. Ohne SMTP_HOST ist der Versand deaktiviert (keine vorgetäuschte Zustellung). */
export function smtpConfigured() {
  return Boolean(process.env.SMTP_HOST);
}

let transport: Transporter | null = null;
function getTransport() {
  if (!smtpConfigured()) return null;
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  });
  return transport;
}

/** Versendet reservierte E-Mails aus dem Ausgang. Fehler werden mit Backoff erneut versucht (DB). */
export async function sendOutbox(limit = 20) {
  const tx = getTransport();
  if (!tx) return { sent: 0, failed: 0, skipped: true };
  const db = createServiceClient();
  const { data, error } = await db.rpc("claim_email_outbox", { p_limit: limit });
  if (error || !data) return { sent: 0, failed: 0, skipped: false };
  let sent = 0, failed = 0;
  for (const m of data) {
    const t = createTranslator(m.locale === "en" ? en : de);
    try {
      if (!m.email) throw new Error("no_recipient");
      const footer = t("emails.automation.footer");
      const subject = t(m.subject_key as MessageKey, m.subject_params as Record<string, string>);
      const site = publicEnv.NEXT_PUBLIC_SITE_URL;
      // HTML im Schwarz-Gold-Design (darkmode-fest), Klartext bleibt als Alternative erhalten
      const html = renderEmail({
        lang: m.locale === "en" ? "en" : "de", title: subject, bodyHtml: textToEmailHtml(m.body, t("emails.openLink")),
        product: brand.productName, claim: brand.claim, tagline: brand.tagline, footer, siteUrl: site,
      });
      await tx.sendMail({
        from: process.env.MAIL_FROM || "no-reply@localhost",
        to: m.email,
        // Betreff generisch, ohne Gesundheits-/Coachinginhalte
        subject,
        text: `${m.body}\n\n—\n${footer}\n${site}`,
        html,
      });
      await db.rpc("complete_email", { p_id: m.id, p_ok: true });
      sent++;
    } catch (e) {
      // Keine Adresse oder Inhalte ins Log
      await db.rpc("complete_email", { p_id: m.id, p_ok: false, p_error: e instanceof Error ? e.name : "error" });
      failed++;
    }
  }
  return { sent, failed, skipped: false };
}
