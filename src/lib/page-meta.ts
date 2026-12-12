import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import type { Messages } from "@/i18n/messages/de";

export type PageTitleKey = keyof Messages["pageTitles"];

/** Übersetzter Browser-Tab-Titel einer Seite (Sprache aus Cookie bzw. Profil); weitere Metadaten werden übernommen. */
export async function pageMetadata(key: PageTitleKey, extra: Metadata = {}): Promise<Metadata> {
  const { t } = await getT();
  return { ...extra, title: t(`pageTitles.${key}` as MessageKey) };
}
