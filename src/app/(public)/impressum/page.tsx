import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/feedback";
import { LegalBody } from "@/components/legal/legal-body";

export const metadata: Metadata = { title: "Impressum", alternates: { canonical: "/impressum" } };

export default async function Page() {
  const { t } = await getT();
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">{t("marketing.footer.imprint")}</h1>
      <Alert tone="warning" className="mb-8">{t("marketing.legalDraft")}</Alert>
      <LegalBody doc="impressum" />
    </article>
  );
}
