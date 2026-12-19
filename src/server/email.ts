import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator, type MessageKey } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { toLocale } from "@/i18n/config";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";
import { renderEmail, textToEmailHtml } from "@/lib/email-layout";
import { contactEmails } from "@/config/legal";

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
    const t = createTranslator(messagesFor(m.locale));
    try {
      if (!m.email) throw new Error("no_recipient");
      // Plattform-Mails (Testphase, Empfehlungen, Bestellung) stammen nicht vom Coaching-Team
      const platformMail = /^emails\.(trial|referral|order|reminder|report|watch|deadline|winback|newsletter|device)\./.test(m.subject_key);
      const footer = t(platformMail ? "emails.automation.platformFooter" : "emails.automation.footer");
      const subject = t(m.subject_key as MessageKey, m.subject_params as Record<string, string>);
      const site = publicEnv.NEXT_PUBLIC_SITE_URL;
      const rawUnsub = (m.subject_params as Record<string, unknown> | null)?.unsub;
      const unsub = m.subject_key.startsWith("emails.newsletter.") && typeof rawUnsub === "string" && rawUnsub.startsWith(site) ? rawUnsub : null;
      // HTML im Schwarz-Gold-Design (darkmode-fest), Klartext bleibt als Alternative erhalten
      const html = renderEmail({
        lang: toLocale(m.locale), title: subject, bodyHtml: textToEmailHtml(m.body, t("emails.openLink")),
        product: brand.productName, claim: brand.claim, tagline: brand.tagline, footer, siteUrl: site,
      });
      await tx.sendMail({
        from: process.env.MAIL_FROM || "no-reply@localhost",
        to: m.email,
        // Antworten auf Plattform-Mails landen beim Support; Coach-Mails bleiben ohne Reply-To (kein Mitlesen durch die Plattform)
        ...(platformMail ? { replyTo: contactEmails.support } : {}),
        // Newsletter: Ein-Klick-Abmeldung im Mailprogramm (RFC 8058)
        ...(unsub ? { headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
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
