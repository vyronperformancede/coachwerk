import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";

/** Kundenakte: Status der Freigabe für Erfolgsposts und Einstieg in den Generator. */
export async function ClientSocialPostPanel({ clientId, tz }: { clientId: string; tz: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: row } = await supabase.from("client_social_consents").select("status, consent_at, requested_at").eq("client_id", clientId).maybeSingle();
  const status = !row
    ? t("socialPost.coach.statuses.none")
    : row.status === "granted" && row.consent_at
      ? t("socialPost.coach.statuses.granted", { date: formatDate(row.consent_at, locale, tz) })
      : t("socialPost.coach.statuses.requested", { date: formatDate(row.requested_at ?? new Date().toISOString(), locale, tz) });
  return (
    <Card data-testid="client-social-post">
      <CardHeader title={t("socialPost.coach.panelTitle")} description={t("socialPost.coach.panelHint")} />
      <CardBody className="space-y-3">
        <Badge tone={row?.status === "granted" ? "success" : "neutral"}>{status}</Badge>
        <div>
          <ButtonLink href={`/app/kunden/${clientId}/erfolgspost`} variant={row?.status === "granted" ? "primary" : "secondary"} size="sm">{t("socialPost.coach.open")}</ButtonLink>
        </div>
      </CardBody>
    </Card>
  );
}
