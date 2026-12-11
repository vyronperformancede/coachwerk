import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { Alert } from "@/components/ui/feedback";
import { legalTextsActive } from "@/config/legal";
import { LegalBody, type LegalDoc } from "./legal-body";

/** Öffentliche Rechtsseite; der Entwurfshinweis erscheint nur, solange Pflichtangaben in src/config/legal.ts fehlen. */
export async function LegalPage({ doc, titleKey }: { doc: LegalDoc; titleKey: MessageKey }) {
  const { t } = await getT();
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-semibold tracking-tight">{t(titleKey)}</h1>
      {!legalTextsActive() && <Alert tone="warning" className="mb-8">{t("marketing.legalDraft")}</Alert>}
      <LegalBody doc={doc} />
    </article>
  );
}
