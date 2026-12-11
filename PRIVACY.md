# Datenschutz (DSGVO) – Konzept und Rollenverteilung

> Entwurf zur fachkundigen Prüfung. Keine Rechtsberatung.

## Rollenverteilung

| Verarbeitung | Verantwortlicher | Plattform-Betreiber (VYRON) |
|---|---|---|
| Konten und Verträge der Coaches, Abrechnung des Abonnements, Website | VYRON | Verantwortlicher |
| Kundendaten, die ein Coach in seinem Arbeitsbereich verarbeitet (Profile, Pläne, Check-ins, Gesundheitsangaben, Bilder) | jeweiliger Coach bzw. Coaching-Unternehmen | **Auftragsverarbeiter** (Art. 28) – AVV mit jedem Coach erforderlich |
| Konto der Kundin/des Kunden (Login-Daten) | VYRON (Plattformkonto) und Coach (Coaching-Beziehung) – Abgrenzung juristisch prüfen | – |
| Sicherheitsprotokolle, Missbrauchsabwehr | VYRON | Verantwortlicher (berechtigtes Interesse) |
| Optionale Vialwerk-Verknüpfung | getrennt, nur nach separater Einwilligung | – |

## Datenschutz-Folgenabschätzung (Art. 35)

Wahrscheinlich erforderlich: systematische Verarbeitung von Gesundheitsdaten (Art. 9) einer potenziell großen Zahl
Betroffener auf einer Plattform. Empfehlung: DSFA vor Livegang durchführen (VYRON für die Plattform; Coaches ggf. für
ihre Verarbeitung, unterstützt durch Plattform-Dokumentation).

## Umgesetzt (Phasen 1–9)

- Mandantentrennung auf Datenbankebene, rollenbasierte Rechte, Trennung interner/kundensichtbarer Notizen
- Versionierte Einwilligungsdokumente (`consent_documents`) und Einwilligungsnachweise (`consent_records`, mit Widerrufszeitpunkt)
- Datenexport der eigenen Daten als JSON (Einstellungen → Datenschutz)
- Löschantrag (`privacy_requests`), Bearbeitung durch berechtigte Personen
- Nur volljährige Kunden (Bestätigung bei Registrierung und Einladung)
- Einladungs-E-Mails enthalten nur Organisationsnamen und Link; der Link wird nach dem Versand nicht im E-Mail-Ausgang aufbewahrt
- Demo-Daten sind vollständig fiktiv, als Demo markiert und nur lokal/in Staging erzeugbar – nie in Produktion
- Keine Analytics, keine Tracking-Cookies, Schrift lokal gebündelt
- Keine sensiblen Inhalte in Audit-Logs, URLs oder Fehlermeldungen
- Trainings- und Ernährungsdaten: nur der Kunde schreibt eigene Einträge; Team liest nur mit Kundenzugriff (zugewiesen bzw. `clients.view_all`)
- Allergien/Unverträglichkeiten (Gesundheitsdaten): freiwillig, nur mit ausdrücklicher Einwilligung speicherbar (DB-Constraint `allergies_consent_at`); Leeren des Feldes = Widerruf, Angabe und Einwilligungszeitpunkt werden entfernt
- Kalorien- und Körpergewichtsanzeige individuell abschaltbar
- Offline-Trainingsdaten liegen nur lokal im Browser (IndexedDB) bis zur Synchronisierung; Abmelden löscht den Speicher (`Clear-Site-Data: "storage"`)
- Check-ins: alle Angaben freiwillig, sofern der Coach sie nicht als Pflicht markiert; keine automatischen Bewertungen oder Diagnosen (Hinweis im Coach-Bereich). Nur der Kunde und zugeordnete Coaches mit Check-in-Recht sehen Check-ins
- Dateien (Fortschrittsbilder, Anhänge, Audio-/Video-Feedback): privater Bucket, Abruf nur über kurzlebige Signed URLs (120 s) nach Rechteprüfung, keine öffentlichen Links; Bilder werden neu kodiert, EXIF/GPS-Metadaten entfernt; Dateinamen enthalten nur IDs
- Fortschrittsbilder: Veröffentlichung nur mit separater, freiwilliger, jederzeit widerrufbarer Einwilligung des Kunden (DB-seitig nur vom Kunden setzbar); keine automatische Verwendung für Marketing. Körperfettanteil wird nie berechnet, nur mit Angabe der Messmethode gespeichert
- Nachrichten: nur Mitglieder einer Unterhaltung lesen sie; Super-Admins haben keinen Zugriff; bei Coach-Wechsel verliert der bisherige Coach den Zugriff auf den Direktchat. In Gruppen sehen Mitglieder nur Vorname und Anfangsbuchstaben des Nachnamens der anderen Kunden (Hinweis beim Anlegen). Gelöschte Nachrichten werden inhaltlich entfernt (Text, Anhang inkl. Datei, Verknüpfung); nur ein Platzhalter bleibt. Lesebestätigungen pro Unterhaltung abschaltbar. Suchbegriffe werden nur als URL-Parameter der eigenen Sitzung verwendet und nicht protokolliert
- Interessenten: Bewerbung nur mit ausdrücklicher Datenschutz-Einwilligung (Zeitpunkt gespeichert) und Volljährigkeitsbestätigung; Hinweis, keine Gesundheitsdiagnosen anzugeben; nur das Team mit Lead-Recht sieht Bewerbungen; Interessenten können vollständig gelöscht werden. E-Mails werden nicht von der Plattform verschickt, sondern im Mailprogramm des Coaches geöffnet
- Verträge: Kunden sehen nur eigene, versendete Verträge; Entwürfe bleiben intern. Die digitale Bestätigung speichert Zeitpunkt, Nutzerkonto und Prüfsumme, keine IP-Adresse
- Datenexport enthält Check-ins, Antworten und Feedback
- Open Food Facts: übertragen wird nur der Barcode bzw. Suchbegriff (serverseitig, ohne Personenbezug). Datenquelle wird angezeigt (ODbL-Hinweis)
- Benachrichtigungen: Push-Texte und E-Mail-Betreffe sind generisch (keine Namen, Inhalte oder Gesundheitsdaten); Nutzer wählen E-Mail/Push je Kategorie und Ruhezeiten selbst; Push-Abos werden beim Abmelden und bei Ablauf entfernt. Push-Dienste der Browser-Hersteller (Google, Apple, Mozilla, Microsoft) erhalten nur verschlüsselte, generische Nachrichten – in die Unterauftragnehmer-/Empfängerdokumentation aufnehmen ⚖️
- KI-Assistent deaktiviert: keine Übertragung an KI-Anbieter. Vor einer Aktivierung: Anbieter mit EU-Verarbeitung, AVV, Ausschluss von Training mit Kundendaten, Pseudonymisierung (vorbereitet), Prüfung der Rechtsgrundlage für Gesundheitsdaten ⚖️
- Kontaktformular: Name, E-Mail, Anliegen und Nachricht mit Einwilligungszeitpunkt; Hinweis, keine Gesundheitsdaten zu senden; Zugriff nur Plattform-Admins. Löschfrist für erledigte Anfragen festlegen ⚖️

- Phase 30: Datenexport (Art. 15/20) für Nutzer vollständig (inkl. Messwerte, Ziele, Fotos-Metadaten, Nachrichten) und für das Team je Kunde (protokolliert); endgültige Kundenlöschung (Art. 17) inkl. Speicherobjekten mit Audit ohne Namen – gesperrt bei ausgestellten Rechnungen (Art. 17 Abs. 3 lit. b, § 147 AO; stattdessen archivieren); Löschanträge erreichen Plattform und Coach-Organisationen (`/app/datenschutz`); Einwilligungsnachweis bei Registrierung, Widerruf freiwilliger Einwilligungen; Aufbewahrungsfristen (`system_settings` → `privacy.retention`, Standard: gelesene Benachrichtigungen 180 Tage, ungelesene 365, E-Mail-/Push-Ausgang 30, Fehlerprotokoll 90, Automatisierungsläufe 180, erledigte Kontaktanfragen 180, verwaiste Uploads 24 h) mit täglichem Löschjob ⚖️ Fristen rechtlich bestätigen

- Phase 33: Anamnesebogen – Pflichtangaben nur Ziel und Erfahrung; gesundheitliche Einschränkungen freiwillig und nur mit ausdrücklicher Einwilligung (DB-Constraint), Widerruf durch Leeren (Angabe + Zeitpunkt werden gelöscht), Abfrage pro Organisation abschaltbar; sichtbar nur für Kunde und zugewiesenes Team. Support-Tickets: Hinweis, keine Gesundheits-/Kundendaten einzutragen; Zugriff nur Ersteller und Plattform-Support; Löschfrist für geschlossene Tickets (Standard 365 Tage ⚖️); E-Mail ohne Inhalt. Kundenübergabe: bisherige Coaches verlieren den Zugriff sofort (protokolliert)

## Offen

- Aufbewahrungsfrist für nicht umgewandelte Interessenten und für Chats festlegen und automatisch löschen ⚖️
- Löschung von Kunden nach Ablauf der Rechnungsaufbewahrung (derzeit manuell nach Archivierung)
- Speicherobjekte gelöschter Unterhaltungen (Chat-Anhänge) beim Löschen ganzer Unterhaltungen entfernen

- ⚖️ Open-Food-Facts-Lizenz (ODbL, Share-Alike für abgeleitete Datenbanken) vor Produktivbetrieb prüfen: übernommene Produkte werden organisationsintern gespeichert
- Unterauftragnehmerliste: Supabase, Vercel, Stripe, Alfahosting (in Datenschutzerklärung und AVV)
- Impressum, Datenschutzerklärung, AGB und AVV (`docs/legal/*`) sind seit 11.12.2026 aktiv; anwaltliche Prüfung empfohlen ⚖️
- Löschung eines Arbeitsbereichs 30 + 60 Tage nach Vertragsende (AGB § 8, AVV § 11) ist noch nicht automatisiert – bis dahin manuell durch den Betreiber
- Verschlüsselung gespeicherter Daten: Supabase verschlüsselt at rest; zusätzliche Feldverschlüsselung für besonders sensible Freitexte prüfen
