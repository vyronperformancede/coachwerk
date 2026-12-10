import { publicEnv } from "@/lib/env";

/** Öffentliche URL eines Website-Bildes (Bucket site-assets). */
export function siteAssetUrl(path: string | null | undefined) {
  return path ? `${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/site-assets/${path}` : null;
}

/** Zeilenweise Liste aus einem Textfeld (leere Zeilen entfernt, Länge begrenzt). */
export function lines(raw: string, max: number, maxLen: number) {
  return raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, max).map((l) => l.slice(0, maxLen));
}

export const SITE_FORMATS = ["online", "in_person", "hybrid"] as const;
