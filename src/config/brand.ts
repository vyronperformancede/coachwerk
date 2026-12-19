/**
 * ZENTRALE BRANDING-KONFIGURATION
 * ------------------------------------------------------------------
 * Produktname: "A-I-1 by VYRON" (A-I-1 = All in One), finales Branding-Paket vom 10.12.2026.
 * Bei Markenänderungen nur diese Datei, die Logo-Komponente
 * (src/components/brand/logo.tsx) und die Assets austauschen:
 *   pnpm icons <ordner-des-branding-pakets>   → public/branding/*, public/branding/icons/*, assets/brand/*
 * Logos werden nie neu gezeichnet, umgefärbt, beschnitten oder verzerrt – nur unverändert oder
 * proportional verkleinert verwendet (siehe scripts/generate-icons.mjs).
 * Alle UI-Texte beziehen den Produktnamen über den Platzhalter {product}.
 */
export const brand = {
  productName: "A-I-1 by VYRON",
  /** Kurzname für Startbildschirm-Icons und Browser-Tabs */
  shortName: "A-I-1",
  /** Alternativtext der Bildmarke (Logo-Grafiken) */
  logoAlt: "A-I-1 by VYRON",
  /** Untertitel (Englisch, sprachunabhängig) */
  tagline: "All in One Fitness Platform",
  /** Offizieller Slogan (sprachunabhängig, als HTML-Text) */
  claim: "ONE BRAND. ONE VISION. ONE SYSTEM.",
  poweredBy: "Powered by A-I-1 by VYRON",
  company: "VYRON",
  /** Vorgesehene Produktionsdomain (über NEXT_PUBLIC_SITE_URL überschreibbar) */
  defaultUrl: "https://a-i-1.de",
  /** iPhone-App im App Store (Apple-ID 6849361974, Bundle de.vyronshop.ai1, Quellcode in mobile/) */
  appStoreUrl: "https://apps.apple.com/app/id6849361974",
  themeColor: "#080808",
  gold: "#CFAE5A",
  /** Logo-Grafiken (aus dem Branding-Paket, proportional verkleinert) mit Pixelmaßen */
  logos: {
    /** Original-VYRON-V (Bildmarke) */
    mark: { src: "/branding/vyron-v-512.webp", width: 512, height: 302 },
    /** Header-/Navigationsvariante: V + A-I-1 + by VYRON */
    header: { src: "/branding/header-700.webp", width: 700, height: 235 },
    /** CI-Komposition (quadratisch, transparent) für Login, Landingpage und Druck */
    full: { src: "/branding/ci-logo-1024.webp", width: 1024, height: 1024 },
  },
  icons: {
    favicon: "/branding/icons/favicon.ico",
    png16: "/branding/icons/icon-16.png",
    png32: "/branding/icons/icon-32.png",
    png48: "/branding/icons/icon-48.png",
    /** Startbildschirm-/App-Icons: CI-Komposition „V + A-I-1 + by VYRON“ auf #080808 (scripts/app-icons.mjs) */
    apple: "/branding/icons/app-icon-180.png",
    png192: "/branding/icons/app-icon-192.png",
    png512: "/branding/icons/app-icon-512.png",
    /** Android-„maskable“: dieselbe Komposition kleiner, innerhalb der Safe-Zone (max. ca. 37 % Radius, Grenze 40 %) */
    maskable192: "/branding/icons/app-maskable-192.png",
    maskable512: "/branding/icons/app-maskable-512.png",
  },
} as const;
