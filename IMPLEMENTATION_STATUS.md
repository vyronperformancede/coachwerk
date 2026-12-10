# Umsetzungsstand

Legende: ✅ fertig und getestet · 🟡 teilweise · ⏳ nicht begonnen · 🔑 externe Zugangsdaten nötig · ⚖️ rechtliche Prüfung nötig

Stand: 2026-12-10 (Ende Phase 6: Gewohnheiten und Aktivitäten)

| # | Phase (Spezifikation §45) | Status | Anmerkungen |
|---|---|---|---|
| 1 | Projektanalyse und Architektur | ✅ | Vialwerk war aus dieser Umgebung **nicht zugänglich** – Architektur/Design daher nicht abgeglichen. Farbwerte laut Vorgabe |
| 2 | Datenmodell und Migrationen | 🟡 | Fundament, CRM, Training, Ernährung, private Dateiablage, Check-ins, Fortschritt, Gewohnheiten/Aktivitäten fertig; weitere Modultabellen folgen je Phase |
| 3 | Authentifizierung und Rollen | ✅ | Registrierung, E-Mail-Verifizierung, Login, Passwort-Reset, TOTP-2FA, Einladungen, 7 Rollen, granulare Rechte. Passkeys offen |
| 4 | Mandantentrennung und Sicherheitsregeln | ✅ | RLS auf allen Tabellen und Storage-Objekten, 63 RLS-Tests |
| 5 | Corporate Design und Komponentenbibliothek | ✅ | Tokens, Dark/Light, Komponenten, zentrales Branding (Arbeitstitel). Feinschliff später |
| 6 | Coach-Dashboard | 🟡 | Kennzahlen Kunden/Aufgaben/Wiedervorlagen, Schnellaktionen, Einrichtungsfortschritt. Widgets (sortierbar), Umsatz, Check-ins, Nachrichten, Termine folgen mit den Modulen |
| 7 | Kundenverwaltung | 🟡 | Anlegen, Bearbeiten, Status, Suche/Filter/Sortierung/Pagination, Notizen intern/geteilt, Aufgaben, Einladung, CSV-Import mit Validierung, CSV-Export. Offen: Profilbild, Gruppen-UI, Sammelaktionen, benutzerdefinierte Felder-UI, Kundenübergabe-UI, Vertragsverlängerung |
| 8 | Übungsdatenbank | ✅ | 260 selbst verfasste Übungen (DE/EN, Muskelgruppen, Equipment, Ausführung, Fehler, Tags). Suche/Filter, Detailseite, ähnliche Übungen, eigene Übungen anlegen/bearbeiten/archivieren mit Video-Link. Offen: Datei-Upload (Bild/Video) mit dem Speicher-Modul; Bibliothek enthält keine Medien |
| 9 | Trainingsplan-Builder | ✅ | Programme, Vorlagen, individuelle Kundenkopien; Wochen (Phase, Deload), Tage, Übungen mit Sätzen/Wdh.-Bereich/Gewicht/Pause/Tempo/RPE/RIR/Zeit/Distanz/Satzart/Supersatz; Drag-and-drop + Tastatur, Tag kopieren, Woche duplizieren, Autosave, Versionierung mit Gültig-ab-Datum, Druck/PDF über Browser, Zuweisung mit Start/Ende/Wiederholung. Offen: Zirkel-Timer, Vorlagenmarktplatz |
| 10 | Workout-Tracker | ✅ | Heutiges Training aus Plan (Woche/Wochentag), Wochenübersicht, freies Training, Sätze erfassen, Vorwerte („Zuletzt“), Pausen-Timer mit Vibration, Satz hinzufügen/entfernen, Übung ersetzen/überspringen/hinzufügen, Pausieren, Abschluss mit Belastungsempfinden und Notizen, Zusammenfassung, Historie, persönliche Rekorde (e1RM nach Epley). Offline: Erfassung in IndexedDB, automatische Synchronisierung (idempotent). Offen: Video-Upload, Statistik-Diagramme, Service Worker (Seite muss einmal online geladen sein) |
| 11 | Ernährungsplanung | ✅ | Pläne/Vorlagen/Kundenkopien, Tagestypen (Training/Ruhe/individuell) mit Wochentagen und Zielwerten (kcal, Makros, Ballaststoffe, Wasser), Mahlzeiten (Frühstück … Pre/Post-Workout) mit Uhrzeit, Lebensmittel und Rezepte mit Mengen, Alternativen, Live-Summen, Autosave, Versionierung mit Gültig-ab, Duplizieren/Vorlage, Druck/PDF über Browser, Einkaufsliste (Woche), Zuweisung, Coach-Feedback. Lebensmittel: eigene + Open Food Facts (Suche/Barcode, Quellenangabe). Rezepte mit automatischer Nährwertberechnung pro Portion. Offen: Meal-Prep-Planer, Portionsumrechnung in Haushaltsmaße. ⚖️ ODbL prüfen; 🔑 Open Food Facts in dieser Entwicklungsumgebung gesperrt → **nicht live getestet**, nur Mapping mit Testdaten |
| 12 | Ernährungstracker | ✅ | Tagesprotokoll je Mahlzeit, Plan-Vergleich mit Zielwerten, „Aus Plan übernehmen“, Suche (eigene/Org-Lebensmittel, Rezepte), Favoriten, zuletzt verwendet, Barcode-Scanner (Kamera über BarcodeDetector, sonst manuelle Eingabe), eigene Lebensmittel, Wasser, gespeicherte Mahlzeiten, Wochenübersicht, Coach-Feedback, Einkaufsliste, Kalorien/Gewicht ausblendbar, Präferenzen, Allergien nur mit Einwilligung. Offen: Mahlzeitenfotos (Datei-Modul), Offline-Erfassung für Ernährung |
| 13 | Check-ins | ✅ | Vorlagen-Editor (Zahl, Skala, Kurz-/Freitext, Ja/Nein, Einfach-/Mehrfachauswahl, Fotos, Dateien; Pflichtfragen; 25 vordefinierte Fragen u. a. Gewicht, Umfänge, Schlaf, Energie, Stress, Hunger, Verdauung, Schritte, Fortschrittsbilder; Standardvorlage), Zeitpläne je Kunde (wöchentlich/14/28 Tage/individuell, fester Wochentag über Starttermin, pausierbar), Einzelanforderung, Fragen-Snapshot je Check-in, Kunde füllt mobil aus (Entwurf speichern, Einreichen, Bearbeiten bis zur Prüfung, Gesprächswunsch), Status offen/eingereicht/bearbeitet/abgeschlossen + überfällig, Rücksprache-Markierung, Eingang mit Filtern, Vergleich mit vorherigem Check-in (Werte, Differenz, Fotos nebeneinander), Feedback schriftlich, per Sprachaufnahme und Video-Upload, Aufgaben aus Check-ins, Historie. Dateien privat (Supabase Storage), Typprüfung per Magic Bytes, Bilder neu kodiert ohne EXIF, Abruf nur über 120-s-Signed-URLs. Offen: automatische Erinnerungen (mit Automatisierungen/Benachrichtigungen, Phase 22), Virenscan (Anbieter offen), Dashboard-Kennzahlen, Video-Upload durch Kunden |
| 14 | Fortschrittstracking | ✅ | Messwerte Gewicht, Körperfett (nur mit Angabe der Messmethode, keine Berechnung), Größe, Umfänge, Schlaf, Schritte, eigene Messwerte je Organisation; Wasser und Trainingseinheiten aus den Protokollen; Körpermaße aus eingereichten Check-ins werden automatisch mit Quelle „Check-in“ übernommen. Diagramm mit Tag/Woche/Monat/Jahr, Zeiträumen, gleitendem 7-Tage-Durchschnitt, Zielverlauf, Tooltip; Ziele mit Fortschritt; kg/lb und cm/in nach Profileinstellung; CSV-Export; Druckbericht (PDF über Browser) inkl. Rekorden. Fortschrittsbilder (vorne/seitlich/hinten/eigene) privat mit EXIF-Entfernung, Check-in-Bilder einbezogen, Vergleich nebeneinander mit synchronem Zoom/Verschieben und Vorher-Nachher-Slider, separate widerrufbare Veröffentlichungs-Einwilligung nur durch den Kunden. Offen: Trainingsvolumen/Kraftverlauf als Diagramm (Rekorde sind vorhanden), Messintervall-Erinnerungen (über Check-in-Zeitpläne abbildbar), Import aus Wearables 🔑 |
| 15 | Habit- und Aktivitätstracking | ✅ | Gewohnheiten (Abhaken oder Zielwert mit Einheit, täglich an gewählten Wochentagen oder x-mal pro Woche, Start/Ende, Pausieren, Archivieren), Wochenansicht, 30-Tage-Quote, optionale Serien (standardmäßig aus), Coach-Kommentare, ermutigende statt wertende Texte. Cardio/Aktivitäten (Laufen, Rad, Crosstrainer, Laufband, Stairmaster, Gehen, Rudern, Schwimmen, eigene) mit Dauer, Distanz, Geschwindigkeit (nur aus erfassten Werten), manueller Herzfrequenz, Belastungsempfinden, Schritten, Notizen; Coach plant mit Zielwerten und Hinweis, Kunde trägt erledigt ein oder lässt aus; Rollen dürfen fremde Felder nicht ändern (DB-Trigger). Keine Kalorienverbrauchsschätzung. Offen: Erinnerungen (Phase 22) |
| 16 | Kommunikation | ⏳ | |
| 17 | Kalender | ⏳ | Google/Microsoft/Zoom 🔑 |
| 18 | Lead-Management | ⏳ | |
| 19 | Vertragsverwaltung | ⏳ | ⚖️ Vorlagen |
| 20 | Stripe Billing | ⏳ | 🔑 Stripe-Testschlüssel |
| 21 | Stripe Connect | ⏳ | 🔑 ⚖️ |
| 22 | Automatisierungen | ⏳ | |
| 23 | Dokumentenbibliothek | ⏳ | |
| 24 | Reporting | ⏳ | |
| 25 | Kunden-App | 🟡 | Startseite mit Aufgaben (abhakbar) und Coach-Hinweisen, Training (Tracker, Historie, Rekorde), Ernährung (Protokoll, Wasser, Einkaufsliste, Einstellungen), Check-ins (offene auf der Startseite, Ausfüllen mit Fotos, Historie, Feedback), Fortschritt (Messwerte, Ziele, Bilder, Vergleich, Bericht), Gewohnheiten, Cardio, Einstellungen, 2FA, Datenexport |
| 26 | Super-Admin-Bereich | ⏳ | Tabellen (Admins, Feature Flags, Ausnahmezugriffe) vorhanden, keine UI |
| 27 | PWA | 🟡 | Manifest + Icons; Service Worker/Offline folgen |
| 28 | KI-Funktionen | ⏳ | bleibt deaktiviert bis datenschutzkonforme Integration freigegeben |
| 29 | Öffentliche Website | 🟡 | Startseite, Impressum/Datenschutz/AGB als **Entwürfe** ⚖️, robots, sitemap, JSON-LD. Weitere Seiten, Preise (ohne Freigabe keine Preise) offen |
| 30 | Datenschutzfunktionen | 🟡 | Export, Löschantrag, Einwilligungstabellen. Löschfristen-Job, Bearbeitungs-UI offen |
| 31–36 | Sicherheitsprüfung, Tests, Deployment, Doku, Abnahme | 🟡 | laufend |

## Getestet

- `pnpm test:rls` – 63 Tests (u. a. Gewohnheiten/Aktivitäten: nur zugeordnete Coaches legen an, nur der Kunde protokolliert, pausierte Gewohnheiten nehmen keine Einträge an, Coach plant/Kunde erledigt mit gegenseitig geschützten Feldern, Fremde sehen nichts. Fortschritt: Körperfett nur mit Methode; Check-in-Quelle nicht fälschbar und nachträglich unveränderlich; nur Kunde und zugeordneter Coach sehen Werte, Ziele und Bilder; nur eigene Fotodateien verwendbar; Veröffentlichungs-Einwilligung kann nur der Kunde setzen. Check-ins/Dateien: Zeitplan erzeugt Check-ins idempotent, nur zugeordnete Coaches mit Recht; Systemjob nur mit Service-Role; Pflichtfelder/Wertebereiche/Auswahl werden in der DB geprüft; nur eigene Dateien anhängbar; Signed URLs nur für Kunde und zugeordnete Coaches, nicht für fremde Org, andere Kunden oder Mitarbeitende ohne Zuordnung; kein Upload in fremde Pfade; Kundeninhalte für das Team schreibgeschützt; Feedback nur durch berechtigtes Team; gesperrt nach Bearbeitung. Ernährung: fremde Org/Kunden sehen keine Lebensmittel, Pläne, Protokolle; Kunde schreibt nur eigene Einträge, Team kann sie nicht verfälschen; Allergien nur mit Einwilligung; Feedback nur durch berechtigtes Team; fremde Lebensmittel nicht in Plänen. Training: Kunde sieht nur veröffentlichte, zugewiesene Pläne; keine fremden Sessions; Übungen nur aus eigener Org im Plan; Versionen nach Veröffentlichung unveränderlich; Rekord-Trigger): Organisationsisolierung, IDOR, Rollen (Coach sieht nur Zugewiesene), Owner-Rolle nicht vergebbar, Mass Assignment, Kundennummern, Kundensicht (keine internen Notizen), Einladungen (E-Mail-Bindung, Ablauf, Volljährigkeit), Super-Admin ohne Datenzugriff, Audit-Log, Aufgaben-Rechte des Kunden
- `pnpm test` – 40 Unit-Tests: Gewohnheiten (Fälligkeit, Wochenziel, Serien, Quote, Geschwindigkeit), Fortschritts-Zeitreihen (Wochen/Monate, gleitender Durchschnitt, Zielverlauf, Einheiten), Dateityperkennung (Magic Bytes, getarnte Dateien), Check-in-Fragen/Fälligkeiten/Differenzen, Nährwertberechnung (Unbekanntes bleibt unbekannt), Rezepte pro Portion, Einkaufsliste, Open-Food-Facts-Mapping, CSV-Parser/Export (Formel-Injection), e1RM/Rekorderkennung, Session-Statistik, Sync-Payload, Plan-Kalender (Woche/Wochentag)
- `pnpm test:e2e` (Chrome, Desktop + Mobile) – Coach-Registrierung inkl. E-Mail-Verifizierung über Mailpit, Login-Sperre vor Bestätigung, Onboarding, Kunde anlegen, Notizen, Aufgabe, Einladungslink, Kunden-Registrierung + Annahme, Kunde sieht nur Freigegebenes, kein Zugriff auf Coach-Bereich, Schutz geschützter Bereiche, mobile Startseite ohne horizontales Scrollen, Trainingsplan bauen (Übungs-Picker, Autosave, Veröffentlichen), Zuweisung an Kunden, Training im Smartphone-Format inkl. Rekord, Pausen-Timer und **offline erfasstem Satz mit anschließender Synchronisierung**, Lebensmittel anlegen, Ernährungsplan bauen/veröffentlichen/zuweisen (inkl. Einkaufsliste), Kunde übernimmt Mahlzeit aus dem Plan, Wasser, Eintrag über Suche, Allergie-Einwilligungspflicht, Check-in-Vorlage und Zeitplan anlegen, Kunde reicht mobil mit Foto ein (getarnte Datei wird abgelehnt), Coach sieht Antworten und privates Bild, Feedback, Aufgabe, Abschluss, Kunde sieht Feedback und gesperrten Check-in, Fortschritt: Check-in-Gewicht übernommen, Messwert und Ziel erfassen, zwei Fortschrittsbilder hochladen, Slider-Vergleich, Veröffentlichungs-Einwilligung, Coach sieht Verlauf/Einwilligung, CSV und Bericht, Gewohnheiten (Abhaken + Zielwert) und geplante Cardio-Einheit vom Kunden erledigt
- `pnpm typecheck`, `pnpm lint`, `pnpm build` erfolgreich

## Nicht automatisiert getestet

- 2FA-Einrichtung und -Abfrage im Browser (manuell zu prüfen; Logik von Supabase Auth)
- Passwort-Reset-Ablauf im Browser
- Team-Einladung und Rechte-Overrides über die UI (DB-Regeln sind getestet)
- Drag-and-drop im Plan-Builder (Pfeil-Buttons und Tastatursteuerung als Alternative vorhanden)
- Druckansichten (Training/Ernährung)
- Barcode-Scanner mit Kamera (benötigt Gerät mit Kamera; Fallback manuelle Eingabe ist getestet über Suche)
- Open-Food-Facts-Abruf (Netzwerk in der Entwicklungsumgebung gesperrt)
- Sprachaufnahme und Video-Feedback im Browser (benötigen Mikrofon bzw. Videodatei; Upload-Prüfung ist per Unit-/RLS-Test abgedeckt)

## Externe Voraussetzungen

| Was | Wofür | Status |
|---|---|---|
| Supabase-Projekt (EU-Region), eigene Schlüssel | Produktion/Staging | 🔑 offen |
| SMTP-Anbieter (EU) | E-Mails in Produktion (lokal: Mailpit) | 🔑 offen; Einladungslinks werden derzeit angezeigt statt versendet |
| Hosting (z. B. Vercel EU oder eigener Server) | Deployment | offen |
| Stripe-Konto (Testmodus) | Phase 20/21 | 🔑 offen |
| Ausgehender Zugriff auf world.openfoodfacts.org | Lebensmittelsuche/Barcode | in Produktion erforderlich; abschaltbar über `OPEN_FOOD_FACTS_ENABLED=false` |
| Virenscanner (z. B. ClamAV als eigener Dienst) | Prüfung hochgeladener Dateien | offen; bis dahin Typprüfung + Neukodierung von Bildern |
| Zeitgesteuerter Job (Cron) | `generate_due_checkins()` täglich, Erinnerungen | mit Phase 22; bis dahin werden fällige Check-ins beim Öffnen erzeugt |
| Finales Logo/Name | Branding | wird nachgereicht |
| Juristische Prüfung | Impressum, Datenschutz, AGB, AVV, Vertragsvorlagen | ⚖️ offen |
