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

## Kunden-App
- Ernährung: Tagesprotokoll nach Mahlzeiten mit Zielvergleich, Mahlzeit aus dem Plan übernehmen, Suche, Favoriten, zuletzt verwendet, Barcode-Scanner, eigene Lebensmittel, Rezepte, gespeicherte Mahlzeiten, Wasser, Wochenübersicht, Coach-Feedback, Einkaufsliste
- Ernährungseinstellungen: Kalorien/Körpergewicht ausblenden, Präferenzen, Allergien (nur mit ausdrücklicher Einwilligung)
- Training: heutiges Training laut Plan, Wochenübersicht, freies Training
- Workout-Tracker: Sätze erfassen, Vorwerte übernehmen, Pausen-Timer, Rekord-Hinweis, Übungen ersetzen/überspringen/hinzufügen, pausieren, abschließen mit Belastungsempfinden
- Funktioniert bei Verbindungsabbruch weiter (lokale Speicherung, automatische Synchronisierung)
- Trainingshistorie mit Zusammenfassung, persönliche Rekorde
- Startseite mit eigenen Aufgaben (abhakbar) und Coach-Hinweisen
- Einstellungen: Profil, Sprache, Darstellung, Einheiten, 2FA, Datenexport, Löschantrag

## Allgemein
- Deutsch/Englisch, Dark Mode (Standard) und Light Mode, mobil optimiert, Tastaturbedienung, Skip-Link
