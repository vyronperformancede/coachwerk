import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Alert } from "@/components/ui/feedback";
import { LegalBody } from "@/components/legal/legal-body";

export const metadata: Metadata = { title: "Datenschutzerklärung", alternates: { canonical: "/datenschutz" } };

export default async function Page() {
  const { t } = await getT();
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">{t("marketing.footer.privacy")}</h1>
      <Alert tone="warning" className="mb-8">{t("marketing.legalDraft")}</Alert>
      <LegalBody doc="datenschutz" />
    </article>
  );
}
