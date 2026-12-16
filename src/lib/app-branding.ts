import { siteAssetUrl } from "@/lib/site";

/**
 * Eigenes Coach-Branding der Kunden-App (Business-Funktion „branding“).
 * Daten kommen aus den RPCs app_branding / app_branding_for_host (nur bei aktiver Funktion gefüllt).
 */
export interface AppBranding {
  orgId: string;
  slug: string;
  /** Name in Kopfzeile, Browser-Tab und auf dem Startbildschirm */
  appName: string;
  orgName: string;
  accent: string | null;
  logoUrl: string | null;
  /** Basis-Pfad der App-Icons im Bucket site-assets (Dateien `<pfad>-180.png`, `-192.png`, `-512.png`, `-maskable-512.png`) */
  iconPath: string | null;
  /** bestätigte eigene Domain (nur mit globalem Schalter) */
  customDomain: string | null;
}

/** Header, über den Layouts erfahren, dass die Anfrage über die eigene Domain eines Coaches kommt (setzt nur der Proxy). */
export const BRAND_ORG_HEADER = "x-cw-brand-org";

export const APP_ICON_SIZES = [180, 192, 512] as const;

const HEX = /^#[0-9A-Fa-f]{6}$/;
const ICON_PATH = /^[0-9a-f-]{36}\/appicon-[0-9a-f-]{36}$/;

export function parseAppBranding(raw: unknown): AppBranding | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === "string" && (r[k] as string).trim() ? (r[k] as string).trim() : null);
  const id = str("id"), slug = str("slug"), name = str("name");
  if (!id || !slug || !name) return null;
  const accent = str("accent_color");
  const icon = str("app_icon_path");
  return {
    orgId: id, slug, orgName: name, appName: str("app_name") ?? name,
    accent: accent && HEX.test(accent) ? accent : null,
    logoUrl: siteAssetUrl(str("logo_path")),
    iconPath: icon && ICON_PATH.test(icon) ? icon : null,
    customDomain: str("custom_domain"),
  };
}

/** Öffentliche URL eines App-Icons; `maskable` = Android-Variante mit Sicherheitsrand. */
export function appIconUrl(path: string, size: 180 | 192 | 512, maskable = false) {
  return siteAssetUrl(`${path}${maskable ? "-maskable" : ""}-${size}.png`)!;
}

/** Hostname normalisieren und prüfen (gleiche Regeln wie die Datenbank-Prüfung). */
export function normalizeDomain(input: string): string | null {
  let d = input.trim().toLowerCase();
  d = d.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/\.$/, "");
  if (d.length > 253 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)) return null;
  if (/(^|\.)(a-i-1\.de|vyronshop\.de|vercel\.app|vercel\.com|localhost)$/.test(d)) return null;
  return d;
}

/** Apex-Domain (z. B. coach.de) braucht einen A-Eintrag, Subdomain (app.coach.de) einen CNAME. */
export const isApexDomain = (d: string) => d.split(".").length === 2;

/** Pfade, die auf einer Coach-Domain erreichbar sind (Kunden-App, Anmeldung, Rechtstexte, Technik). */
const CUSTOM_DOMAIN_PATHS = ["/kunde", "/login", "/passwort-vergessen", "/passwort-neu", "/einladung", "/auth", "/api", "/offline", "/sicherheit", "/impressum", "/datenschutz", "/agb", "/nutzungsbedingungen"];
export function allowedOnCustomDomain(path: string) {
  return CUSTOM_DOMAIN_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
}
