import "server-only";
import { cookies, headers } from "next/headers";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from "./config";
import { createTranslator } from "./translate";
import { de, type Messages } from "./messages/de";
import { en } from "./messages/en";

const dictionaries: Record<Locale, Messages> = { de, en };

export async function getLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  const accept = (await headers()).get("accept-language") ?? "";
  return accept.toLowerCase().startsWith("en") ? "en" : defaultLocale;
}

export async function getMessages(locale?: Locale): Promise<Messages> {
  return dictionaries[locale ?? (await getLocale())];
}

export async function getT() {
  const locale = await getLocale();
  return { t: createTranslator(dictionaries[locale]), locale };
}
