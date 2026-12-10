# Funktionsmatrix – Erweiterungsauftrag nach Wettbewerbsanalyse (VYRON A-I-1)

Stand: wird mit jedem Modul aktualisiert. Quelle für den Ist-Stand vor der Erweiterung: `IMPLEMENTATION_STATUS.md`
(36 Phasen des Master-Prompts, 47 Anforderungsbereiche).

## Legende

| Kürzel | Bedeutung |
|---|---|
| **V** | Bereits vorhanden (vor der Erweiterung umgesetzt und getestet) |
| **I** | Vollständig implementiert (in dieser Erweiterung) |
| **T** | Erfolgreich getestet (automatisierte Tests: Unit, RLS und/oder E2E) |
| **TI** | Teilweise implementiert |
| **EXT** | Externe Voraussetzungen fehlen (Zugangsdaten, Entwicklerkonten, kostenpflichtige Dienste) |
| **RECHT** | Rechtliche Prüfung erforderlich vor Aktivierung |
| **OFFEN** | Noch nicht implementiert |

Mehrere Kürzel sind kombinierbar (z. B. `I/T`, `I/T/RECHT`).

## Teil A – Master-Prompt (47 Bereiche)

Alle 47 Bereiche des ursprünglichen Master-Prompts sind laut `IMPLEMENTATION_STATUS.md` und `ABSCHLUSSBERICHT.md`
umgesetzt (**V**), mit den dort dokumentierten Ausnahmen:

| Bereich | Offener Punkt aus dem Master-Prompt | Status |
|---|---|---|
| 6 Registrierung | Passkeys | OFFEN |
| 7 Dashboard | Globale Suche über alle Module | OFFEN (Kundensuche V) |
| 8 CRM | Profilbild-Upload für Kunden | OFFEN |
| 10 Übungsdatenbank | Datei-Upload Bild/Video für eigene Übungen | OFFEN (Video-Link V) |
| 12 Ernährung | Meal-Prep-Planer, Portionsumrechnung in Haushaltsmaße | wird mit Erweiterung §17 bearbeitet |
| 14 Ernährungstracker | Mahlzeitenfotos | OFFEN |
| 19 Kommunikation | Malware-Scan von Anhängen | EXT (Scanner-Dienst) |
| 20 Kalender | Google/Outlook/Zoom/Meet | EXT (OAuth-Apps) |
| 23 Zahlungen | Stripe Connect live | EXT/RECHT |
| 28 KI-Assistent | Anbieter + AVV | EXT/RECHT (deaktiviert) |
| 29 Reporting | Wochenberichte automatisch | wird mit Erweiterung §18 bearbeitet |
| 33 Benachrichtigungen | Produktiver SMTP, VAPID | EXT |
| 35 Support | Dateianhänge an Tickets, Produkttouren | OFFEN |
| 39 Integrationen | Apple Health, Health Connect, Garmin, Fitbit, Strava, Shopify, Vialwerk | EXT (siehe Erweiterung §24) |

## Teil B – Erweiterungsauftrag (Abschnitte 2–34)

Die Statusspalte zeigt den aktuellen Stand. „Ist vorher" beschreibt, was vor dieser Erweiterung schon existierte.

### 2 Corporate Design
| Punkt | Ist vorher | Status |
|---|---|---|
| Schwarz-Gold-Design, #CFAE5A, #080808, Silber/Weiß/Anthrazit | Design-Tokens zentral | V |
| Produktname VYRON A-I-1 | PR 3 (zentral in `src/config/brand.ts`) | V |
| Original-Logos unverändert | Originale in `public/brand`, nur skaliert | V |
| Neue Module im selben Design | – | laufend |

### 3 Intelligentes Check-in-Cockpit
| Punkt | Ist vorher | Status |
|---|---|---|
| Sämtliche Kundendaten auf einer Seite | Check-in-Prüfseite nur mit Antworten | I/T (Cockpit unter jedem Check-in) |
| Aktueller und vorheriger Check-in im Vergleich | vorhanden | V |
| Gewichtsverlauf | in Fortschritt | I/T |
| Körpermaße | in Fortschritt | I/T (letzte Werte im Cockpit) |
| Fortschrittsbilder / Vorher-Nachher | Fotos nebeneinander; Slider in Fortschritt | V (Link aus dem Cockpit) |
| Trainingsleistung | – | I/T |
| Ernährungsumsetzung | – | I/T |
| Schlaf, Aktivitäten, Gewohnheiten | einzelne Module | I/T |
| Offene Aufgaben | nur aus diesem Check-in | I/T |
| Nachrichtenverlauf | separates Modul | I/T (letzte Nachrichten + Link) |
| Coach-Notizen | in der Kundenakte | I/T |
| Schriftliches / Audio- / Video-Feedback | vorhanden | V |
| Trainings-/Ernährungsplan direkt bearbeiten | Builder separat | I/T (Direktlinks in den Plan-Builder) |
| Aufgaben aus dem Check-in | vorhanden | V |
| Zum nächsten offenen Check-in | – | I/T |
| Sortierung nach Dringlichkeit und Fälligkeit | Filter vorhanden | I/T (Dringlichkeit mit sichtbaren Gründen) |
| Manuelle Freigabe aller Anpassungen | Coach-Aktionen sind manuell | V |

### 4 Videoanalyse
**I/T** – Upload durch Coach oder Kunde (Kunde reicht Video zur Technikanalyse ein, Coach wird benachrichtigt),
Direkt-Upload mit Fortschritt und serverseitiger Typ-/Größenprüfung, Zeitlupe (0,1×–2×), Einzelbild vor/zurück,
Zoom bis 4× mit Verschieben, Linien, Pfeile, Winkel (Gradanzeige), Kreise, Freihand, Textmarkierungen, Farben,
Kommentare mit Zeitstempel, Sprachkommentare, Vergleich zweier Videos nebeneinander (synchron oder getrennt),
Zusammenfassung, Freigabe an Kunden (Benachrichtigung, Gesehen-Status), Löschen. Original bleibt unverändert,
Markierungen getrennt gespeichert. Keine automatische Bewegungs- oder medizinische Auswertung.
Kunden sehen Videos/Markierungen erst nach Freigabe (auch auf Datei-/Storage-Ebene per RLS).
Speicher: zählt in das Tariflimit; Videohosting-Kosten siehe Kostendokument.

### 5 Bildschirmrekorder
**I/T** – Bildschirm/Fenster/Tab, Mikrofon, Webcam-Einblendung (Canvas-Komposition), Pause/Fortsetzen,
eigener Erklärschritt vor den Browser-Freigaben, Vorschau und Prüfung vor dem Upload, privater Upload mit
Fortschrittsanzeige, Versand als eigener Schritt, Zuordnung zu Check-in/Trainingsplan/Ernährungsplan, Limits
(7 Minuten bzw. 48 MB, automatisches Stoppen), Speicherübersicht, Löschen. Kunde sieht Aufnahmen erst nach Versand.
E2E mit simulierter Bildschirmfreigabe (Testbrowser hat keinen echten Bildschirm); echte Freigabedialoge
manuell in Chrome zu prüfen.

### 6 Coaching-Roadmap
**I/T** – Zeitachse je Kunde mit Spuren (Phasen/Trainingsblöcke/Ernährungsphasen, Meilensteine/Ziele, Termine/Check-ins,
Aufgaben/Inhalte), Start/Ende, Status (geplant/erledigt/übersprungen), Fortschritt (Zeit, Meilensteine), automatisch
übernommene Check-ins, Termine, Aufgaben, Plan-Zuweisungen und Fortschrittsziele, Vorlagen (relativ zum Startdatum),
Anpassung je Kunde, ICS-Export, zeitgesteuerte Freischaltung von Bibliotheksinhalten (`available_from`), Kundenansicht
nur mit freigegebenen Einträgen. Getestet: Unit, RLS, E2E.

### 7 Wechselassistent / Datenmigration
| Punkt | Ist vorher | Status |
|---|---|---|
| CSV-Import Kunden mit Validierung | vorhanden | V |
| CSV, Excel (.xlsx, eigener Leser ohne Fremdbibliothek außer fflate), JSON | – | I/T |
| Spaltenzuordnung mit automatischem Vorschlag (de/en), Vorschau, Validierung je Zeile | – | I/T |
| Dublettenprüfung (Datei + Bestand), Fehlerbericht als CSV, Rückgängig 7 Tage | – | I/T |
| Kundenprofile, Übungsdatenbank, Körpermaße/Fortschrittsdaten | – | I/T |
| Trainingspläne, Check-in-Verläufe, Ernährungspläne | – | OFFEN (Strukturen je Anbieter unterschiedlich, kein dokumentiertes Austauschformat) |
| Importprofile Trainerize/Everfit/TrueCoach/Kahunas | – | EXT (nur mit dokumentiertem Exportformat; generische Zuordnung deckt deren CSV-Exporte ab) |

Rohdaten der Importdatei werden nach 30 Tagen automatisch gelöscht (Systemjob). Keine Abfrage fremder Konten.

### 8 Personal-Training-Live-Modus
Workout-Tracker für Kunden mit Offline-Sync vorhanden (V). Neu **I/T**: Live-Modus unter `/app/live` – Trainer startet
eine Einheit für 1–10 Athleten (Einzel-, Partner-, Kleingruppentraining; Vorauswahl aus Kundengruppe), lädt je Athlet einen
Tag aus dessen aktuellem Plan oder fügt spontan Übungen hinzu, erfasst Gewicht/Wiederholungen/RPE je Satz, Satzpausen-Timer
(±15 s), Übungswechsel per Athleten-Reiter, Notizen je Athlet und Einheit, Tablet-optimierte Bedienung (große
Eingabefelder), Offline-Erfassung mit lokalem Speicher und automatischer Synchronisierung. Jede Teilnahme ist eine
normale Trainingseinheit des Kunden (individuelle Historie, Rekorde, Statistiken); vom Trainer erfasste Einheiten sind für
Kunden schreibgeschützt (RLS).

### 9 Gruppencoaching
Kundengruppen und Gruppenchats waren vorhanden (V). Neu **I/T**: Gruppenseite mit Kennzahlen (aktive Mitglieder,
Aktivität 7 Tage, Trainingseinheiten 30 Tage) und Mitglieder-Übersicht nur für das Team, Mitgliederverwaltung,
Beschreibung, Sichtbarkeit für Mitglieder (Opt-in je Gruppe), Gruppenprogramm (gemeinsames Programm an alle aktiven
Mitglieder, ohne Doppelzuweisung), Aufgabe an alle, Check-in-Rhythmus für alle, Gruppentermine mit Ort/Online-Link,
Absage und Benachrichtigung, Gruppenchat aus der Gruppe, eigener Community-Bereich je Gruppe. Kundenansicht „Meine
Gruppen“: Name, Beschreibung, Anzahl Teilnehmender, Termine – nie Namen oder Daten anderer Mitglieder (RLS-getestet).

### 10 Community
**I/T** – Bereiche (alle Kunden oder je Gruppe; „alle posten“ oder „nur Team postet“), Community-Regeln (Pflicht vor
Öffnung, Kunden akzeptieren vor Beitritt), freiwilliger Beitritt mit frei gewähltem Anzeigenamen, Beiträge,
Kommentare, Reaktionen, Anheften, Melden (Gründe inkl. gefährliche Gesundheitsinhalte/Privatsphäre), Moderations-
warteschlange (ausblenden, verwerfen), Löschen eigener Inhalte, Austritt mit optionaler Löschung aller eigenen Inhalte,
Benachrichtigung bei Kommentaren. Autorname wird serverseitig gesetzt (kein Klarname von Kunden).
Ankündigungen = Bereich „nur Team postet“ + Anheften. Umfragen (Einfach-/Mehrfachauswahl, Laufzeit, Beenden; Stimmen
privat, Ergebnis nur aggregiert), Sperrfunktion (nur Kunden, gesperrte lesen/schreiben nichts, Entsperren).
Benachrichtigungen über die bestehenden Einstellungen (Kategorie Nachrichten). **T (teilweise)**: Bilder/Videos in
Beiträgen noch OFFEN (benötigt eigenen Speicherbereich mit Lesefreigabe je Community-Bereich).

### 11 Challenges
**I/T** – Nur Aktivitätskennzahlen (abgeschlossene Trainings, Aktivitätsminuten, Schritte, erledigte Gewohnheiten,
Check-ins, eigene Kennzahl mit manuellen Einträgen); feste Kennzahlliste in der Datenbank plus Wortprüfung gegen
Wettbewerbe um Gewicht, Kalorien, Fasten, Medikamente u. Ä. Zeitraum, Ziel, Zielgruppe (alle/Gruppe), Entwurf → Läuft →
Beendet. Freiwillige Teilnahme mit Alias; Rangliste aus/anonym/mit Namen (Namen nur mit Zustimmung der Teilnehmenden);
Werte werden serverseitig berechnet, andere Teilnehmende sehen keine Kunden-IDs oder Gesundheitsdaten.
Hinweis an berechtigte Kunden beim Start, Erinnerung 2 Tage vor Ende, automatisches Beenden (Systemjob
`/api/jobs/run`; in der Vorschau erst aktiv, sobald der Cron eingerichtet ist), Abzeichen „Ziel erreicht“/„Teilgenommen“.

### 12 On-Demand-Programme · 13 Kurse
Kurse und On-Demand-Programme (`/app/kurse`, `/kunde/kurse`): Kapitel, Lektionen (Text, Video/PDF/Link aus der Bibliothek),
Quiz mit serverseitiger Auswertung (Lösungen nie beim Kunden), Bestehensgrenze, Voraussetzungen, zeitgesteuerte Freischaltung
je Kapitel (auch für die verknüpften Medien), Lernfortschritt, Abschluss mit druckbarer Teilnahmebestätigung, Kursbibliothek mit
Suche, Vorschau (Gliederung), Laufzeit, automatische Trainingsplan-Zuweisung, Zugangsverwaltung (manuell gewähren/beenden,
Ablauf per Job) (TI). Kostenlos: Selbsteinschreibung (TI). Kostenpflichtig: Kaufanfrage erzeugt offene Forderung in der
bestehenden Zahlungsverwaltung; Freischaltung automatisch bei Zahlungseingang (manuell verbucht: TI; Stripe-Checkout als
Direct Charge über Connect: I, aktiv erst mit STRIPE_CONNECT_ENABLED = EXT). Monatsabo: Zugang verlängert sich je bezahlter
Monatszahlung (TI); automatische wiederkehrende Abbuchung über Connect-Subscriptions: EXT. Ernährungsprogramme als
Lektionsinhalte (TI); Verkauf an Nicht-Kunden über einen Marktplatz: siehe §28 (RECHT).

### 14 Autoregulation · 15 Trainingsstatistiken
**I/T** – Progressionsregeln (doppelte Progression, Wdh., Gewicht, RIR, RPE) je Organisation oder Kunde,
Vorschläge mit Begründung, Plateau-Erkennung, Deload-Vorschlag, Erhöhung max. 10 % (auch in der DB), jede Änderung nur
nach Freigabe durch den Coach in den Entwurf des Kundenplans, Protokoll. Statistiken: Volumen, Sätze, Wiederholungen,
Intensität, e1RM (Epley, 1–12 Wdh.), Rekorde, Muskelgruppen, Trainingshäufigkeit/-dauer, Plan vs. Ist,
Blockvergleich, Übungshistorie, CSV-Export, Druck/PDF über Browser.

### 16 Assessment-Builder · 17 Ernährung erweitert · 18 Wochenberichte · 19 Kundenbindung
16: **I/T** – Testvorlagen (13 vorbereitete Tests in Kraft, Ausdauer, Beweglichkeit, Mobilität, Koordination + eigene
Tests mit Einheit und Zielrichtung), Durchführung je Kunde, Ergebnisse mit Notizen, Vergleich über Termine (Veränderung
nur als Richtung zur Zielvorgabe, keine Bewertung), Coach-Kommentar, Freigabe an Kunden, Druckansicht. Hinweis „keine
Diagnose“ auf allen Seiten.
17: Ballaststoffe, Trainings-/Ruhetage, Einkaufsliste, Präferenzen, Allergien vorhanden (V). Neu **I/T**: 20
Mikronährstoffe je Lebensmittel (optional, nur manuell gepflegte Werte, fehlende Werte werden als „fehlt bei x von y“
ausgewiesen statt geschätzt) mit Tagessumme im Plan, im Kundentagebuch und pro Rezeptportion; Zielbereiche (± % für
Kalorien und Makros je Tag, Anzeige „im Zielbereich“); Rezeptimport aus schema.org/Recipe-JSON-LD, das der Coach selbst
einfügt (keine fremde Seite wird ausgelesen, Rechte-Bestätigung Pflicht, Nährwerte der Quelle werden verworfen, Zutaten
werden als „offen“ geführt, bis sie eigenen Lebensmitteln zugeordnet sind, Quellenangabe); Rezeptskalierung auf beliebige
Portionen mit Umrechnung in Portionsgrößen. Keine automatisierten Ernährungsempfehlungen. OFFEN: Import aus Open Food
Facts liefert Mikros nicht automatisch (Domain im Sandbox gesperrt, ODbL-Prüfung offen).
18: **I/T** – Berichtsvorlagen (Inhalte, Zeitraum, Wochentag), automatische Entwürfe (nur Entwurf + Hinweis an Coach),
Datenstand-Snapshot, Coach-Kommentar, Freigabe → Versand (Kunde wird benachrichtigt), Sperre nach Freigabe,
Lesestatus, Druck/PDF über Browser, Kundenansicht.
19: **I/T** – Hinweise mit sichtbarem Grund (Inaktivität 7/14/30 Tage, überfällige Check-ins, Vertrags-/Coachingende,
niedrige eigene Bewertung, fällige Wiedervorlage), bewusst ohne Punktzahl; Nachfassen als Aufgabe + Wiedervorlage;
freiwillige Befragungen (Zufriedenheit, Feedback, Abschluss/Kündigungsgrund) mit Ablehnen-Option, keine Doppelanfragen,
Auswertung (Antwortquote, Ø Bewertung, NPS). Fix: `last_activity_at` wird jetzt automatisch gepflegt.

### 20 Automatisierungen · 21 API
20: Regeln mit Auslösern, Aktionen, Queue, Duplikatschutz, Protokoll vorhanden (V). Neu **I/T**: visueller
Ablauf-Editor (Auslöser → Bedingungen → bis zu 12 Schritte, Reihenfolge per Pfeiltasten), Bedingungen (App-Zugang,
Kundenstatus, Schlagwort, Gruppe, aktiver Vertrag; jeweils auch verneint), Wartezeiten (1 Stunde bis 60 Tage; Ablauf
pausiert in der Queue und wird danach fortgesetzt, Bedingungen und Gegenstand werden dabei erneut geprüft), bedingte
Schritte als Verzweigung („nur ausführen, wenn …“), Testmodus als Probelauf für einen Kunden (zeigt, welche Schritte
laufen würden, sendet und speichert nichts). Hinweis: Wird ein Ablauf während einer Wartezeit umgebaut, setzt die
laufende Ausführung beim nächsten Schritt nach Position fort. Zeitgesteuerte Ausführung braucht den Cron-Job (siehe §34/OFFEN).
21: **I/T** – REST-API v1 (`/api/v1`: me, clients GET/POST/GET id/PATCH, appointments, tasks GET/POST/PATCH, leads, groups),
API-Schlüssel je Organisation (nur SHA-256-Hash gespeichert, einmalige Anzeige, Scopes, Ablauf, Widerruf), Rate-Limit je
Schlüssel/Minute in der Datenbank (Header X-RateLimit-*, 429), Anfrageprotokoll ohne Parameter/Inhalte (30 Tage),
Versionierung über den Pfad, OpenAPI 3.1 unter `/api/v1/openapi.json`, signierte Webhooks (HMAC-SHA256 mit Zeitstempel,
7 Ereignisse, Wiederholungen mit Backoff, automatische Pause nach 25 Fehlern, SSRF-Schutz inkl. DNS-Prüfung, keine
Weiterleitungen), Testumgebung (Test-Schlüssel/-Webhooks nur mit Demo-Kunden). Gesundheitsdaten sind vollständig
ausgeschlossen (keine Endpunkte/Ereignisse für Check-ins, Messwerte, Ernährung, Training, Fotos, Anamnese; Kunden ohne
Ziele/Freifelder; Interessenten ohne Formularantworten). Freigabe über Tarif-Funktion „integrations“ (derzeit nur im
Enterprise-Tarif; Zuordnung im Super-Admin änderbar). **EXT**: Zapier/Make/n8n – keine offizielle App, Nutzung über
HTTP-Module und Webhook-Empfänger (dokumentiert); eine gelistete Zapier-App erfordert ein Zapier-Entwicklerkonto.
Zustellung der Webhooks braucht den Cron-Job.

### 22–28 Coach-Websites, native Apps, Wearables, White-Label, Videotelefonie, Marktplätze
22: Bewerbungsformulare öffentlich (V). Coach-Website `/coach/<slug>` mit Profilfoto, Logo, Über mich, Schwerpunkten,
Qualifikationen (nur mit Bestätigung), Sprachen, Angebotsformen, Paketen mit optionalen Preisen, Bewerbungslinks,
Kontaktformular → Interessent im CRM (Einwilligung, Honeypot, Ratenbegrenzung), SEO-Titel/-Beschreibung, noindex,
eigenem Impressum/Datenschutz (Pflicht-Impressum vor Veröffentlichung), Entwurfsvorschau nur fürs Team (TI). Eigene Domain je
Coach: EXT (DNS/Zertifikate, Vercel-Domains-API). Rechtstexte verantwortet der Coach: RECHT. 23/24: PWA vorhanden (V), native
Apps/Wearables EXT (Konzept mit Store-Zahlungsregeln und API-Zugängen in `KONZEPTE.md`). 25: Logo/Akzentfarbe je Organisation (V),
eigene Domains/Absender/Store-Apps EXT (Konzept). 26: externe Online-Links (V), integrierte Videotelefonie EXT (WebRTC-Optionen und
Kosten in `KONZEPTE.md`). 27/28: Konzept (`KONZEPTE.md`), Umsetzung erst nach rechtlicher/steuerlicher Prüfung: RECHT.
Kostenauswirkung aller Pakete: `KOSTEN.md`.

### 29–33 Standorte, QR-Check-in, Laborwerte, Zyklus, Tarife
29 (`/app/studio`): mehrere Standorte, Räume mit Kapazität, standortbezogene Mitarbeiter (Rechteeinschränkung per
`private.can_work_at`), Heimstandort je Kunde (DB), Gruppenstunden/Kurspläne mit wöchentlicher Serie, Trainerzuordnung mit
Konfliktprüfung (Trainer/Raum), Teilnehmerlimit, Warteliste mit automatischem Nachrücken und Benachrichtigung, Buchung/Storno
mit Frist, Anwesenheit/Nicht erschienen, Standort- und Gesamtstatistik, neue Rechte `studio.manage`/`studio.checkin` (TI).
Trainerverfügbarkeiten: bestehende Verfügbarkeitsregeln des Kalenders (V); standortbezogene Angebote/Preise: OFFEN.
30 (`/kunde/studio`, `/app/studio/scanner`): persönlicher QR-Code als zufälliges Einmal-Token (120 s, nur Hash in der DB,
keine personenbezogenen Daten), Scanner per Kamera (BarcodeDetector, nach ausdrücklicher Freigabe) oder Handscanner,
Kurs-, Termin- und freier Check-in, Standortzuordnung, Besuchshistorie, Berechtigungsprüfung (Buchung, aktiver Kunde,
Standortrecht), Missbrauchsschutz (Einmalnutzung, Ablauf, Ratenbegrenzung) (TI). Kamera-Scan in Safari/Firefox ohne
BarcodeDetector: Fallback Handscanner (I).
31 (`/kunde/laborwerte`): manuelle Erfassung (Messwert, Wert/Text, Einheit, Datum, Referenzbereich, Labor/Quelle, Notizen),
Befund-Upload (privat, eigener Dateizweck `lab_report`, auch für das Team nur mit Freigabe), Verlauf je Messwert, neutraler
Hinweis relativ zum selbst eingetragenen Referenzbereich, CSV-Export, individuelle Lesefreigaben je Coach (TI). Keine
Auswertung/Diagnose/Empfehlung. **Standardmäßig AUS**: globaler Schalter `module.lab_values` (Super-Admin) + Funktion
`lab_values` je Organisation. Aktivierung erst nach Datenschutz- und MDR-Zweckbestimmungsprüfung (RECHT).
32 (`/kunde/zyklus`): freiwillige Aktivierung mit Einwilligung, Tageseinträge (Blutung, Symptome, Wohlbefinden, Notizen),
Monatskalender, Historie, Freigaben nur durch die Kundin, vollständige Löschung inkl. Freigaben (TI). Keine
Verhütungsberatung/Diagnose/Therapie. **Standardmäßig AUS** (`module.cycle_tracking` + Funktion `cycle_tracking`) (RECHT). 33: Tarife, Testphase, Monat/Jahr, Kunden-/Mitarbeiter-/Speicherlimits, Zusatzfunktionen je
Organisation, Rabattcodes-Schalter vorhanden (V). Neu (I/T): Videospeicherlimit (Videoanalyse/Bildschirmaufnahme, eigene
Fehlermeldung), API-Tageslimit je Organisation (HTTP 429 `daily_limit`), KI-Monatskontingent (`ai_consume_quota`, zählt ohne
Inhalte; greift erst mit freigegebenem KI-Anbieter – EXT/RECHT), Zusatzpakete (Limits + Funktionen, Menge, Laufzeit,
Zuweisung durch Super-Admin, Anzeige im Abo-Bereich), Preisvarianten: Einführungspreis (Zeitraum, nur Erstabschluss) und
Bestandskundenpreis (Zuweisung je Organisation), beide im Checkout und Webhook berücksichtigt, aktiv nur mit Betrag und
Stripe-Preis-ID, alle Änderungen im Audit-Log. Es wurden **keine Preise** angelegt (Freigabe ausstehend). Self-Service-Kauf von
Zusatzpaketen über Stripe: OFFEN bis zur Preisfreigabe.

### 34 Sicherheit
RLS, Rollen, private Dateien, Audit-Logs, Export, Löschung, Einwilligungen vorhanden (V); gilt für alle neuen Module.
