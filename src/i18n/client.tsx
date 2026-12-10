"use client";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Messages } from "./messages/de";
import type { Locale } from "./config";
import { createTranslator, type TranslateFn } from "./translate";

const I18nContext = createContext<{ t: TranslateFn; locale: Locale } | null>(null);

export function I18nProvider({ messages, locale, children }: { messages: Messages; locale: Locale; children: ReactNode }) {
  const value = useMemo(() => ({ t: createTranslator(messages), locale }), [messages, locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useT must be used inside I18nProvider");
  return ctx;
}
