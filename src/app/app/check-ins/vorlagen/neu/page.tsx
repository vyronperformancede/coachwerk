import Link from "next/link";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { TemplateEditor } from "../template-editor";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("checkinTemplate");

export default async function NewTemplatePage() {
  await requirePermission("checkins.manage");
  const { t } = await getT();
  return (
    <>
      <Link href="/app/check-ins?tab=templates" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("checkins.tabTemplates")}</Link>
      <PageHeader title={t("checkins.templates.new")} />
      <TemplateEditor id={null} name="" description="" questions={[]} />
    </>
  );
}
