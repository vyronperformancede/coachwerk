import type { Messages } from "./messages/de";
import { brand } from "@/config/brand";

type Join<K, P> = K extends string ? (P extends string ? `${K}.${P}` : never) : never;
type Paths<T> = T extends string ? never : { [K in keyof T]: T[K] extends string ? K : Join<K, Paths<T[K]>> }[keyof T];

/** Alle gültigen Übersetzungsschlüssel, z. B. "auth.login.title". */
export type MessageKey = Paths<Messages>;
export type TranslateFn = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function createTranslator(messages: Messages): TranslateFn {
  return (key, vars) => {
    let node: unknown = messages;
    for (const part of key.split(".")) {
      node = (node as Record<string, unknown> | undefined)?.[part];
    }
    let text = typeof node === "string" ? node : key;
    text = text.replaceAll("{product}", brand.productName).replaceAll("{company}", brand.company);
    if (vars) {
      for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
    }
    return text;
  };
}
