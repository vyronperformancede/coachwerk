# Funktionen (implementiert)

Nur tatsächlich nutzbare Funktionen. Geplantes siehe ROADMAP.md.

## Konten und Sicherheit
- Coach-Registrierung mit E-Mail-Bestätigung, Volljährigkeits- und AGB-Bestätigung
- Login, Passwort vergessen/neu setzen, Abmelden (löscht lokale Browserdaten)
- Zwei-Faktor-Authentifizierung per Authenticator-App
- Einladungen per Link (Kunden und Teammitglieder), 7 Tage gültig

## Organisation und Team
- Arbeitsbereich anlegen (Name, Kurzbezeichnung, Schwerpunkte, Zeitzone, Sprache)
- Unternehmensdaten und Akzentfarbe (White-Label)
- Team: Rollen ändern, Mitglieder einladen, Einladungen widerrufen, Einzelrechte erlauben/verweigern
- Einrichtungsfortschritt auf dem Dashboard

## Kunden (CRM)
- Kundenliste mit Suche (Name, E-Mail, Kundennummer), Statusfilter, Sortierung, Seitenumbruch
- Kundenprofil: Kontaktdaten, Coaching-Zeitraum, Erfahrung, Ziele, Tags, Wiedervorlage, Status (8 Stufen)
- Notizen: intern (nur Team) oder für Kunden sichtbar
- Aufgaben: für Team oder Kunden, Fälligkeit, Priorität, abhaken
- CSV-Import mit Vorschau und Validierung, CSV-Export (Excel-kompatibel)

## Training (Coach)
- Übungsbibliothek mit 260 Übungen: Suche, Filter (Muskelgruppe, Equipment, eigene/Bibliothek), Detailseite mit Ausführung, Fehlern, ähnlichen Übungen
- Eigene Übungen anlegen, bearbeiten, archivieren (inkl. Video-Link)
- Trainingsprogramme und Vorlagen: Wochen mit Phase/Deload, Trainingstage, Übungen mit vollständigen Vorgaben (Sätze, Wdh.-Bereich, Gewicht, Pause, Tempo, RPE, RIR, Zeit, Distanz, Satzart, Supersatz)
- Drag-and-drop-Sortierung, Tag kopieren, Woche duplizieren, automatisches Speichern
- Versionen: Entwurf → Veröffentlichen mit „Gültig ab“; ältere Versionen bleiben einsehbar
- Duplizieren, als Vorlage speichern, Druck-/PDF-Ansicht
- Zuweisung an Kunden (Start, Ende, Wiederholung, optional individuelle Kopie); Trainings und Rekorde im Kundenprofil

## Ernährung (Coach)
- Lebensmittel: eigene anlegen (Nährwerte pro 100 g/ml, unbekannte Werte bleiben leer), Import aus Open Food Facts per Suche oder Barcode mit Quellenangabe
- Rezepte mit Zutaten, automatischer Nährwertberechnung gesamt und pro Portion
- Ernährungspläne und Vorlagen: Tagestypen (Trainingstag, Ruhetag, individuell) mit Wochentagen und Zielwerten, Mahlzeiten mit Uhrzeit, Lebensmittel/Rezepte mit Mengen und Alternativen, Live-Summen gegen Ziel
- Versionen mit „Gültig ab“, Duplizieren, als Vorlage speichern, Druck-/PDF-Ansicht, Einkaufsliste für eine Woche
- Zuweisung an Kunden (optional als individuelle Kopie), Protokollübersicht der letzten 7 Tage und Feedback im Kundenprofil

## Check-ins (Coach)
- Vorlagen mit Fragetypen Zahl, Skala, Kurztext, Freitext, Ja/Nein, Einfach-/Mehrfachauswahl, Fotos, Dateien; Pflichtfragen, Hinweise, Einheiten, Skalenbeschriftungen; 25 vordefinierte Fragen und Standardvorlage
- Zeitpläne pro Kunde (wöchentlich, 14 oder 28 Tage, individuell; fester Wochentag), pausieren/fortsetzen, Check-in sofort anfordern
- Eingang mit Filtern (zu prüfen, überfällig, Rücksprache, erledigt), Status offen/eingereicht/bearbeitet/abgeschlossen
- Prüfansicht: Antworten mit Vorwert und Veränderung, Fotos im Vergleich zum vorherigen Check-in, Nachricht und Gesprächswunsch des Kunden
- Feedback schriftlich, als Sprachaufnahme im Browser oder als Video; Aufgaben aus dem Check-in (Team oder Kunde); Rücksprache markieren

## Fortschritt (Coach und Kunde)
- Messwerte: Gewicht, Körperfett (mit Messmethode), Größe, Umfänge, Schlaf, Schritte, eigene Messwerte; Wasser und Trainingseinheiten aus den Protokollen; Körpermaße aus Check-ins automatisch übernommen
- Verlaufsdiagramm mit Zeitraum (30 Tage bis Gesamt), Tag/Woche/Monat/Jahr, gleitendem Durchschnitt, Zielverlauf und Tooltip; aktuelle Werte und Veränderung
- Ziele mit Fortschritt, als erreicht markieren oder beenden
- Fortschrittsbilder (vorne/seitlich/hinten/eigene), Vergleich nebeneinander mit synchronem Zoom oder als Vorher-Nachher-Slider, Veröffentlichungs-Einwilligung durch den Kunden
- CSV-Export und druckbarer Bericht (PDF über den Browser)

## Gewohnheiten und Cardio
- Coach legt Gewohnheiten an (abhaken oder Zielwert, Wochentage oder x-mal pro Woche, Zeitraum, optionale Serien), pausiert, archiviert und kommentiert
- Kunde hakt heute ab oder trägt Werte ein, sieht Wochenansicht und Kommentare; ermutigende Texte, keine Bestrafung
- Coach plant Cardio-Einheiten mit Ziel-Dauer/-Distanz und Hinweis; Kunde trägt sie als erledigt ein, lässt sie aus oder erfasst eigene Aktivitäten (Dauer, Distanz, Geschwindigkeit, Herzfrequenz manuell, Belastungsempfinden, Schritte, Notizen)

## Nachrichten
- Direktchat je Kunde mit den zugewiesenen Coaches (aus der Kundenakte oder vom Kunden gestartet), Gruppenchats und Ankündigungskanäle
- Text, Sprachnachrichten, Bilder, Videos, PDFs, Verknüpfung mit Trainingsplan, Ernährungsplan oder Check-in
- Antworten mit Zitat, Bearbeiten (24 h), Löschen, Ungelesen-Zähler, Stummschalten, Suche, Lesebestätigungen, Archiv, Mitglieder verwalten
- Textbausteine (privat oder Team), Willkommensnachricht, Abwesenheitsnotiz, Geschäftszeiten
- Neue Nachrichten erscheinen live (Realtime) bzw. spätestens nach 20 s

## Kalender
- Wochenkalender, Termintypen (Dauer, Puffer, Ort, Fristen), wöchentliche Verfügbarkeit, Abwesenheiten
- Termine mit oder ohne Kunde, wiederkehrend (wöchentlich/14-tägig), Status und Serien-Absage, Videolink
- Kunden buchen online freie Zeiten ihres Coaches, sagen ab oder verschieben innerhalb der Frist
- ICS-Export einzelner oder aller anstehenden Termine; Zeitzone der Organisation

## Interessenten
- Öffentliche Bewerbungsformulare mit eigenen Fragen, Warteliste und direkter Erstgespräch-Buchung
- Pipeline mit sieben Status, Liste mit Suche, Verlauf, Wiedervorlagen, Zuständigkeit, Quelle
- Umwandlung in Kunden mit einem Klick, E-Mail-Vorlagen, Empfehlungscodes, Auswertung (Quellen, Abschlussquote)

## Verträge
- Coaching-Pakete mit eigenen Preisen, Laufzeiten, Fristen, Testphase, Verlängerung, Leistungen und Kundenlimit
- Vertragsvorlagen mit Platzhaltern und Mustervorlage (Entwurf, rechtlich zu prüfen), versioniert
- Verträge senden, vom Kunden digital bestätigen lassen, kündigen (frühestmögliches Ende wird berechnet), verlängern, beenden, drucken
- Angebot an Interessenten mit Paketauswahl

## Abo und Tarife
- Testphase, Tarife mit Kunden-, Team- und Speicherlimits, Zusatzmodule je Tarif
- Abo-Seite mit Nutzung, Checkout und Kundenportal über Stripe (derzeit nur Testmodus, Preise noch nicht festgelegt), Rechnungen
- Super-Admin: Tarife, Limits, Funktionen und Preise pflegen

## App und Benachrichtigungen
- Als App auf dem Startbildschirm installierbar (Android, iOS), Offline-Seite, automatische Updates
- Push-Benachrichtigungen je Gerät, Benachrichtigungseinstellungen je Bereich (E-Mail, Push) und Ruhezeiten
- Hinweis bei neuen Nachrichten – ohne Inhalte

## Plattformverwaltung (Super-Admin, nur mit 2FA)
- Kennzahlen der Plattform, Organisationen und Benutzer suchen, sperren und entsperren (mit Begründung)
- Individuelle Limits und Zusatzfunktionen je Organisation
- Systemstatus, Wartungsmodus, Ankündigungen, Rabattcodes im Checkout, Feature Flags
- Audit-Log, Fehlerprotokoll und Datenschutzanfragen – ohne Einblick in Kundendaten

## Dashboard

- Kennzahlen zu Kunden, Check-ins, Nachrichten, Aufgaben, Trainings, Einnahmen, Forderungen und Kündigungen mit Zeitraumfilter
- Bereiche pro Person ein-/ausblenden und sortieren

## Kundengruppen und Felder

- Gruppen verwalten, filtern, Sammelaktionen (Status, Gruppe, Tag)
- Benutzerdefinierte Felder für die Kundenakte

## Kunden-Onboarding und Betreuung

- QR-Code zum Einladungslink
- Digitaler Anamnesebogen mit Abschlussübersicht; freiwillige Gesundheitsangaben nur mit ausdrücklicher Einwilligung
- Kundenübergabe an andere Coaches, Co-Coaches

## Support

- Support-Tickets für Coaches und Teams (Fragen, Fehler, Funktionswünsche, Feedback) mit Status, Priorität und Verlauf
- Bearbeitung durch den Plattform-Support im Super-Admin-Bereich, Benachrichtigung bei Antworten

## Datenschutz

- Eigene Daten als JSON exportieren, Kontolöschung beantragen, Einwilligungen einsehen und widerrufen
- Kundendaten exportieren und Kunden endgültig löschen (mit Rechten, protokolliert)
- Datenschutzanfragen der Kunden im Coach-Bereich bearbeiten
- Automatische Löschfristen für Betriebsdaten

## Zahlungen
- Forderungen an Kunden, Zahlungseingänge (Überweisung, bar, Kartenterminal, PayPal), Erstattungen, Stornos, Übersicht offener und überfälliger Zahlungen
- Rechnungen mit fortlaufender Nummer und Druckansicht (Vorlage, steuerlich zu prüfen)
- Online-Zahlung über das eigene Stripe-Konto des Coaches (vorbereitet, noch nicht freigeschaltet)

## Statistiken und Berichte
- Kundenentwicklung, Kündigungsquote, Kundenbindung, Coaching-Dauer, Einnahmen, Check-in-Quote, Trainings- und Aufgabenbeteiligung, Termine, Teamübersicht
- Zeitraum frei wählbar, Monatsverlauf, CSV-Export und Druck/PDF
- Kundenberichte als Wochen-, Monats- oder Abschlussbericht – auch für Kunden selbst

## Bibliothek
- Leitfäden, PDFs, Rezeptbücher, FAQ, Artikel, Videos und externe Links an einem Ort, mit Kategorien, Tags und Suche
- Gezielt freigeben: alle Kunden, einzelne Kunden, Kundengruppen oder nur intern für das Team – auch zeitgesteuert
- Lesebestätigung und Lesestatus je Kunde; Änderungen erzeugen automatisch eine neue Version

## Automatisierungen und Benachrichtigungen
- Erinnerungen und Hinweise zu Check-ins, Terminen, Trainingsplänen, Verträgen, Zahlungen und Inaktivität
- Willkommens- und Abschlussnachrichten, Aufgaben, E-Mails – mit Ruhezeiten und Protokoll
- Benachrichtigungszentrale mit Ungelesen-Zähler für Team und Kunden

## Kunden-App
- Check-ins: offene Check-ins auf der Startseite, mobil ausfüllen mit Fotos und Dateien, Entwurf speichern, bis zur Prüfung änderbar, Gesprächswunsch, Historie mit Coach-Feedback (Text, Audio, Video)
- Ernährung: Tagesprotokoll nach Mahlzeiten mit Zielvergleich, Mahlzeit aus dem Plan übernehmen, Suche, Favoriten, zuletzt verwendet, Barcode-Scanner, eigene Lebensmittel, Rezepte, gespeicherte Mahlzeiten, Wasser, Wochenübersicht, Coach-Feedback, Einkaufsliste
- Ernährungseinstellungen: Kalorien/Körpergewicht ausblenden, Präferenzen, Allergien (nur mit ausdrücklicher Einwilligung)
- Training: heutiges Training laut Plan, Wochenübersicht, freies Training
- Workout-Tracker: Sätze erfassen, Vorwerte übernehmen, Pausen-Timer, Rekord-Hinweis, Übungen ersetzen/überspringen/hinzufügen, pausieren, abschließen mit Belastungsempfinden
- Funktioniert bei Verbindungsabbruch weiter (lokale Speicherung, automatische Synchronisierung)
- Trainingshistorie mit Zusammenfassung, persönliche Rekorde
- Startseite mit Schnellzugriff, heutigem Training und heutiger Ernährung, nächstem Check-in und Termin, Fortschritt, Gewohnheiten, Aufgaben und Coach-Hinweisen
- Untere Navigationsleiste auf dem Smartphone (Start, Training, Ernährung, Fortschritt, Nachrichten), weitere Module im Menü
- Einstellungen: Profil, Sprache, Darstellung, Einheiten, 2FA, Datenexport, Löschantrag

- Dokumente: freigegebene Unterlagen des Coaches mit Suche, Hinweis auf neue/aktualisierte Inhalte und Lesebestätigung

## Allgemein
- Deutsch/Englisch, Dark Mode (Standard) und Light Mode, mobil optimiert, Tastaturbedienung, Skip-Link
- Öffentliche Systemstatusseite (`/status`) und Health-Check (`/api/health`) für Monitoring
- Zwei-Faktor-Einrichtung unter `/sicherheit`, auch ohne eigenen Arbeitsbereich
- Einladungen für Kunden und Teammitglieder per E-Mail (zusätzlich Link und QR-Code)
- Demo-Umgebung mit fiktiven Daten (`pnpm demo:seed`, nur lokal/Staging)
