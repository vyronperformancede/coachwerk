import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { formatDate, formatMoney, formatNumber } from "@/i18n/format";
import { Alert, PageHeader, StatCard } from "@/components/ui/feedback";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { formatBytes, loadPlatformStats } from "@/server/admin";
import { createClient } from "@/lib/supabase/server";
import type { MessageKey } from "@/i18n/translate";
import Link from "next/link";
import { loadActionList, loadRevenueOverview } from "@/server/admin-insights";
import { smallBusinessAlert, smallBusinessStatus } from "@/lib/admin-insights";

export default async function AdminHome() {
  await requireSuperAdmin(); // Layout und Seite rendern parallel – Prüfung auch hier
  const { t, locale } = await getT();
  const s = await loadPlatformStats();
  const ref = ((await (await createClient()).rpc("admin_referral_stats")).data ?? null) as { registered: number; qualified: number; rewarded: number; rewardCents: number } | null;
  const n = (v: number) => formatNumber(v, locale);
  const cancels = ((await (await createClient()).rpc("cancellation_stats", { p_days: 90 })).data ?? null) as
    { byReason: Record<string, number>; byOutcome: Record<string, number>; comments: { reason: string | null; comment: string; at: string }[] } | null;
  const byPlan = Object.entries(s.subscriptions.byPlan).sort((a, b) => b[1] - a[1]);
  // Hinweise aus den Auswertungen (Fehler einer Auswertung blenden nur den Hinweis aus)
  const [overview, actions] = await Promise.all([loadRevenueOverview().catch(() => null), loadActionList().catch(() => null)]);
  const sbAlert = overview ? smallBusinessAlert(smallBusinessStatus(Number(overview.paidThisYearCents), overview.mrrCents, overview.smallBusiness ?? {}, new Date())) : "ok";
  const openActions = actions ? actions.trials.length + actions.payments.length : 0;
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("admin.title")} description={t("admin.overviewText")} />
      <Alert tone="info">{t("admin.notice")}</Alert>
      {sbAlert !== "ok" && (
        <Alert tone={sbAlert === "over" ? "danger" : "warning"} title={t(sbAlert === "over" ? "adminInsights.home.sbOver" : "adminInsights.home.sbWarn")}>
          <Link href="/admin/umsatz#kleinunternehmer" className="text-gold underline underline-offset-2">{t("adminInsights.smallBusiness.open")}</Link>
        </Alert>
      )}
      {actions && openActions > 0 && (
        <Alert tone="warning" title={t("adminInsights.actions.title")}>
          <Link href="/admin/aufgaben" className="text-gold underline underline-offset-2">
            {t("adminInsights.actions.homeHint", { trials: actions.trials.length, payments: actions.payments.length })}
          </Link>
        </Alert>
      )}
      <section aria-label={t("admin.overview")} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t("admin.stats.orgs")} value={n(s.organizations.total)}
          hint={t("admin.stats.orgsHint", { active: s.organizations.active, suspended: s.organizations.suspended, new: s.organizations.new30 })} />
        <StatCard label={t("admin.stats.users")} value={n(s.users.total)} hint={t("admin.stats.usersHint", { new: s.users.new30, locked: s.users.locked })} />
        <StatCard label={t("admin.stats.coaches")} value={n(s.activeCoaches)} />
        <StatCard label={t("admin.stats.clients")} value={n(s.activeClients)} />
        <StatCard label={t("admin.stats.subs")} value={n(s.subscriptions.active)} />
        <StatCard label={t("admin.stats.trials")} value={n(s.subscriptions.trialing)} />
        <StatCard label={t("admin.stats.pastDue")} value={n(s.subscriptions.pastDue)} />
        <StatCard label={t("admin.stats.canceled")} value={n(s.subscriptions.canceled30)} />
        <StatCard label={t("admin.stats.mrr")} value={formatMoney(s.mrrCents, locale)} hint={t("admin.stats.revenueHint", { unpriced: s.subscriptions.unpriced })} />
        <StatCard label={t("admin.stats.arr")} value={formatMoney(s.arrCents, locale)} />
        <StatCard label={t("admin.stats.storage")} value={formatBytes(s.storageBytes)} />
        <StatCard label={t("admin.stats.errors")} value={n(s.errors24h)} />
        {ref && (
          <StatCard label={t("growth.referral.adminStat")} value={n(ref.rewarded)}
            hint={t("growth.referral.adminStatHint", { registered: ref.registered, qualified: ref.qualified, credit: formatMoney(ref.rewardCents, locale) })} />
        )}
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={t("admin.stats.byPlan")} />
          <CardBody>
            {byPlan.length ? (
              <ul className="divide-y divide-line text-sm">
                {byPlan.map(([plan, count]) => <li key={plan} className="flex justify-between py-2"><span className="text-fg-2">{plan}</span><span className="tabular-nums text-fg">{n(count)}</span></li>)}
              </ul>
            ) : <p className="text-sm text-fg-3">{t("admin.logs.empty")}</p>}
          </CardBody>
        </Card>
        {cancels && (
          <Card className="md:col-span-2" data-testid="admin-cancellations">
            <CardHeader title={t("loyalty.cancel.admin.title")} description={t("loyalty.cancel.admin.subtitle")} />
            <CardBody className="grid gap-6 md:grid-cols-3">
              {([["reasons", cancels.byReason], ["outcomes", cancels.byOutcome]] as const).map(([k, map]) => (
                <div key={k}>
                  <h3 className="text-sm font-medium">{t(`loyalty.cancel.admin.${k}` as MessageKey)}</h3>
                  {Object.keys(map).length === 0 ? <p className="text-sm text-fg-3">{t("loyalty.cancel.admin.empty")}</p> : (
                    <ul className="divide-y divide-line text-sm">
                      {Object.entries(map).sort((a, b) => b[1] - a[1]).map(([key, count]) => (
                        <li key={key} className="flex justify-between py-1.5">
                          <span className="text-fg-2">{k === "reasons"
                            ? (key === "none" ? t("loyalty.cancel.admin.none") : t(`loyalty.cancel.reasons.${key}` as MessageKey))
                            : t(`loyalty.cancel.admin.outcomeNames.${key}` as MessageKey)}</span>
                          <span className="tabular-nums">{n(count)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              <div>
                <h3 className="text-sm font-medium">{t("loyalty.cancel.admin.comments")}</h3>
                {cancels.comments.length === 0 ? <p className="text-sm text-fg-3">{t("loyalty.cancel.admin.empty")}</p> : (
                  <ul className="space-y-2 text-sm">
                    {cancels.comments.slice(0, 10).map((c, i) => (
                      <li key={i}><span className="text-xs text-fg-3">{formatDate(c.at, locale)}</span><p className="text-fg-2">{c.comment}</p></li>
                    ))}
                  </ul>
                )}
              </div>
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title={t("admin.stats.privacy")} description={n(s.openPrivacyRequests)}
            action={<ButtonLink href="/admin/datenschutz" variant="secondary" size="sm">{t("admin.nav.privacy")}</ButtonLink>} />
          <CardHeader title={t("admin.plans")} description={t("admin.plansText")}
            action={<ButtonLink href="/admin/tarife" variant="secondary" size="sm">{t("admin.plans")}</ButtonLink>} />
        </Card>
      </div>
    </div>
  );
}
