import { MUSCLE_IMAGE_SLUGS } from "./muscle-image-slugs";

/** Sprachen, in denen Muskelbilder vorliegen (Bildtexte sind fest im Bild). */
export const MUSCLE_IMAGE_LANGS = ["de", "en", "tr"] as const;
export type MuscleImageLang = (typeof MUSCLE_IMAGE_LANGS)[number];

function toLang(locale: string): MuscleImageLang {
  return (MUSCLE_IMAGE_LANGS as readonly string[]).includes(locale) ? (locale as MuscleImageLang) : "de";
}

/**
 * URL des Muskelbilds (primär/sekundär) einer Bibliotheksübung – oder null,
 * wenn es keines gibt (z. B. eigene Übungen der Organisation).
 */
export function muscleImageUrl(slug: string | null | undefined, locale: string): string | null {
  if (!slug || !MUSCLE_IMAGE_SLUGS.has(slug)) return null;
  return `/uebungen/muskelbilder/${toLang(locale)}/${slug}.webp`;
}

/** Slug nur für Bibliotheksübungen weitergeben (eigene Übungen haben keine Bilder). */
export function librarySlug(e: { slug: string | null; organization_id: string | null }): string | null {
  return e.organization_id === null ? e.slug : null;
}
