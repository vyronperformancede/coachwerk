import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Native iOS-Hülle für das Portal. Die App lädt https://a-i-1.de direkt; neue Web-Funktionen
 * sind damit ohne App-Update sofort in der App. Native Zusätze (Apple Health …) erreicht die
 * Webseite über `window.Capacitor.Plugins` (siehe src/lib/native/ im Haupt-Repo).
 */
const config: CapacitorConfig = {
  appId: "de.vyronshop.ai1",
  appName: "A-I-1",
  webDir: "www",
  server: {
    url: "https://a-i-1.de/app",
    allowNavigation: ["a-i-1.de", "www.a-i-1.de", "appleid.apple.com", "*.supabase.co", "checkout.stripe.com", "billing.stripe.com"],
    errorPath: "offline.html",
  },
  ios: {
    contentInset: "never",
    backgroundColor: "#080808",
    appendUserAgent: "A-I-1-iOS",
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 800, backgroundColor: "#080808", showSpinner: false, launchAutoHide: true },
    PushNotifications: { presentationOptions: ["banner", "list", "badge", "sound"] },
    StatusBar: { style: "DARK", backgroundColor: "#080808", overlaysWebView: false },
  },
};

export default config;
