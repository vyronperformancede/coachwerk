import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { requireStaff } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { TipCardBuilder } from "./tip-card-builder";

export const generateMetadata = () => pageMetadata("tipCards");

export default async function TipCardsPage() {
  const { membership } = await requireStaff();
  if (membership.kind === "personal") redirect("/kunde");
  const { t, locale } = await getT();
  return (
    <>
      <PageHeader title={t("coachExtra.tips.title")} description={t("coachExtra.tips.lead")} />
      <TipCardBuilder locale={locale} />
    </>
  );
}
