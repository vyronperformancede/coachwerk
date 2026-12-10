# Roadmap

Alle 36 Phasen der Spezifikation (§45) sind umgesetzt; der ehrliche Stand je Modul steht in
[IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). Diese Liste enthält, was danach folgt.

## Vor dem Go-live (Voraussetzungen, nicht Entwicklung)

1. Freigabe und Einrichtung der Online-Umgebung (Supabase-Projekt EU, Hosting, DNS, SMTP) – siehe DEPLOYMENT.md
2. Stripe-Testmodus End-to-End gegen Stripe prüfen (Checkout, Portal, Webhooks, Connect-Onboarding)
3. Rechtliche Prüfung: Rechtstexte, AV-Vertrag, Vertragsvorlagen, Zahlungsarchitektur/Connect, Plattformgebühr, Steuern
4. Endgültige Preise festlegen (im Super-Admin-Bereich pflegen)
5. Finales Logo, Icon, Favicon und Produktname (`src/config/brand.ts`, `public/icons/`)
6. Manuelle Prüfung: Screenreader/Tastatur, echte Geräte (iOS/Android-PWA, Push, Kamera-Barcode-Scanner)

## Technische Erweiterungen (priorisiert)

1. Virenscan für Uploads (z. B. ClamAV als eigener Dienst) – bisher Typprüfung per Magic Bytes und Neukodierung von Bildern
2. Verteiltes Rate Limiting (z. B. Postgres- oder Redis-basiert) für mehrere App-Instanzen
3. Globale Suche über alle Module (heute: Suche je Modul)
4. Profilbild-Upload für Kunden in der Kundenakte
5. Dateianhänge an Support-Tickets, geführte Produkttouren
6. Prozess für zweckgebundene, befristete Super-Admin-Ausnahmezugriffe (Tabelle vorhanden, Zugriff gesperrt)
7. Passkeys (WebAuthn)
8. Kalender-Synchronisierung Google/Microsoft, automatische Zoom/Meet-Links (OAuth-Apps nötig)
9. Stripe Tax nach steuerlicher Prüfung; Funktionssperren für Zusatzmodule auch in jeder Server Action
10. Englische URLs/hreflang für die öffentliche Website
11. Externe Fehlerüberwachung (nach AV-Vertrag) und Uptime-Monitoring auf `/api/health`
12. Native Apps (Capacitor o. ä.) für App Store/Play Store, danach Apple Health/Health Connect
13. Integrationen Garmin, Fitbit, Strava, Shopify; optionale Vialwerk-Verknüpfung mit separater Einwilligung
14. KI-Assistent aktivieren, sobald ein datenschutzkonformer Anbieter (EU, AV-Vertrag) freigegeben ist
