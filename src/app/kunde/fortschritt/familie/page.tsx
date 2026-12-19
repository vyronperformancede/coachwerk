import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requireClient } from "@/server/auth";
import { loadFamilyShares } from "@/server/s4";
import { PageHeader, Badge, Alert } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { pageMetadata } from "@/lib/page-meta";
import { FamilyShareForm, RevokeShareButton } from "./share-form";

export const generateMetadata = () => pageMetadata("familyShare");

/** Fortschritt per Lese-Link mit Familie oder Freunden teilen (Kunden und Selbst-Tracker). */
export default async function FamilySharePage() {
  const { clientId } = await requireClient();
  const [{ t, locale }, links] = await Promise.all([getT(), loadFamilyShares(clientId)]);
  const tone = { active: "success", expired: "neutral", revoked: "neutral" } as const;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title={t("sAll.family.title")} description={t("sAll.family.subtitle")}
        actions={<ButtonLink href="/kunde/fortschritt" variant="secondary">{t("common.back")}</ButtonLink>} />
      <Card>
        <CardHeader title={t("sAll.family.newTitle")} />
        <CardBody><FamilyShareForm /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("sAll.family.listTitle")} />
        <CardBody>
          {links.length ? (
            <ul className="divide-y divide-line" data-testid="family-links">
              {links.map((l) => (
                <li key={l.id} className="flex flex-wrap items-start gap-3 py-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="break-words">{l.label}</span>
                      <Badge tone={tone[l.state]}>{t(`sAll.family.${l.state}`)}</Badge>
                    </p>
                    <p className="text-xs text-fg-3">
                      {t("sAll.family.shows", { list: l.stats.map((s) => t(`sAll.family.stats.${s}`).split(" (")[0]).join(", ") })}
                    </p>
                    <p className="text-xs text-fg-3">
                      {l.expiresAt ? t("sAll.family.until", { date: formatDate(l.expiresAt, locale) }) : t("sAll.family.noExpiry")}
                      {" · "}{t("sAll.family.views", { count: l.viewCount })}
                      {l.lastViewedAt && <> · {t("sAll.family.lastView", { date: formatDate(l.lastViewedAt, locale) })}</>}
                    </p>
                  </div>
                  {l.state === "active" && <RevokeShareButton id={l.id} />}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-fg-3">{t("sAll.family.listEmpty")}</p>}
        </CardBody>
      </Card>
      <Alert>{t("sAll.family.privacy")}</Alert>
    </div>
  );
}
