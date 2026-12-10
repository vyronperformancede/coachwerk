# Konzepte §23–28 (nicht ohne Freigabe umgesetzt)

Stand: 10.12.2026. Diese Bereiche hängen von Entwicklerkonten, kostenpflichtigen Diensten oder rechtlicher Prüfung ab.
Es wurde nichts veröffentlicht, gebucht oder mit fremden Plattformen verbunden. Was bereits funktioniert, steht jeweils unter „Ist“.

## §23 Native Apps (iOS/Android)

**Ist:** Installierbare PWA mit Offline-Training, Push (VAPID nötig), Update-Hinweis. Funktioniert auf Android vollständig,
auf iOS ab 16.4 nach „Zum Home-Bildschirm“.

**Empfohlener Weg:** Capacitor-Hülle um die bestehende Web-App (eine Codebasis), native Ergänzungen nur dort, wo nötig
(Push über APNs/FCM, Kamera für QR-Check-in, später HealthKit/Health Connect).

**Voraussetzungen (EXT):** Apple Developer Program (99 USD/Jahr), Google Play Console (25 USD einmalig), D-U-N-S-Nummer
für das Firmenkonto, Datenschutzangaben je Store („Privacy Nutrition Label“, „Data safety“), Support-URL, Löschfunktion
in der App (vorhanden: `/kunde/datenschutz`).

**Zahlungsregeln (RECHT, vor Einreichung prüfen):**
- Apple 3.1.3(d) „Person-to-Person Services“: Echtzeit-Coaching zwischen zwei Personen darf außerhalb von In-App-Kauf bezahlt
  werden. Digitale Inhalte ohne Echtzeit-Betreuung (Kurse, On-Demand-Programme, §12/13) fallen grundsätzlich unter In-App-Kauf
  (3.1.1), außer es greifen Sonderregeln (EU-Bedingungen für externe Kauf-Links, neue einheitliche EU-Bedingungen ab 1.10.2026,
  US-Storefront). Sicherster Start: In der App **keine Kaufbuttons** für digitale Inhalte; Kauf nur im Web.
- Coach-Tarife (B2B, Abo von VYRON A-I-1) im Web abschließen; die App ist für bestehende Konten.
- Google Play: Zahlungsrichtlinie (Play Billing für digitale Güter; Ausnahmen für Dienstleistungen außerhalb der App,
  User-Choice-Billing in EU/EWR).

**Aufwand:** ca. 2–3 Wochen für Hülle, Push, Store-Einträge und Review-Runden.

## §24 Wearables und Gesundheitsplattformen

**Ist:** Manuelle Erfassung (Schritte, Schlaf, Gewicht, Aktivitäten), Gewohnheiten, Check-ins. Keine Live-Verbindungen vorgetäuscht.

| Quelle | Zugang | Voraussetzung |
|---|---|---|
| Apple Health | Nur nativ (HealthKit), kein Web-API | iOS-App (§23), Zweckangabe, Einwilligung |
| Health Connect (Android) | Nur nativ | Android-App, Google-Freigabe der Datentypen |
| Garmin | Health API (Partnerprogramm, Antrag) | Geschäftskonto, Freigabe durch Garmin |
| Fitbit | Web API (OAuth) | App-Registrierung, Prüfung für Gesundheitsdaten |
| Strava | API (OAuth), strenge Nutzungsbedingungen | Registrierung, Rate-Limits |
| Oura, Whoop, Polar | OAuth-APIs | jeweils Entwicklerregistrierung |

**Datenschutz:** Gesundheitsdaten (Art. 9 DSGVO) nur mit ausdrücklicher Einwilligung je Quelle und Datentyp, Widerruf mit Löschung,
standardmäßig aus (wie §31/32). Import in eine eigene Tabelle `wearable_samples` mit Quelle, Zeitraum, Typ; Freigabe an Coaches
nur über die bestehenden Gesundheitsfreigaben (`health_shares`).

## §25 White Label

**Ist:** Logo und Akzentfarbe je Organisation, Coach-Website `/coach/<slug>`, zentrale Marke in `src/config/brand.ts`.

**Ausbaustufen:**
1. Eigene Domain je Organisation: Vercel-Domains-API + DNS-Prüfung + automatisches Zertifikat (Kosten und Domain-Grenzen
   des Vercel-Tarifs vorher prüfen), Supabase-Auth-Weiterleitungen je Domain.
2. Eigener Absender für E-Mails: SMTP-Dienst mit Domain-Verifizierung (SPF/DKIM) je Organisation.
3. Eigene App im Store je Coach: Apple 4.2.6 erlaubt Vorlagen-Apps nur, wenn der Inhaber selbst einreicht → pro Coach eigenes
   Entwicklerkonto. Hoher Betreuungsaufwand; empfohlen erst ab Enterprise-Tarif.

## §26 Videotelefonie

**Ist:** Termine mit Online-Link (Zoom/Meet-Link manuell), PT-Live-Modus für Präsenztraining.

**Optionen (Stand 10.12.2026, Listenpreise):**

| Option | Kosten | Bemerkung |
|---|---|---|
| Externer Link (Zoom, Meet, Teams) | 0 € für uns | heute schon nutzbar; Daten beim Anbieter des Coaches |
| Jitsi selbst betrieben | Server ab ca. 20–60 €/Monat + Betrieb | volle Datenhoheit, Wartung und Skalierung selbst |
| LiveKit Cloud | Build 0 $ (5.000 Teilnehmerminuten), Ship ab 50 $/Monat (150.000 Min., danach 0,0005 $/Min.), Aufnahme extra | Open Source, auch selbst betreibbar |
| Daily | 10.000 Min./Monat frei, danach 0,004 $/Teilnehmerminute, Aufnahme 0,0135 $/Min. | einfache Einbindung; EU-Datenhaltung vorher klären |

**Beispielrechnung:** 50 Coaches × 20 Einzelgespräche × 45 Min. × 2 Teilnehmer = 90.000 Teilnehmerminuten/Monat →
LiveKit Ship ca. 50 $, Daily ca. 320 $. Aufnahmen nur mit Einwilligung beider Seiten.

**Empfehlung:** Zunächst externe Links (vorhanden). Bei Bedarf LiveKit (Cloud in der EU oder selbst betrieben), AVV abschließen.
Buchung erst nach Freigabe.

## §27 Coach-Marktplatz

**Ist:** Öffentliche Coach-Websites mit Profil, Paketen, Kontaktformular → Interessent im CRM.

**Konzept:** Verzeichnis `/coaches` aus veröffentlichten Coach-Websites mit ausdrücklicher Zustimmung zur Listung, Filter nach
Schwerpunkt, Sprache, Ort/online. Keine Gesundheitsdaten, keine Bewertungen ohne verifizierte Kundenbeziehung, keine erfundenen
Qualifikationen (nur bestätigte Angaben). Hinter Feature-Flag `marketplace.coaches`, standardmäßig aus.

**Rechtlich (RECHT):** Plattform-Pflichten nach DSA (Kontaktstelle, Meldeverfahren, Transparenz zum Ranking), P2B-Verordnung,
UWG bei Bewertungen.

## §28 Programm-Marktplatz

**Konzept:** Coaches verkaufen Kurse/Programme (§12/13 vorhanden) an Endkunden anderer Coaches. Zahlung nur über Stripe Connect
(Plattformgebühr, Auszahlung an Coaches).

**Voraussetzungen (RECHT/EXT):** Stripe Connect live (Plattformvertrag, KYC der Coaches), Umsatzsteuer (OSS, ggf.
Plattformhaftung § 25e UStG), Widerrufsrecht für digitale Inhalte, AGB für Käufer und Verkäufer, DSA-Pflichten,
Moderation von Inhalten. Umsetzung erst nach rechtlicher, steuerlicher und Zahlungsprüfung.

## Quellen

- [LiveKit Preise](https://livekit.com/pricing), [Daily Preise](https://www.daily.co/pricing/video-sdk/)
- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Apple EU-Updates](https://developer.apple.com/news/?id=awedznci)
