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
| Sämtliche Kundendaten auf einer Seite | Check-in-Prüfseite nur mit Antworten | OFFEN |
| Aktueller und vorheriger Check-in im Vergleich | vorhanden | V |
| Gewichtsverlauf | in Fortschritt, nicht im Check-in | OFFEN |
| Körpermaße | in Fortschritt | OFFEN |
| Fortschrittsbilder / Vorher-Nachher | Fotos im Check-in nebeneinander; Slider in Fortschritt | TI |
| Trainingsleistung | – | OFFEN |
| Ernährungsumsetzung | – | OFFEN |
| Schlaf, Aktivitäten, Gewohnheiten | einzelne Module | OFFEN |
| Offene Aufgaben | nur aus diesem Check-in | TI |
| Nachrichtenverlauf | separates Modul | OFFEN |
| Coach-Notizen | in der Kundenakte | OFFEN |
| Schriftliches / Audio- / Video-Feedback | vorhanden | V |
| Trainings-/Ernährungsplan direkt bearbeiten | Builder separat | OFFEN |
| Aufgaben aus dem Check-in | vorhanden | V |
| Zum nächsten offenen Check-in | – | OFFEN |
| Sortierung nach Dringlichkeit und Fälligkeit | Filter vorhanden | TI |
| Manuelle Freigabe aller Anpassungen | Coach-Aktionen sind manuell | V |

### 4 Videoanalyse
Video-Upload, Zeitlupe, Einzelbild, Geschwindigkeit, Zoom, Linien, Winkel, Pfeile, Markierungen, Zeitstempel-Kommentare,
Vergleich zweier Videos, Audio-/Textkommentare, Speichern, Versand an Kunden – vorher: nur Video-Feedback-Upload. **OFFEN**

### 5 Bildschirmrekorder
Bildschirm/Fenster, Mikrofon, Webcam-Einblendung, Pause/Fortsetzen, Vorschau, Prüfung vor Versand, private Speicherung,
Versand, Zuordnung Check-in/Plan, Upload-Fortschritt, Limits, Speicherverwaltung – vorher: nicht vorhanden. **OFFEN**

### 6 Coaching-Roadmap
Phasen, Start/Ende, Meilensteine, Zwischenziele, Trainingsblöcke, Ernährungsphasen, geplante Check-ins, Termine, Aufgaben,
Fortschritt, Vorlagen, Anpassungen, Kalenderintegration, zeitgesteuerte Freischaltung – vorher: Bausteine in Einzelmodulen
(Ziele, Pläne, Termine, Bibliothek mit Zeitsteuerung). **OFFEN**

### 7 Wechselassistent / Datenmigration
| Punkt | Ist vorher | Status |
|---|---|---|
| CSV-Import Kunden mit Validierung | vorhanden | V |
| Excel, JSON, Spaltenzuordnung, Vorschau, Dubletten, Fehlerbericht, Rückgängig | – | OFFEN |
| Trainingspläne, Übungen, Körpermaße, Fortschritt, Check-ins, Ernährungspläne | – | OFFEN |
| Importprofile Trainerize/Everfit/TrueCoach/Kahunas | – | OFFEN (nur dokumentierte Formate) |

### 8 Personal-Training-Live-Modus
Workout-Tracker für Kunden mit Offline-Sync vorhanden (V). Trainer-geführte Einheit, mehrere Athleten, Gruppen: **OFFEN**

### 9 Gruppencoaching
Kundengruppen und Gruppenchats vorhanden (V). Gruppendashboard, -programme, -aufgaben, -Check-ins, -termine, -statistiken: **OFFEN**

### 10 Community · 11 Challenges · 12 On-Demand-Programme · 13 Kurse
Nicht vorhanden. **OFFEN**

### 14 Autoregulation · 15 Trainingsstatistiken
Rekorde (e1RM Epley), Volumen je Muskelgruppe im Kundenbericht vorhanden (TI). Progressionsvorschläge, Plateaus, Deload,
Blockvergleich, Diagramme: **OFFEN**

### 16 Assessment-Builder · 17 Ernährung erweitert · 18 Wochenberichte · 19 Kundenbindung
16: OFFEN. 17: Ballaststoffe, Trainings-/Ruhetage, Einkaufsliste, Präferenzen, Allergien vorhanden (V); Mikronährstoffe,
Zielbereiche, Wochendurchschnitt, Skalierung, Kennzeichnung fehlender Werte: OFFEN. 18: Kundenbericht vorhanden (V);
Vorlagen, Zeitsteuerung, Freigabe, Versand: OFFEN. 19: Inaktivität/auslaufende Verträge/Wiedervorlagen vorhanden (V);
Befragungen, Zufriedenheit, Kündigungsgründe: OFFEN.

### 20 Automatisierungen · 21 API
20: Regeln mit Auslösern, Aktionen, Queue, Duplikatschutz, Protokoll vorhanden (V); visueller Editor, Bedingungen,
Wartezeiten, Verzweigungen, mehrstufig, Testmodus: OFFEN. 21: OFFEN.

### 22–28 Coach-Websites, native Apps, Wearables, White-Label, Videotelefonie, Marktplätze
22: Bewerbungsformulare öffentlich (V), Profilseite OFFEN. 23/24: PWA vorhanden (V), native Apps/Wearables EXT.
25: Logo/Akzentfarbe je Organisation (V), Rest OFFEN/EXT. 26: OFFEN. 27/28: OFFEN, RECHT.

### 29–33 Standorte, QR-Check-in, Laborwerte, Zyklus, Tarife
29/30/31/32: OFFEN. 33: Tarife, Testphase, Monat/Jahr, Kunden-/Mitarbeiter-/Speicherlimits, Zusatzfunktionen je
Organisation, Rabattcodes-Schalter vorhanden (V); Video-/KI-/API-Limits, Add-ons, Einführungs-/Bestandspreise: OFFEN.

### 34 Sicherheit
RLS, Rollen, private Dateien, Audit-Logs, Export, Löschung, Einwilligungen vorhanden (V); gilt für alle neuen Module.
