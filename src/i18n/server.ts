import "server-only";
import { cookies, headers } from "next/headers";
import { isLocale, LOCALE_COOKIE, localeFromAcceptLanguage, type Locale } from "./config";
import { createTranslator } from "./translate";
import type { Messages } from "./messages/de";
import { dictionaries } from "./dictionaries";

export async function getLocale(): Promise<Locale> {
  const fromCookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  const accept = (await headers()).get("accept-language") ?? "";
  return localeFromAcceptLanguage(accept);
}

export async function getMessages(locale?: Locale): Promise<Messages> {
  return dictionaries[locale ?? (await getLocale())];
}

export async function getT() {
  const locale = await getLocale();
  return { t: createTranslator(dictionaries[locale]), locale };
}
