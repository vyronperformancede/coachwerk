import { getT } from "@/i18n/server";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { stripeConfig } from "@/lib/stripe";
import { requireSuperAdmin } from "@/server/auth";
import { stripeLivemode } from "@/server/promo";
import { describePromo, type PromoAudience } from "@/lib/promo";
import { pct } from "@/lib/admin-insights";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { CopyLink } from "@/components/billing/promo-code";
import { createPromoCodeAction, setPromoCodeActiveAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("promoCodes");

interface Row {
  id: string; code: string; campaign: string; audience: PromoAudience; percentOff: number | null; amountOffCents: number | null; currency: string;
  duration: "once" | "repeating" | "forever"; durationMonths: number | null; maxRedemptions: number | null; expiresAt: string | null;
  firstTimeOnly: boolean; livemode: boolean; active: boolean; created_at: string;
  redemptions: number; activeSubscriptions: number; revenueCents: number; firstDiscountCents: number;
  payingSubscriptions?: number; canceledSubscriptions?: number; mrrCents?: number;
}

/** Gutscheincodes für Aktionen (Instagram, Influencer): anlegen, deaktivieren, Auswertung je Code. */
export default async function AdminPromoCodesPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_promo_code_stats");
  const live = stripeLivemode();
  const all = ((data ?? []) as unknown as Row[]);
  // Codes des jeweils anderen Stripe-Modus (Test auf der Vorschau, Live in Produktion) ausblenden
  const rows = all.filter((r) => r.livemode === live);
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const sum = (k: "redemptions" | "activeSubscriptions" | "revenueCents") => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const configured = stripeConfig().configured;
  // Zusammenfassung je Kampagne (z. B. alle Codes der Coach-Kooperationen), sortiert nach Umsatz
  const campaigns = [...rows.reduce((m, r) => {
    const c = m.get(r.campaign) ?? { campaign: r.campaign, codes: 0, redemptions: 0, paying: 0, mrrCents: 0, revenueCents: 0 };
    c.codes++; c.redemptions += Number(r.redemptions); c.paying += Number(r.payingSubscriptions ?? 0);
    c.mrrCents += Number(r.mrrCents ?? 0); c.revenueCents += Number(r.revenueCents);
    return m.set(r.campaign, c);
  }, new Map<string, { campaign: string; codes: number; redemptions: number; paying: number; mrrCents: number; revenueCents: number }>()).values()]
    .sort((a, b) => b.revenueCents - a.revenueCents || b.redemptions - a.redemptions);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("promo.admin.title")} description={t("promo.admin.subtitle")} />
      <Alert tone={live ? "warning" : "info"}>{t(live ? "promo.admin.liveMode" : "promo.admin.testMode")}</Alert>

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={t("promo.admin.stats.redemptions")} value={formatNumber(sum("redemptions"), locale)} />
        <StatCard label={t("promo.admin.stats.activeSubscriptions")} value={formatNumber(sum("activeSubscriptions"), locale)} />
        <StatCard label={t("promo.admin.stats.revenue")} value={formatMoney(sum("revenueCents"), locale)} hint={t("promo.admin.stats.revenueHint")} />
      </div>

      <Card>
        <CardHeader title={t("promo.admin.new")} description={t("promo.admin.newHint")} />
        <CardBody>
          {!configured ? <Alert tone="warning">{t("billing.errors.notConfigured")}</Alert> : (
            <ActionForm action={createPromoCodeAction} submitLabel={t("promo.admin.create")} resetOnSuccess>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("promo.admin.code")} hint={t("promo.admin.codeHint")}>{(p) => <Input {...p} name="code" required maxLength={30} pattern="[A-Za-z0-9][A-Za-z0-9\-]{2,29}" className="uppercase" placeholder="AI1LAUNCH" autoComplete="off" />}</Field>
                <Field label={t("promo.admin.campaign")} hint={t("promo.admin.campaignHint")}>{(p) => <Input {...p} name="campaign" required maxLength={80} placeholder={t("promo.admin.campaignPlaceholder")} />}</Field>
                <Field label={t("promo.admin.audience")}>{(p) => (
                  <Select {...p} name="audience" defaultValue="all">
                    {(["all", "coach", "self"] as const).map((a) => <option key={a} value={a}>{t(`promo.audience.${a}` as MessageKey)}</option>)}
                  </Select>
                )}</Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("promo.admin.type")}>{(p) => (
                    <Select {...p} name="type" defaultValue="percent">
                      <option value="percent">{t("promo.admin.typePercent")}</option>
                      <option value="amount">{t("promo.admin.typeAmount")}</option>
                    </Select>
                  )}</Field>
                  <Field label={t("promo.admin.value")}>{(p) => <Input {...p} name="value" required inputMode="decimal" placeholder="20" />}</Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("promo.admin.duration")}>{(p) => (
                    <Select {...p} name="duration" defaultValue="repeating">
                      {(["once", "repeating", "forever"] as const).map((d) => <option key={d} value={d}>{t(`promo.admin.durations.${d}` as MessageKey)}</option>)}
                    </Select>
                  )}</Field>
                  <Field label={t("promo.admin.months")} hint={t("promo.admin.monthsHint")}>{(p) => <Input {...p} name="months" type="number" min={1} max={36} defaultValue={3} />}</Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t("promo.admin.maxRedemptions")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="maxRedemptions" type="number" min={1} max={100000} placeholder="100" />}</Field>
                  <Field label={t("promo.admin.expiresOn")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="expiresOn" type="date" />}</Field>
                </div>
              </div>
              <Checkbox name="firstTimeOnly" defaultChecked label={t("promo.admin.firstTimeOnly")} />
            </ActionForm>
          )}
        </CardBody>
      </Card>

      <section className="space-y-3" aria-labelledby="codes-h">
        {campaigns.length > 0 && (
          <Card>
            <CardHeader title={t("adminInsights.promo.campaignsTitle")} description={t("adminInsights.promo.campaignsHint")} />
            <CardBody>
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums" data-testid="promo-campaigns">
                  <thead className="text-left text-xs text-fg-3">
                    <tr>
                      <th className="py-2 pr-4 font-medium">{t("adminInsights.promo.campaign")}</th>
                      <th className="px-3 py-2 text-right font-medium">{t("adminInsights.promo.codes")}</th>
                      <th className="px-3 py-2 text-right font-medium">{t("adminInsights.promo.redemptions")}</th>
                      <th className="px-3 py-2 text-right font-medium">{t("adminInsights.promo.paying")}</th>
                      <th className="px-3 py-2 text-right font-medium">{t("adminInsights.promo.conversion")}</th>
                      <th className="px-3 py-2 text-right font-medium">{t("adminInsights.promo.mrr")}</th>
                      <th className="py-2 pl-3 text-right font-medium">{t("adminInsights.promo.revenue")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {campaigns.map((c) => (
                      <tr key={c.campaign}>
                        <td className="py-2 pr-4">{c.campaign}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(c.codes, locale)}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(c.redemptions, locale)}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(c.paying, locale)}</td>
                        <td className="px-3 py-2 text-right">{formatNumber(pct(c.paying, c.redemptions), locale, 1)} %</td>
                        <td className="px-3 py-2 text-right">{formatMoney(c.mrrCents, locale)}</td>
                        <td className="py-2 pl-3 text-right">{formatMoney(c.revenueCents, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        )}
        <h2 id="codes-h" className="text-lg font-semibold">{t("promo.admin.list")}</h2>
        {rows.length === 0 ? <EmptyState title={t("promo.admin.empty")} text={t("promo.admin.emptyText")} /> : rows.map((r) => {
          const link = `${site}/?code=${encodeURIComponent(r.code)}`;
          const limits = [
            t(`promo.audience.${r.audience}` as MessageKey),
            r.maxRedemptions ? t("promo.admin.maxShort", { max: formatNumber(r.maxRedemptions, locale) }) : null,
            r.expiresAt ? t("promo.admin.untilShort", { date: formatDate(r.expiresAt, locale) }) : null,
            r.firstTimeOnly ? t("promo.admin.firstTimeShort") : null,
          ].filter(Boolean).join(" · ");
          return (
            <Card key={r.id} data-testid="promo-row" data-code={r.code}>
              <CardBody className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-lg font-semibold text-gold">{r.code}</span>
                      <Badge tone={r.active ? "success" : "neutral"}>{t(r.active ? "promo.admin.active" : "promo.admin.inactive")}</Badge>
                    </p>
                    <p className="text-sm text-fg">{r.campaign}</p>
                    <p className="text-sm text-fg-2">{describePromo(r, t, locale)}</p>
                    <p className="text-xs text-fg-3">{limits}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {r.active && <CopyLink link={link} label={t("promo.admin.copyLink")} />}
                    <form action={setPromoCodeActiveAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="active" value={String(!r.active)} />
                      <Button type="submit" variant={r.active ? "secondary" : "ghost"} size="sm">{t(r.active ? "promo.admin.deactivate" : "promo.admin.activate")}</Button>
                    </form>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-3 border-t border-line pt-3 text-sm sm:grid-cols-4 lg:grid-cols-7">
                  <div><dt className="text-xs text-fg-3">{t("promo.admin.stats.redemptions")}</dt><dd className="font-semibold tabular-nums">{formatNumber(r.redemptions, locale)}{r.maxRedemptions ? ` / ${formatNumber(r.maxRedemptions, locale)}` : ""}</dd></div>
                  <div><dt className="text-xs text-fg-3">{t("promo.admin.stats.activeSubscriptions")}</dt><dd className="font-semibold tabular-nums">{formatNumber(r.activeSubscriptions, locale)}</dd></div>
                  <div><dt className="text-xs text-fg-3">{t("promo.admin.stats.revenue")}</dt><dd className="font-semibold tabular-nums">{formatMoney(r.revenueCents, locale, r.currency)}</dd></div>
                  <div><dt className="text-xs text-fg-3">{t("promo.admin.stats.discount")}</dt><dd className="font-semibold tabular-nums">{formatMoney(r.firstDiscountCents, locale, r.currency)}</dd></div>
                  <div><dt className="text-xs text-fg-3">{t("adminInsights.promo.paying")}</dt><dd className="font-semibold tabular-nums">{formatNumber(r.payingSubscriptions ?? 0, locale)}</dd></div>
                  <div><dt className="text-xs text-fg-3">{t("adminInsights.promo.canceled")}</dt><dd className="font-semibold tabular-nums">{formatNumber(r.canceledSubscriptions ?? 0, locale)}</dd></div>
                  <div><dt className="text-xs text-fg-3">{t("adminInsights.promo.mrr")}</dt><dd className="font-semibold tabular-nums">{formatMoney(r.mrrCents ?? 0, locale, r.currency)}</dd></div>
                </dl>
              </CardBody>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
