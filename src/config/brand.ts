/**
 * ZENTRALE BRANDING-KONFIGURATION
 * ------------------------------------------------------------------
 * Arbeitstitel bis zur finalen Markenfreigabe: "VYRON Coaching Suite".
 * Beim finalen Rebranding nur diese Datei, die Logo-Komponente
 * (src/components/brand/logo.tsx) und die Dateien in public/brand/ bzw.
 * public/icons/ austauschen. Alle UI-Texte beziehen den Produktnamen
 * über den Platzhalter {product} aus dieser Datei.
 */
export const brand = {
  productName: "VYRON Coaching Suite",
  shortName: "VYRON Coaching",
  /** Wortmarke im Logo (zweizeilig) */
  wordmark: "VYRON",
  wordmarkSub: "COACHING SUITE",
  poweredBy: "Powered by VYRON Coaching Suite",
  company: "VYRON",
  /** Vorgesehene Produktionsdomain (über NEXT_PUBLIC_SITE_URL überschreibbar) */
  defaultUrl: "https://coachwerk.vyronshop.de",
  themeColor: "#080808",
  icons: {
    svg: "/icons/icon.svg",
    png192: "/icons/icon-192.png",
    png512: "/icons/icon-512.png",
    maskable512: "/icons/icon-maskable-512.png",
    apple: "/icons/apple-touch-icon.png",
  },
} as const;
