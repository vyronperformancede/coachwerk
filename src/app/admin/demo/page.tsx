import { getT } from "@/i18n/server";
import { formatDateTime, formatNumber } from "@/i18n/format";
import { createServiceClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { DEMO_ROLES, findDemoAccount } from "@/server/demo";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { DemoLinkControls } from "./controls";

export const generateMetadata = () => pageMetadata("superAdmin", { robots: { index: false, follow: false } });

/** Demo-Zugang per Link: je Rolle ein widerrufbarer Anmeldelink auf das Demo-Konto. */
export default async function AdminDemoLinksPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const db = createServiceClient();
  const { data: links } = await db.from("demo_access_links").select("role, created_at, last_used_at, use_count").is("revoked_at", null);
  const accounts = await Promise.all(DEMO_ROLES.map((r) => findDemoAccount(db, r)));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("demo.admin.title")} description={t("demo.admin.subtitle")} />
      <Alert>{t("demo.admin.howTo")}</Alert>
      {DEMO_ROLES.map((role, i) => {
        const link = (links ?? []).find((l) => l.role === role);
        const account = accounts[i];
        return (
          <Card key={role}>
            <CardHeader title={t(`demo.admin.roles.${role}`)} description={t(`demo.admin.target.${role}`)}
              action={<Badge tone={link ? "success" : "neutral"}>{link ? t("demo.admin.statusActive", { date: formatDateTime(link.created_at, locale) }) : t("demo.admin.statusNone")}</Badge>} />
            <CardBody className="space-y-3 text-sm">
              {account
                ? <p className="text-fg-2">{t("demo.admin.account")}: <span className="text-fg">{account.email}</span></p>
                : <Alert tone="warning">{t("demo.admin.noAccount")}</Alert>}
              {link && (
                <p className="text-fg-2">{link.last_used_at
                  ? t("demo.admin.lastUsed", { date: formatDateTime(link.last_used_at, locale), count: formatNumber(link.use_count, locale) })
                  : t("demo.admin.neverUsed")}</p>
              )}
              <DemoLinkControls role={role} active={Boolean(link)} hasAccount={Boolean(account)} />
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}
