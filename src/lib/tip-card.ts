/**
 * Tipp-Karten (Runde 3): Instagram-Bild im Branding des Coaches (Logo, Akzentfarbe, Website).
 * Alles steht in der Bild-Adresse, gespeichert wird nichts.
 */
import { SOCIAL_FORMATS, type SocialFormat } from "./social-post";
import { isLocale, type Locale } from "@/i18n/config";

export const TIP_KINDS = ["tip", "myth", "list", "quote"] as const;
export type TipKind = (typeof TIP_KINDS)[number];
export const TIP_LIMITS = { title: 90, body: 420, line: 90, lines: 5, author: 60 } as const;

export interface TipCard { kind: TipKind; f: SocialFormat; title: string; body: string; author: string; lang: Locale | null }

const clean = (v: string | null, max: number) => (v ?? "").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim().slice(0, max);

export function parseTipQuery(sp: URLSearchParams): TipCard {
  const kind = TIP_KINDS.includes(sp.get("k") as TipKind) ? (sp.get("k") as TipKind) : "tip";
  const f: SocialFormat = sp.get("f") === "story" ? "story" : "post";
  const lang = sp.get("lang");
  return { kind, f, title: clean(sp.get("t"), TIP_LIMITS.title), body: clean(sp.get("b"), TIP_LIMITS.body), author: clean(sp.get("a"), TIP_LIMITS.author), lang: lang && isLocale(lang) ? lang : null };
}

export function tipQuery(c: Omit<TipCard, "lang"> & { lang?: Locale | null }): string {
  const p = new URLSearchParams({ k: c.kind, f: c.f, t: c.title, b: c.body });
  if (c.author) p.set("a", c.author);
  if (c.lang) p.set("lang", c.lang);
  return p.toString();
}

/** Liste: eine Zeile je Punkt, höchstens 5, leere Zeilen und Aufzählungszeichen entfernt. */
export function listLines(body: string): string[] {
  return body.split("\n").map((l) => l.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, "").trim().slice(0, TIP_LIMITS.line)).filter(Boolean).slice(0, TIP_LIMITS.lines);
}

/** Schriftgröße nach Textlänge, damit lange Tipps nicht aus der Karte laufen. */
export function bodySize(len: number, story: boolean): number {
  const base = len > 300 ? 40 : len > 200 ? 46 : len > 120 ? 54 : 62;
  return story ? Math.round(base * 1.15) : base;
}

export { SOCIAL_FORMATS };
