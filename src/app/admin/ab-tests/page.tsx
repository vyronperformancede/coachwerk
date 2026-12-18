import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { locales } from "@/i18n/config";
import { requireSuperAdmin } from "@/server/auth";
import { loadAbExperiments } from "@/server/admin-growth";
import { createAbAction } from "@/server/admin-growth-actions";
import { abSummary } from "@/lib/admin-growth/ab-test";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Textarea } from "@/components/ui/form";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { AbControls } from "@/components/admin-growth/buttons";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminAbTests");

export default async function AdminAbTestsPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const { experiments, stats } = await loadAbExperiments();
  const pct = (v: number) => `${formatNumber(v * 100, locale, 1)} %`;
  const n = (v: number) => formatNumber(v, locale);
  const heroA = { title: t("marketing.heroTitle"), subtitle: t("marketing.heroSubtitle") };
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("adminGrowth.ab.title")} description={t("adminGrowth.ab.lead")} />
      <Alert>{t("adminGrowth.ab.privacy")} {t("adminGrowth.ab.priceNote")}</Alert>
      {experiments.length === 0 ? <EmptyState title={t("adminGrowth.ab.empty")} /> : (
        <ul className="space-y-3" data-testid="ab-tests">
          {experiments.map((e) => {
            const s = abSummary(stats.filter((r) => r.experiment_key === e.key));
            const ended = !!e.ended_at && !e.active;
            const b = e.variant_b[locale] ?? e.variant_b.de ?? {};
            return (
              <li key={e.key}>
                <Card>
                  <CardBody className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-fg">{e.name}</p>
                      {e.active ? <Badge tone="success">{t("adminGrowth.ab.running", { date: formatDate(e.started_at ?? e.created_at, locale) })}</Badge>
                        : ended ? <Badge>{t("adminGrowth.ab.ended")}</Badge> : <Badge tone="info">{t("adminGrowth.ab.draft")}</Badge>}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(["a", "b"] as const).map((v) => (
                        <div key={v} className="rounded-lg border border-line p-3 text-sm">
                          <p className="text-xs font-medium text-fg-3">{v === "a" ? t("adminGrowth.ab.variantA") : t("adminGrowth.ab.variantB")}</p>
                          <p className="mt-1 font-semibold">{v === "a" ? heroA.title : (b.title ?? heroA.title)}</p>
                          <p className="text-fg-2">{v === "a" ? heroA.subtitle : (b.subtitle ?? heroA.subtitle)}</p>
                          <p className="mt-2 text-xs text-fg-2">
                            {t("adminGrowth.ab.views")}: {n(s[v].views)} · {t("adminGrowth.ab.clicks")}: {n(s[v].clicks)} · {t("adminGrowth.ab.rate")}: {pct(s[v].rate)}
                          </p>
                        </div>
                      ))}
                    </div>
                    <p className="text-sm text-fg-2" data-testid="ab-verdict">
                      {t(`adminGrowth.ab.verdicts.${s.verdict}`)}
                      {s.uplift != null && s.verdict !== "collecting" && ` ${t("adminGrowth.ab.uplift", { value: `${s.uplift >= 0 ? "+" : ""}${pct(s.uplift)}` })}`}
                      {s.pValue != null && ` · ${t("adminGrowth.ab.pValue", { value: formatNumber(s.pValue, locale, 3) })}`}
                    </p>
                    <AbControls abKey={e.key} active={e.active} ended={ended} />
                  </CardBody>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
      <Card>
        <CardBody>
          <h2 className="mb-3 font-semibold">{t("adminGrowth.ab.newTitle")}</h2>
          <ActionForm action={createAbAction} submitLabel={t("adminGrowth.ab.create")} resetOnSuccess>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.ab.name")}</span>
              <Input name="name" required maxLength={80} />
            </label>
            {locales.map((l) => (
              <div key={l} className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5 text-sm font-medium">
                  <span>{t("adminGrowth.ab.bTitle", { lang: l.toUpperCase() })} <span className="font-normal text-fg-3">({t("adminGrowth.ab.optional")})</span></span>
                  <Input name={`${l}_title`} maxLength={120} />
                </label>
                <label className="block space-y-1.5 text-sm font-medium">
                  <span>{t("adminGrowth.ab.bSubtitle", { lang: l.toUpperCase() })} <span className="font-normal text-fg-3">({t("adminGrowth.ab.optional")})</span></span>
                  <Textarea name={`${l}_subtitle`} rows={2} maxLength={300} />
                </label>
              </div>
            ))}
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
