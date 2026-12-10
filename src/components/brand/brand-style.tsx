/**
 * White-Label: überschreibt die Akzentfarbe pro Organisation.
 * Nur validierte Hex-Werte werden übernommen (kein CSS-Injection-Risiko).
 */
export function BrandStyle({ accent }: { accent: string | null }) {
  if (!accent || !/^#[0-9A-Fa-f]{6}$/.test(accent)) return null;
  return <style>{`:root{--cw-accent:${accent};--cw-focus:${accent};}`}</style>;
}
