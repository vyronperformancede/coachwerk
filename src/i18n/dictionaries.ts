import { isLocale, type Locale } from "./config";
import { de, type Messages } from "./messages/de";
import { en } from "./messages/en";
import { tr } from "./messages/tr";

export const dictionaries: Record<Locale, Messages> = { de, en, tr };

/** Wörterbuch für eine (ggf. ungeprüfte) Sprache, z. B. für E-Mails/Push an Empfänger mit eigener Sprache. */
export const messagesFor = (locale: unknown): Messages => dictionaries[isLocale(locale) ? locale : "de"];
