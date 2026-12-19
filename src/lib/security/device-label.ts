/**
 * Grobe Gerätebeschreibung aus dem User-Agent (Browser, System, Geräteart) für „Angemeldete Geräte“.
 * Absichtlich ohne Versionsnummern und ohne IP-Adresse: genug zum Wiedererkennen, nicht zum Verfolgen.
 */
export type DeviceKind = "desktop" | "mobile" | "tablet" | "app";
export interface DeviceLabel { browser: string; os: string; kind: DeviceKind }

export function parseUserAgent(ua: string | null | undefined): DeviceLabel {
  const s = (ua ?? "").slice(0, 512);
  // Eigene iPhone-App (Capacitor-Hülle) meldet sich mit „A-I-1-iOS“ (mobile/capacitor.config.ts)
  const isApp = /A-I-1-iOS/.test(s);
  const os =
    /iPad/.test(s) ? "iPadOS"
    : /iPhone|iPod/.test(s) ? "iOS"
    : /Android/.test(s) ? "Android"
    : /Windows NT/.test(s) ? "Windows"
    : /CrOS/.test(s) ? "ChromeOS"
    : /Mac OS X|Macintosh/.test(s) ? "macOS"
    : /Linux/.test(s) ? "Linux"
    : "";
  const browser =
    /Edg(e|A|iOS)?\//.test(s) ? "Edge"
    : /OPR\/|Opera/.test(s) ? "Opera"
    : /SamsungBrowser\//.test(s) ? "Samsung Internet"
    : /Firefox\/|FxiOS\//.test(s) ? "Firefox"
    : /Chrome\/|CriOS\//.test(s) ? "Chrome"
    : /Safari\//.test(s) && /Version\//.test(s) ? "Safari"
    : "";
  const tablet = /iPad|Tablet/.test(s) || (/Android/.test(s) && !/Mobile/.test(s));
  const mobile = !tablet && /Mobile|iPhone|iPod|Android/.test(s);
  return { browser, os, kind: isApp ? "app" : tablet ? "tablet" : mobile ? "mobile" : "desktop" };
}
