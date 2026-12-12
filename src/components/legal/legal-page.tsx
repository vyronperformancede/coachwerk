import Link from "next/link";
import { getT } from "@/i18n/server";
import { createTranslator, type MessageKey } from "@/i18n/translate";
import { dictionaries } from "@/i18n/dictionaries";
import { Alert } from "@/components/ui/feedback";
import { legalTextsActive } from "@/config/legal";
import { LegalBody, type LegalDoc } from "./legal-body";

/** `?fassung=de` zeigt in jeder Sprache die deutsche (maßgebliche) Fassung. */
export async function wantsGermanVersion(searchParams: Promise<Record<string, string | string[] | undefined>>) {
  return (await searchParams).fassung === "de";
}

/**
 * Hinweis über Rechtstexten in Englisch/Türkisch: Übersetzung nur zur Information, die deutsche Fassung ist maßgeblich.
 * Wird die deutsche Fassung angezeigt, führt ein Link zurück zur Übersetzung.
 */
export async function LegalTranslationNotice({ path, german }: { path: string; german: boolean }) {
  const { t, locale } = await getT();
  if (locale === "de") return null;
  return (
    <Alert tone="info" className="mb-8">
      {german ? t("marketing.legalTranslation.germanShown") : t("marketing.legalTranslation.notice")}{" "}
      <Link href={german ? path : `${path}?fassung=de`} className="font-medium underline underline-offset-2">
        {german ? t("marketing.legalTranslation.showTranslation") : t("marketing.legalTranslation.showGerman")}
      </Link>
    </Alert>
  );
}

/** Öffentliche Rechtsseite; der Entwurfshinweis erscheint nur, solange Pflichtangaben in src/config/legal.ts fehlen. */
export async function LegalPage({ doc, titleKey, path, german = false }: { doc: LegalDoc; titleKey: MessageKey; path: string; german?: boolean }) {
  const { t, locale } = await getT();
  const shown = german ? "de" : locale;
  const title = german ? createTranslator(dictionaries.de)(titleKey) : t(titleKey);
  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-3xl font-semibold tracking-tight" lang={shown}>{title}</h1>
      <LegalTranslationNotice path={path} german={german} />
      {!legalTextsActive() && <Alert tone="warning" className="mb-8">{t("marketing.legalDraft")}</Alert>}
      <div lang={shown}><LegalBody doc={doc} locale={shown} /></div>
    </article>
  );
}
