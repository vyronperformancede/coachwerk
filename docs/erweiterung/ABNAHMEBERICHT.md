# Abnahmebericht – Erweiterung nach Wettbewerbsanalyse (VYRON A-I-1)

Stand: 10.12.2026 · Repository `vyronperformancede/coachwerk`, Branch `main` · Vorschau: coachwerk-bay.vercel.app

## 1. Ergebnis in Kürze

Alle umsetzbaren Punkte der Abschnitte 2–34 sind gebaut, getestet und in der Vorschau aktiv (14 Pakete, PR #4–#17,
Datenbank-Migrationen bis `20261211001700` in der Cloud-Datenbank). Was externe Konten, kostenpflichtige Dienste oder eine
rechtliche Prüfung braucht, ist als Konzept dokumentiert oder standardmäßig ausgeschaltet. Es wurden keine Preise festgelegt,
keine Dienste gebucht, keine Zahlungen live geschaltet und nichts veröffentlicht. Vialwerk wurde nicht berührt.

Detailstatus je Punkt: `FUNKTIONSMATRIX.md` · Konzepte §23–28: `KONZEPTE.md` · Kosten: `KOSTEN.md`.

## 2. Gelieferte Pakete

| Paket | Inhalt | PR |
|---|---|---|
| 1+2 | Check-in-Cockpit, Trainingsanalyse, Autoregulation (RPE/RIR), Coaching-Roadmap, Wochenberichte, Kundenbindung/Umfragen, Leistungstests | #4 |
| 3 | Videoanalyse mit Zeitmarken/Zeichnungen, Bildschirmaufnahme, Direkt-Upload großer Dateien | #5 |
| 4, 4b | Gruppen-Coaching, Community (Beiträge, Moderation, Sperren, Umfragen), Challenges mit Ranglisten und Abzeichen | #6, #7 |
| 5a, 5b | Import-Assistent (CSV/Excel/JSON), Ernährung (Mikronährstoffe, Zielbereiche, Rezeptimport, Skalierung) | #8, #9 |
| 6a, 6b | Automatisierungen v2 (Ablauf-Editor, Bedingungen, Wartezeiten, Testmodus), REST-API v1 + Webhooks | #10, #11 |
| 7a–7d | Personal-Training-Live-Modus, eigene Coach-Website, Kurse/On-Demand-Programme, Standorte + Gruppenstunden + QR-Check-in | #12–#15 |
| 8a | Laborwerte und freiwilliger Zyklus-Tracker – **standardmäßig aus** | #16 |
| 8b | Tariflimits (Video, KI, API), Zusatzpakete, Einführungs-/Bestandskundenpreise – **ohne Preise** | #17 |
| Abschluss | Sicherheitskorrektur Funktionsrechte, Bibliotheks-Update, Konzepte, Kosten, dieser Bericht | #18 |

## 3. Tests und Prüfungen

| Prüfung | Ergebnis |
|---|---|
| Unit- und Datenbank-Rechtetests (Vitest, RLS) | 402 bestanden |
| Browser-Tests (Playwright, Desktop + Smartphone) | 111 bestanden, 0 fehlgeschlagen (Abschnitt 3a) |
| Barrierefreiheit (axe, WCAG 2.1 AA) | in allen neuen Modul-Tests ohne schwere Verstöße |
| Mobile Darstellung (kein horizontales Scrollen) | in allen neuen Modul-Tests geprüft |
| Typprüfung, Lint, Produktions-Build | sauber |
| GitHub-CI | grün für jedes Paket |
| Abhängigkeiten (`pnpm audit --prod`) | keine bekannten Schwachstellen (nach Update `fflate` 0.8.3) |

### 3a. Browser-Tests (vollständiger Lauf)

170 Testfälle in den Profilen Desktop und Smartphone: **111 bestanden, 0 fehlgeschlagen**, 59 absichtlich übersprungen
(z. B. reine Desktop-Abläufe im Smartphone-Profil). Dauer 5,4 Minuten gegen den Produktions-Build.

### 3b. Sicherheitsprüfung

- Jede neue Tabelle hat `organization_id`, aktive Zeilenrechte (RLS) und Richtlinien; drei reine Systemtabellen
  (`push_outbox`, `api_rate_buckets`, `checkin_tokens`) sind absichtlich für Nutzer komplett gesperrt.
- **Gefunden und behoben:** 21 neuere Datenbankfunktionen waren auch ohne Anmeldung aufrufbar, weil PostgreSQL neue
  Funktionen standardmäßig für alle freigibt. Alle prüften zwar selbst die Anmeldung, die Freigabe wurde trotzdem
  grundsätzlich entzogen (Migration `20261211001700`) und ein Test verhindert Rückfälle.
- **Gefunden und behoben:** Die Excel-Import-Bibliothek konnte bei manipulierten Dateien hängen bleiben (Update auf 0.8.3).
- Gesundheitsdaten (Laborwerte, Zyklus) nur für den Kunden selbst und ausdrücklich freigegebene Coaches; globaler Schalter aus.
- QR-Check-in: nur zufällige Einmal-Codes (120 s), in der Datenbank nur als Hash, keine personenbezogenen Daten im Code.
- API: Schlüssel nur als Hash, Bereiche (Scopes), Minuten- und Tageslimit, keine Gesundheitsdaten in Webhooks.
- Keine sensiblen Daten in Logs, URLs, Stripe-Metadaten, Push-Texten oder E-Mail-Betreffs.

## 4. Bewusst nicht umgesetzt oder ausgeschaltet

| Bereich | Grund | Status |
|---|---|---|
| Laborwerte, Zyklus-Tracker | Datenschutz- und Medizinprodukt-Prüfung nötig | gebaut, standardmäßig AUS (RECHT) |
| Native Apps, Wearables | Entwicklerkonten, Store-Regeln | Konzept (EXT) |
| White Label (eigene Domains/Apps) | Domains, Store-Konten je Coach | Konzept (EXT) |
| Integrierte Videotelefonie | kostenpflichtiger Dienst | Konzept mit Kosten (EXT) |
| Coach- und Programm-Marktplatz | DSA/P2B, Steuer, Stripe Connect live | Konzept (RECHT) |
| KI-Assistent | Anbieter + AVV | vorbereitet, Kontingent je Tarif vorhanden, aus (EXT/RECHT) |
| Bilder/Videos in Community-Beiträgen | eigener Speicherbereich mit Lesefreigabe | OFFEN |
| Self-Service-Kauf von Zusatzpaketen | Preisfreigabe fehlt | OFFEN |
| Import von Plänen aus Fremdplattformen | kein dokumentiertes Austauschformat, keine Autorisierung | OFFEN |

## 5. Was du entscheiden oder erledigen musst

1. **Preise** für Tarife, Zusatzpakete und ggf. Einführungspreise freigeben (Eintrag im Super-Admin unter Tarife).
2. **Rechtliche Prüfung** von Laborwerten/Zyklus (Datenschutz-Folgenabschätzung, Zweckbestimmung MDR), danach im
   Super-Admin unter System einschalten und je Tarif freigeben.
3. **Vor dem Live-Gang:** Supabase Pro und Vercel Pro buchen (ca. 45–70 $/Monat, siehe `KOSTEN.md`), SMTP-Dienst einrichten,
   Cron-Job für `/api/jobs/run` aktivieren, VAPID-Schlüssel für Push setzen.
4. Rechtstexte (AGB, Datenschutz, Impressum) prüfen lassen – sie sind als Entwürfe markiert.
5. Optional: Entscheidung zu nativen Apps, Videotelefonie und Marktplätzen anhand von `KONZEPTE.md`.
