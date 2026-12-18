# iOS-App (A-I-1)

Native Hülle (Capacitor 9) für **https://a-i-1.de**. Die App lädt das Portal direkt – neue Web-Funktionen sind
ohne App-Update sofort in der App. Native Zusätze erreicht die Webseite über `window.Capacitor.Plugins`
(Helfer: `src/lib/native/bridge.ts`), aktuell:

- **Apple Health** (`@capgo/capacitor-health`): Schlaf, Ruhepuls, HRV → Erholungsampel (`/kunde/erholung`,
  Karte „Direkt aus Apple Health“, Server-Action `importAppleHealthAction`). Nur Lesen.
- **Passkeys/Face ID** über `webcredentials:a-i-1.de` (Datei `/.well-known/apple-app-site-association`).
- Offline-Seite (`www/offline.html`, de/en/tr), Startbild und Icon aus der CI-Komposition.

| | |
|---|---|
| Bundle-ID | `de.vyronshop.ai1` (Team `9Q2D3H58Y6`) |
| Anzeigename | A-I-1 |
| Mindest-iOS | 16, nur iPhone, Hochformat |
| User-Agent-Zusatz | `A-I-1-iOS` (Web kann die App erkennen) |

## Bauen (ohne Mac)

Codemagic, Workflow `ios-testflight` in `/codemagic.yaml`: Bundle-ID-Funktionen setzen, Zertifikat/Profil
holen bzw. anlegen, `npm ci && npx cap sync ios`, IPA bauen, zu TestFlight hochladen. Start manuell oder per API:

```bash
curl -H "x-auth-token: $CODEMAGIC_API_TOKEN" -H "Content-Type: application/json" \
  -d '{"appId":"<codemagic-app-id>","workflowId":"ios-testflight","branch":"main"}' https://api.codemagic.io/builds
```

Voraussetzungen in Codemagic: App-Store-Connect-Integration „A-I-1 Build“ (App-Manager-Schlüssel) und
Variablengruppe `ios_signing` mit `CERTIFICATE_PRIVATE_KEY`.

## Lokal ändern

Node ≥ 24 nötig (Capacitor-CLI). `cd mobile && npm install && npx cap sync ios`.
Icon/Startbild neu: im Haupt-Repo `node mobile/scripts/ios-assets.mjs`.
Xcode-Projekt-Einstellungen (Entitlements, Sprachen) wurden mit dem Ruby-Gem `xcodeproj` gesetzt.
