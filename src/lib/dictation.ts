/** Spracheingabe (Diktat): Modus der Organisation und Sprache der Erkennung. */
export const DICTATION_MODES = ["off", "local", "cloud"] as const;
export type DictationMode = (typeof DICTATION_MODES)[number];
export const DICTATION_ACK_KEY = "aio.dictation.ack.v1";

export const dictationLang = (locale: string) => (locale === "en" ? "en-US" : locale === "tr" ? "tr-TR" : "de-DE");
export const isDictationMode = (v: unknown): v is DictationMode => typeof v === "string" && (DICTATION_MODES as readonly string[]).includes(v);
