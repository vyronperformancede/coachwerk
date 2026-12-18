import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { formatDateTime, formatNumber } from "@/i18n/format";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { FeatureFlagForm, SystemNoticeForm } from "@/components/admin/admin-forms";
import { createClient } from "@/lib/supabase/server";
import { stripeConfig } from "@/lib/stripe";
import { loadSystemStatus } from "@/server/admin";
import { loadIncidents } from "@/server/admin-ops";
import { SystemWatchCard } from "@/components/admin-ops/system-watch-card";
import { BannerAdminCard } from "@/components/admin-growth/banner-admin-card";
import pkg from "../../../../package.json";

export default async function AdminSystemPage() {
  await requireSuperAdmin(); // Layout und Seite rendern parallel – Prüfung auch hier
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [status, settings, flags, incidents] = await Promise.all([
    loadSystemStatus(),
    supabase.from("system_settings").select("key, value").in("key", ["system.maintenance", "system.announcement", "billing.promotion_codes"]),
    supabase.from("feature_flags").select("key, description, enabled").order("key"),
    loadIncidents(),
  ]);
  const setting = (k: string) => (settings.data?.find((s) => s.key === k)?.value ?? {}) as Record<string, unknown>;
  const maintenance = setting("system.maintenance");
  const announcement = setting("system.announcement");
  const stripe = stripeConfig();
  const integrations = [
    { label: t("admin.system.stripeMode"), ok: stripe.configured && !stripe.allowLive },
    { label: "Stripe Webhook", ok: stripe.webhookConfigured },
    { label: t("admin.system.smtp"), ok: !!process.env.SMTP_HOST },
    { label: t("admin.system.cron"), ok: (process.env.CRON_SECRET ?? "").length >= 32 },
  ];
  const n = (v: number) => formatNumber(v, locale);
  const rows: [string, string][] = [
    [t("admin.system.dbTime"), formatDateTime(status.dbTime, locale)],
    [t("admin.system.lastJob"), status.lastJobRun?.at ? formatDateTime(status.lastJobRun.at, locale) : t("admin.system.noJob")],
    [t("admin.system.queue"), n(status.automationQueue.pending)],
    [t("admin.system.queueFailed"), n(status.automationQueue.failed24h)],
    [t("admin.system.outbox"), n(status.emailOutbox.pending)],
    [t("admin.system.outboxFailed"), n(status.emailOutbox.failed7d)],
    [t("admin.system.stripeEvents"), n(status.stripeEvents24h)],
    [t("admin.stats.errors"), n(status.errors24h)],
    [t("admin.system.migrations"), n(status.migrations)],
    [t("admin.system.version"), `${pkg.version}${process.env.VERCEL_GIT_COMMIT_SHA ? ` (${process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)})` : ""}`],
  ];
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("admin.system.title")} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title={t("admin.system.statusTitle")} />
          <CardBody>
            <dl className="divide-y divide-line text-sm">
              {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-fg-2">{k}</dt><dd className="text-right tabular-nums text-fg">{v}</dd></div>)}
            </dl>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("admin.system.integrations")} />
          <CardBody>
            <ul className="divide-y divide-line text-sm">
              {integrations.map((i) => (
                <li key={i.label} className="flex justify-between gap-4 py-2">
                  <span className="text-fg-2">{i.label}</span>
                  <Badge tone={i.ok ? "success" : "warning"}>{i.ok ? t("admin.system.configured") : t("admin.system.notConfigured")}</Badge>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
      <SystemWatchCard incidents={incidents} />
      <BannerAdminCard />
      <Card>
        <CardHeader title={t("admin.system.noticeTitle")} />
        <CardBody>
          <SystemNoticeForm values={{
            maintenance: maintenance.enabled === true, maintenanceMessage: String(maintenance.message ?? ""),
            announcement: announcement.enabled === true, announcementMessage: String(announcement.message ?? ""), tone: String(announcement.tone ?? "info"),
            promotionCodes: setting("billing.promotion_codes").enabled === true,
          }} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("admin.flags.title")} />
        <CardBody className="space-y-4">
          {(flags.data ?? []).length === 0 && <p className="text-sm text-fg-3">{t("admin.flags.empty")}</p>}
          {(flags.data ?? []).map((f) => <FeatureFlagForm key={f.key} flag={f} />)}
          <div className="border-t border-line pt-4"><FeatureFlagForm /></div>
        </CardBody>
      </Card>
    </div>
  );
}
