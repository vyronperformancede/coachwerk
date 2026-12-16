import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, X } from "lucide-react";
import { getT } from "@/i18n/server";
import { dictionaries } from "@/i18n/dictionaries";
import { createTranslator } from "@/i18n/translate";
import { formatDate, formatNumber } from "@/i18n/format";
import { intlTag, locales, type Locale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadSocialData, type SocialData } from "@/server/social-post";
import { requestSocialConsentAction } from "@/server/social-post-actions";
import { exerciseName } from "@/lib/exercise-name";
import { availableSlides, hashtagFrom, signed, weeksBetween } from "@/lib/social-post";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { SocialPostBuilder } from "@/components/social-post/social-post-builder";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("socialPost");

const ELEMENTS = ["photos", "weight", "strength", "training", "quote"] as const;

/** Textvorschlag für die Bildunterschrift in einer Sprache (nur freigegebene Angaben). */
function caption(data: SocialData, locale: Locale): string {
  const t = createTranslator(dictionaries[locale]);
  const c = data.consent!;
  const weeks = weeksBetween(data.from, data.to);
  const lines = [t("socialPost.caption.head"), ""];
  if (c.allow_weight && data.weight.change !== null) lines.push(`✅ ${t("socialPost.caption.weight", { value: signed(data.weight.change, data.weight.unit, intlTag(locale)), weeks })}`);
  if (c.allow_training && data.workouts > 0) lines.push(`✅ ${t("socialPost.caption.workouts", { count: formatNumber(data.workouts, locale) })}`);
  if (c.allow_strength && data.prs.length) {
    lines.push(`✅ ${t("socialPost.caption.prs", { list: data.prs.map((p) => `${exerciseName(p, locale)} ${formatNumber(p.weight, locale, 1)} ${data.weight.unit}`).join(", ") })}`);
  }
  if (c.quote) lines.push("", `„${c.quote}“`);
  lines.push("", c.display_name ? t("socialPost.caption.thanksName", { name: c.display_name }) : t("socialPost.caption.thanks"), t("socialPost.caption.cta"));
  const tag = hashtagFrom(data.org.name);
  lines.push("", [t("socialPost.caption.tags"), tag].filter(Boolean).join(" "));
  return lines.join("\n");
}

/** Erfolgspost eines Kunden: Freigabe-Status und Generator für Beitrag, Story und Reel. */
export default async function SocialPostPage({ params, searchParams }: PageProps<"/app/kunden/[id]/erfolgspost">) {
  const { membership, permissions } = await requireStaff();
  if (!permissions.has("progress.view") || membership.kind === "personal") redirect("/app?denied=1");
  const { id } = await params;
  const sp = await searchParams;
  const from = typeof sp.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.from) ? sp.from : undefined;
  const { t, locale } = await getT();
  const data = await loadSocialData(id, { from, orgId: membership.organizationId });
  if (!data) notFound();
  const tz = await loadOrgTz(membership.organizationId);
  const c = data.consent;
  const granted = c?.status === "granted";
  const slides = availableSlides(c, data.availability);
  const allowed: Record<(typeof ELEMENTS)[number], boolean> = {
    photos: Boolean(c?.allow_photos), weight: Boolean(c?.allow_weight), strength: Boolean(c?.allow_strength), training: Boolean(c?.allow_training), quote: Boolean(c?.quote),
  };
  const captions = granted ? Object.fromEntries(locales.map((l) => [l, caption(data, l)])) as Record<Locale, string> : null;

  return (
    <>
      <Link href={`/app/kunden/${id}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {data.client.firstName}</Link>
      <PageHeader title={t("socialPost.coach.title")} description={t("socialPost.coach.subtitle", { name: data.client.firstName })} />
      <Card className="mb-6" data-testid="social-consent-status">
        <CardBody className="space-y-3">
          <Badge tone={granted ? "success" : "neutral"}>
            {!c ? t("socialPost.coach.statuses.none")
              : granted && c.consent_at ? t("socialPost.coach.statuses.granted", { date: formatDate(c.consent_at, locale, tz) })
                : t("socialPost.coach.statuses.requested", { date: formatDate(c.requested_at ?? data.to, locale, tz) })}
          </Badge>
          {granted ? (
            <>
              <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                {ELEMENTS.map((el) => (
                  <li key={el} className={allowed[el] ? "flex items-center gap-1.5 text-fg" : "flex items-center gap-1.5 text-fg-3 line-through"}>
                    {allowed[el] ? <Check className="size-4 text-success" aria-hidden /> : <X className="size-4" aria-hidden />}
                    {t(`socialPost.coach.elements.${el}` as MessageKey)}
                    <span className="sr-only">({allowed[el] ? t("socialPost.coach.allowed") : t("socialPost.coach.notAllowed")})</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-fg-2">{c.display_name ? t("socialPost.coach.nameShown", { name: c.display_name }) : t("socialPost.coach.nameAnonymous")}</p>
              <p className="text-xs text-fg-3">{t("socialPost.coach.reminder")}</p>
            </>
          ) : (
            <>
              <p className="text-sm text-fg-2">{t("socialPost.coach.noConsent")}</p>
              {data.client.linked
                ? <ActionForm action={requestSocialConsentAction} submitLabel={t("socialPost.coach.request")} variant="secondary" hidden={{ clientId: id }} />
                : <p className="text-xs text-fg-3">{t("socialPost.coach.noAccount")}</p>}
            </>
          )}
        </CardBody>
      </Card>

      {granted && slides.length <= 1 && !data.consent?.quote && (
        <Alert tone="info">{t("socialPost.coach.noData")}</Alert>
      )}
      {granted && captions && (
        <Card>
          <CardHeader title={t("socialPost.coach.builder.settings")} />
          <CardBody>
            <SocialPostBuilder
              clientId={id}
              slides={slides}
              photos={data.photos.map((p) => ({ id: p.id, fileId: p.file_id, date: p.date, label: formatDate(p.date, locale) }))}
              hasName={Boolean(c.display_name)}
              from={data.from}
              to={data.to}
              uiLocale={locale}
              captions={captions}
            />
          </CardBody>
        </Card>
      )}
    </>
  );
}
