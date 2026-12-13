import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { requestTestimonialAction } from "@/server/testimonial-actions";

/** Kundenakte: Erfolgsgeschichte des Kunden (Status, Text) und „Um Erfolgsgeschichte bitten“. */
export async function ClientTestimonialPanel({ clientId, linked, tz }: { clientId: string; linked: boolean; tz: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: row } = await supabase.from("client_testimonials").select("status, body, display_name, submitted_at").eq("client_id", clientId).maybeSingle();
  const canAsk = linked && (!row || row.status === "requested");
  return (
    <Card data-testid="client-testimonial">
      <CardHeader title={t("loyalty.testimonials.coach.title")} description={t("loyalty.testimonials.coach.hint")} />
      <CardBody className="space-y-3">
        {row ? (
          <div className="space-y-2">
            <Badge tone={row.status === "published" ? "success" : "neutral"}>{t(`loyalty.testimonials.coach.statuses.${row.status}` as MessageKey)}</Badge>
            {row.body && <blockquote className="whitespace-pre-wrap border-l-2 border-gold pl-3 text-sm">{row.body}</blockquote>}
            {row.submitted_at && (
              <p className="text-xs text-fg-3">
                {row.display_name ?? t("loyalty.testimonials.coach.anonymous")} · {t("loyalty.testimonials.coach.submittedOn", { date: formatDate(row.submitted_at, locale, tz) })}
              </p>
            )}
          </div>
        ) : <p className="text-sm text-fg-2">{t("loyalty.testimonials.coach.none")}</p>}
        {canAsk && (
          <ActionForm action={requestTestimonialAction} submitLabel={t("loyalty.testimonials.coach.request")} variant="secondary" hidden={{ clientId }} />
        )}
        {!linked && <p className="text-xs text-fg-3">{t("loyalty.testimonials.coach.noAccount")}</p>}
      </CardBody>
    </Card>
  );
}
