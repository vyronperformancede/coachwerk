import { getT } from "@/i18n/server";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { Card, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";

export default async function AdminHome() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("admin.title")} description={t("admin.overviewText")} />
      <Alert tone="info">{t("admin.notice")}</Alert>
      <Card>
        <CardHeader title={t("admin.plans")} description={t("admin.plansText")} action={<ButtonLink href="/admin/tarife" variant="secondary" size="sm">{t("admin.plans")}</ButtonLink>} />
      </Card>
    </div>
  );
}
