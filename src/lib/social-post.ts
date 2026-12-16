/**
 * Erfolgspost: Social-Media-Beitrag aus der Erfolgsgeschichte eines Kunden (reine Funktionen, getestet).
 * Datenschutz: Gezeigt wird nur, was der Kunde ausdrücklich freigegeben hat (client_social_consents) –
 * Fotos zusätzlich nur mit Veröffentlichungs-Erlaubnis am einzelnen Bild. Die URL der Bild-Route enthält
 * nur die Auswahl, keine Werte; alle Werte werden serverseitig berechnet.
 */
import { z } from "zod";
import { locales, type Locale } from "@/i18n/config";

export const SOCIAL_FORMATS = { post: { width: 1080, height: 1350 }, story: { width: 1080, height: 1920 } } as const;
export type SocialFormat = keyof typeof SOCIAL_FORMATS;

/** Folien eines Karussells bzw. Reels, in fester Reihenfolge */
export const SOCIAL_SLIDES = ["cover", "beforeAfter", "numbers", "curve", "quote"] as const;
export type SocialSlide = (typeof SOCIAL_SLIDES)[number];

export interface SocialConsent {
  status: string;
  allow_photos: boolean;
  allow_weight: boolean;
  allow_strength: boolean;
  allow_training: boolean;
  quote: string | null;
  display_name: string | null;
}

/** Daten, die für die Folien zur Verfügung stehen (bereits auf die Freigabe gefiltert) */
export interface SocialAvailability {
  photos: number;
  weightPoints: number;
  prs: number;
  workouts: number;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optUuid = z.string().uuid().optional().catch(undefined);

export const socialQuerySchema = z.object({
  f: z.enum(["post", "story"]).catch("post"),
  slide: z.enum(SOCIAL_SLIDES).catch("cover"),
  before: optUuid,
  after: optUuid,
  from: isoDate.optional().catch(undefined),
  lang: z.enum(locales as unknown as [Locale, ...Locale[]]).optional().catch(undefined),
  /** Name ausblenden (nur strenger als die Freigabe, nie lockerer) */
  name: z.string().optional().transform((v) => v !== "0"),
});
export type SocialQuery = z.infer<typeof socialQuerySchema>;

export function parseSocialQuery(params: URLSearchParams): SocialQuery {
  return socialQuerySchema.parse(Object.fromEntries(params));
}

/** Welche Folien mit dieser Freigabe und diesen Daten sinnvoll sind. Titelfolie immer. */
export function availableSlides(consent: SocialConsent | null, data: SocialAvailability): SocialSlide[] {
  if (!consent || consent.status !== "granted") return [];
  const out: SocialSlide[] = ["cover"];
  if (consent.allow_photos && data.photos >= 2) out.push("beforeAfter");
  const hasNumbers = (consent.allow_weight && data.weightPoints >= 2) || (consent.allow_strength && data.prs > 0) || (consent.allow_training && data.workouts > 0);
  if (hasNumbers) out.push("numbers");
  if (consent.allow_weight && data.weightPoints >= 3) out.push("curve");
  if (consent.quote) out.push("quote");
  return out;
}

/**
 * SVG-Pfad (Linie) für eine Verlaufskurve in einem Rechteck w×h mit Innenabstand pad.
 * Datumsabstände werden zeitlich korrekt abgebildet. Leer bei weniger als zwei Punkten.
 */
export function curvePath(points: { date: string; value: number }[], w: number, h: number, pad = 0): { line: string; area: string; first: [number, number]; last: [number, number] } | null {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 2) return null;
  const t = sorted.map((p) => Date.parse(`${p.date}T00:00:00Z`));
  const t0 = t[0];
  const span = Math.max(1, t[t.length - 1] - t0);
  const vals = sorted.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;
  const xy = sorted.map((p, i): [number, number] => {
    const x = pad + ((t[i] - t0) / span) * (w - 2 * pad);
    const y = max === min ? h / 2 : pad + (1 - (p.value - min) / range) * (h - 2 * pad);
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  });
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  const area = `${line} L${xy[xy.length - 1][0]} ${h} L${xy[0][0]} ${h} Z`;
  return { line, area, first: xy[0], last: xy[xy.length - 1] };
}

/** Dauer zwischen zwei Daten in ganzen Wochen (mindestens 1) */
export function weeksBetween(from: string, to: string): number {
  const d = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;
  return Math.max(1, Math.round(d / 7));
}

/** Zahl mit Vorzeichen (−/+) und Einheit, z. B. „−8,4 kg“ */
export function signed(value: number, unit: string, locale: string): string {
  const abs = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Math.abs(value));
  return `${value < 0 ? "−" : value > 0 ? "+" : ""}${abs} ${unit}`;
}

/** Akzentfarbe des Coaches oder Gold; nur gültige Hex-Farben */
export function accentOrGold(accent: string | null | undefined, gold: string): string {
  return accent && /^#[0-9a-f]{6}$/i.test(accent) ? accent : gold;
}

/** Hashtag aus dem Namen des Coaches (nur Buchstaben/Ziffern, max. 30 Zeichen) */
export function hashtagFrom(name: string): string | null {
  const tag = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]/gu, "").slice(0, 30);
  return tag.length >= 2 ? `#${tag}` : null;
}

/** Dateiname für Downloads, z. B. „erfolgspost-1-cover-post.png“ */
export function slideFileName(index: number, slide: SocialSlide, format: SocialFormat, ext = "png"): string {
  return `erfolgspost-${index + 1}-${slide}-${format}.${ext}`;
}
