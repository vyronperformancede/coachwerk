/**
 * ZENTRALE BRANDING-KONFIGURATION
 * ------------------------------------------------------------------
 * Produktname: "VYRON A-I-1" (All in One), Logo-Freigabe 10.12.2026.
 * Bei Markenänderungen nur diese Datei, die Logo-Komponente
 * (src/components/brand/logo.tsx) und die Assets austauschen:
 *   pnpm icons <ordner-mit-original-logos>   → public/brand/*, public/icons/*, src/app/icon.png
 * Alle UI-Texte beziehen den Produktnamen über den Platzhalter {product}.
 */
export const brand = {
  productName: "VYRON A-I-1",
  shortName: "VYRON A-I-1",
  /** Alternativtext der Bildmarke (Logo-Grafiken) */
  logoAlt: "VYRON A-I-1",
  tagline: "All in One",
  claim: "One Brand. One Vision. One System.",
  poweredBy: "Powered by VYRON A-I-1",
  company: "VYRON",
  /** Vorgesehene Produktionsdomain (über NEXT_PUBLIC_SITE_URL überschreibbar) */
  defaultUrl: "https://coachwerk.vyronshop.de",
  themeColor: "#080808",
  /** Logo-Grafiken (transparente WebP, aus den Originalen erzeugt) mit Pixelmaßen */
  logos: {
    mark: { src: "/brand/mark.webp", width: 256, height: 154 },
    wordmark: { src: "/brand/wordmark.webp", width: 572, height: 96 },
    suffix: { src: "/brand/a-i-1.webp", width: 317, height: 72 },
    full: { src: "/brand/logo-full.webp", width: 960, height: 1159 },
  },
  icons: {
    favicon: "/icon.png",
    png192: "/icons/icon-192.png",
    png512: "/icons/icon-512.png",
    maskable512: "/icons/icon-maskable-512.png",
    apple: "/icons/apple-touch-icon.png",
  },
} as const;
