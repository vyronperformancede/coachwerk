import type { TranslateFn } from "@/i18n/translate";

type T = TranslateFn;

/** „Chrome auf Windows“, „iPhone-App“ … – lesbare Gerätebeschreibung in der Sprache der Person. */
export function deviceText(t: T, d: { browser: string; os: string; kind: string }) {
  if (d.kind === "app") return t("sAll.devices.app");
  const browser = d.browser || t("sAll.devices.unknownBrowser");
  return d.os ? t("sAll.devices.browserOn", { browser, os: d.os }) : browser;
}
