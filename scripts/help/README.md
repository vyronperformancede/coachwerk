# Hilfe-Center: Screenshots und PDFs

Texte: `src/content/help/{de,en,tr}.ts` (gleiche Schlüssel, Unit-Test prüft Schritte/Tipps je Sprache).
Aufbau, Screenshot-Seiten und „?“-Verknüpfungen: `src/content/help/registry.ts`.

Bilder (`public/hilfe/<sprache>/<slug>.webp`) und PDFs (`assets/help-pdf/<bereich>-<sprache>.pdf`) entstehen
nur lokal mit fiktiven Daten – nie gegen Produktion:

```bash
sudo dockerd &            # falls nötig
npx supabase start
pnpm demo:seed            # Passwort aus der Ausgabe merken
pnpm help:seed            # Selbst-Trackerin, Super-Admin mit 2FA, Enterprise + Steckbrief für die Demo
pnpm build && pnpm start
DEMO_PASSWORD=… pnpm help:shots              # alle Screenshots + PDFs
DEMO_PASSWORD=… pnpm help:shots --only=cardio,messwerte
DEMO_PASSWORD=… pnpm help:shots --pdf        # nur PDFs (nach Textänderungen)
```

Speisekarten-Scanner: vorher `node scripts/help/menu-demo-image.mjs` (fiktive Karte) und den lokalen KI-Ersatz
`node tests/e2e/support/fake-anthropic.mjs 4010` starten; die App dann mit `ANTHROPIC_API_KEY=fake ANTHROPIC_BASE_URL=http://127.0.0.1:4010`.

Ohne systemweites Playwright-Chromium: `PW_CHROMIUM=/pfad/zu/chromium` setzen.
Nach jeder Textänderung die PDFs neu erzeugen, nach UI-Änderungen die betroffenen Screenshots.
Die Admin-PDFs liegen bewusst nicht unter `public/`; `/hilfe/<bereich>/pdf` liefert sie nur an Super-Admins mit 2FA.
