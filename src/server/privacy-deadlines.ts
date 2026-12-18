import "server-only";
import { createServiceClient } from "@/lib/supabase/server";
import { createTranslator, type MessageKey } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { toLocale } from "@/i18n/config";
import { formatDate } from "@/i18n/format";
import { publicEnv } from "@/lib/env";
import { brand } from "@/config/brand";

interface DueNotice { requestId: string; kind: string; stage: "7d" | "2d" | "overdue"; deadline: string; organizationId: string | null; recipients: string[] }

/**
 * Systemjob: Erinnerungen an die Monatsfrist für Datenschutzanfragen (7 und 2 Tage vorher, bei Überschreitung).
 * Plattform-Anfragen gehen an die Super-Admins, Anfragen an eine Organisation an deren Inhaber.
 * Die E-Mail nennt nur Art und Frist, keine Namen oder Inhalte.
 */
export async function sendPrivacyDeadlineNotices() {
  const db = createServiceClient();
  const { data, error } = await db.rpc("claim_privacy_deadline_notices");
  if (error) return "error";
  const due = (data ?? []) as unknown as DueNotice[];
  if (!due.length) return 0;
  const ids = Array.from(new Set(due.flatMap((d) => d.recipients)));
  const { data: profiles } = ids.length ? await db.from("profiles").select("id, locale").in("id", ids) : { data: [] };
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  let queued = 0;
  for (const d of due) {
    for (const uid of d.recipients) {
      const locale = toLocale(profiles?.find((p) => p.id === uid)?.locale);
      const t = createTranslator(messagesFor(locale));
      const date = formatDate(d.deadline, locale);
      const body = [
        t(`emails.deadline.${d.stage === "overdue" ? "late" : "soon"}.body` as MessageKey, {
          product: brand.productName, kind: t(`admin.privacy.kinds.${d.kind}` as MessageKey), date,
        }),
        "",
        t("emails.deadline.outro", { link: `${site}${d.organizationId ? "/app/datenschutz" : "/admin/datenschutz"}` }),
      ].join("\n");
      const { error: e } = await db.from("email_outbox").insert({
        organization_id: d.organizationId, to_user_id: uid, locale, body,
        subject_key: d.stage === "overdue" ? "emails.deadline.late.subject" : "emails.deadline.soon.subject",
        subject_params: { date },
      });
      if (!e) queued++;
    }
  }
  return queued;
}
