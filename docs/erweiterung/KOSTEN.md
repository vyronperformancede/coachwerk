# Kostenauswirkung der Erweiterung (§35)

Stand: 10.12.2026, Listenpreise der Anbieter (USD, zzgl. USt.). Es wurde **nichts gebucht**. Alle neuen Module laufen auf der
bestehenden Infrastruktur (Supabase + Vercel + Stripe-Testmodus) ohne zusätzliche Dienste.

## 1. Was die Erweiterung ohne Zusatzkosten bringt

Cockpit, Statistiken, Autoregulation, Roadmap, Wochenberichte, Umfragen, Assessments, Gruppen, Community, Challenges,
Import, Ernährung, Automatisierungen, REST-API/Webhooks, PT-Live-Modus, Coach-Websites, Kurse, Studio/QR-Check-in,
Laborwerte, Zyklus, Tarif-Erweiterungen: reine Datenbank- und Web-Funktionen, keine externen Dienste.

## 2. Kostentreiber durch neue Funktionen

| Treiber | Ursache | Wirkung | Steuerung |
|---|---|---|---|
| Speicher | Videoanalyse, Bildschirmaufnahmen (§4/5), Kursmedien | Videos sind 10–200 MB groß | Videospeicherlimit je Tarif (8b), Zusatzpakete |
| Datentransfer | Abspielen von Videos | jede Wiedergabe zählt als Egress | signierte URLs mit Ablauf; Limits je Tarif |
| Datenbank | Community, Protokolle, Check-ins, Webhook-Zustellungen | wächst mit Nutzung | Aufräumjobs (`/api/jobs/run`) |
| API-Last | REST-API §21 | Funktionsaufrufe | Minuten- und Tageslimit je Tarif (8b) |
| E-Mail | Erinnerungen, Wochenberichte | SMTP-Dienst nötig | Opt-out, Sammelversand |

## 3. Infrastruktur heute und beim Live-Gang

| Dienst | Heute | Live-Betrieb (Empfehlung) |
|---|---|---|
| Supabase | Free: 500 MB DB, 1 GB Dateien, 5 GB Egress, Pausierung nach 1 Woche Inaktivität | **Pro ab 25 $/Monat**: 8 GB DB, 100 GB Dateien (danach 0,0213 $/GB), 250 GB Egress (danach 0,09 $/GB), keine Pausierung, tägliche Backups |
| Vercel | Team-Projekt, Hobby-Kontingente | **Pro 20 $/Monat** je Mitglied (Hobby ist laut Vercel-Nutzungsbedingungen nicht für kommerzielle Nutzung gedacht) |
| Stripe | Testmodus, 0 € | Gebühren je Zahlung (EU-Karten ca. 1,5 % + 0,25 €); Stripe Connect zusätzlich je aktivem Konto |
| E-Mail (SMTP) | Supabase-Standard (stark begrenzt) | EU-Anbieter, typischerweise 0–20 €/Monat bei geringem Volumen |
| Push (VAPID) | – | kostenlos (Browser-Push) |

**Grundkosten Live-Betrieb:** etwa **45–70 $/Monat** (Supabase Pro + Vercel Pro + SMTP), ohne Zahlungsgebühren.

## 4. Beispielrechnung Speicher

100 Organisationen × 30 Videoanalysen à 50 MB = 150 GB → Supabase Pro: 100 GB inklusive + 50 GB × 0,0213 $ ≈ **1,07 $/Monat**.
Egress bei 3 Wiedergaben je Video: 450 GB → 250 GB inklusive + 200 GB × 0,09 $ ≈ **18 $/Monat**.
Ergebnis: Video-Egress ist der größte variable Posten. Empfehlung: Videospeicherlimit in kleinen Tarifen niedrig halten
(z. B. 2–5 GB) und größere Kontingente als Zusatzpaket anbieten (Preise erst nach Freigabe).

## 5. Optionale Dienste (nur nach Freigabe)

| Funktion | Dienst | Kosten |
|---|---|---|
| Videotelefonie §26 | LiveKit Cloud / Daily | 0–50 $/Monat Einstieg; siehe `KONZEPTE.md` |
| Native Apps §23 | Apple / Google | 99 $/Jahr bzw. 25 $ einmalig |
| Wearables §24 | Garmin/Fitbit/Strava-APIs | meist kostenlos, aber Antrag/Prüfung; native Apps nötig für Apple Health/Health Connect |
| KI-Assistent | Anbieter mit AVV/EU | nutzungsabhängig; KI-Kontingent je Tarif bereits vorbereitet (8b) |
| Malware-Scan Anhänge | Scan-Dienst | nutzungsabhängig |
| Eigene Domains je Coach §25 | Vercel-Domains | im Vercel-Tarif, Grenzen prüfen |

## Quellen

[Supabase Preise](https://supabase.com/pricing), [Vercel Preise](https://vercel.com/pricing), [LiveKit](https://livekit.com/pricing),
[Daily](https://www.daily.co/pricing/video-sdk/)
