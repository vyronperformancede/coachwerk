/**
 * Brücke zur nativen iOS-App (Capacitor-Hülle in mobile/). Die App lädt a-i-1.de direkt und
 * spritzt `window.Capacitor` ein; im normalen Browser ist alles hier `false`/`null`.
 * Bewusst ohne @capacitor/core-Abhängigkeit im Web-Bundle.
 */
type CapacitorGlobal = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: Record<string, unknown>;
};

function cap(): CapacitorGlobal | null {
  if (typeof window === "undefined") return null;
  return ((window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor) ?? null;
}

/** Läuft die Seite in der nativen iOS-App? */
export function isNativeIos(): boolean {
  try {
    const c = cap();
    return !!c?.isNativePlatform?.() && c.getPlatform?.() === "ios";
  } catch {
    return false;
  }
}

/** Natives Plugin oder `null`, wenn nicht in der App bzw. Plugin fehlt (ältere App-Version). */
export function nativePlugin<T>(name: string): T | null {
  try {
    const c = cap();
    if (!c?.isNativePlatform?.() || (c.isPluginAvailable && !c.isPluginAvailable(name))) return null;
    return (c.Plugins?.[name] as T | undefined) ?? null;
  } catch {
    return null;
  }
}
