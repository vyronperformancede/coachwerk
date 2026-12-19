# Changelog

## [Unreleased] – Konto sofort löschen statt Löschantrag (2026-12-19)

### Geändert
- „Konto jetzt löschen“ in den Einstellungen (Coach + Kunde) löscht sofort: eigener Bereich (Selbst-Tracker, Coach-Organisation ohne weitere Mitglieder) samt Dateien, dann das Benutzerkonto (`src/server/account-deletion.ts`). Gesperrt, solange sich ein Stripe-Abo verlängert (Hinweis + „Abo verwalten“, in der iOS-App nur Text), die eigene Organisation noch Team/Kunden hat oder es ein Plattform-Admin ist. Kunden eines Coaches: Coaching-Daten bleiben beim Coach, er bekommt eine Löschanfrage mit Hinweis „Konto selbst gelöscht“.
- Super-Admin: „Konto jetzt löschen“ bei offenen Plattform-Löschanträgen in `/admin/datenschutz`.
- Migration `20261219000900_account_self_delete`: `privacy_requests.user_id` nullable + `on delete set null`, neue Spalten `client_id`, `account_deleted_at`; FKs `admin_access_grants.approved_by`/`goal_contracts.coach_signed_by` auf `set null`; RPC `delete_user_account` (nur service_role) setzt `app.account_deletion`, Schutz-Trigger lassen dann das Nullsetzen von Verweisen zu (u. a. Community-Beiträge, die eine Löschung bisher blockierten). RLS-Test `tests/rls/account-delete.test.ts`.

## [Unreleased] – Bestätigungslink nach Registrierung: keine falsche Fehlermeldung mehr (2026-12-19)

### Behoben
- Wurde der Bestätigungslink in einem anderen Browser geöffnet als registriert (z. B. Registrierung in der iPhone-App, Link öffnet Safari), scheiterte nur der PKCE-Code-Tausch, obwohl Supabase die Adresse schon bestätigt hatte. `/auth/confirm` zeigt dann jetzt „E-Mail-Adresse bestätigt, jetzt anmelden“ (`/login?bestaetigt=1`, Marker `art=registrierung` im Registrierungs-Redirect). Bereits angemeldete Nutzer gehen bei erneutem Öffnen direkt weiter. Abgelaufene Registrierungslinks zeigen „Link abgelaufen“ statt eines Anbieter-Fehlers.

## [Unreleased] – Community: Personen blockieren (App-Store-Prüfung, Richtlinie 1.2) (2026-12-19)

### Hinzugefügt
- Migration `20261219000800_community_blocks`: Tabelle `community_blocks` (nur eigene Zeilen, nur andere Community-Mitglieder ohne Team-Rolle), Hilfsfunktion `private.has_community_profile`. RLS-Test `tests/rls/community-blocks.test.ts`.
- `blockMemberAction`/`unblockMemberAction`, Feed blendet Beiträge und Kommentare blockierter Personen aus, Liste „Blockierte Personen“ auf `/kunde/community`. Hilfe-Center-Tipp de/en/tr.

### Geändert
- Kontolöschung: Bestätigung und Erfolgsmeldung nennen die Frist (spätestens 30 Tage).

## [Unreleased] – E-Mail-Änderung: Bestätigung nur an die neue Adresse (2026-12-19)

### Geändert
- Supabase Auth „Secure email change“ aus (Cloud per Management API, lokal `double_confirm_changes: false`): Bestätigungslink geht nur noch an die neue Adresse. Texte in App, Hilfe-Center und Neuerungen (de/en/tr) angepasst, E2E-Test auf einen Link umgestellt. Keine Migration.

## [Unreleased] – E-Mail-Adresse selbst ändern (2026-12-19)

### Hinzugefügt
- Karte „E-Mail-Adresse“ (`src/components/account/email-change.tsx`) in `/app/einstellungen`, `/kunde/einstellungen` und `/sicherheit` (Super-Admin, jetzt auch im Admin-Menü verlinkt). `changeEmailAction` (`src/server/email-change-actions.ts`): Zod, Demo-Sperre, 3 Versuche/Stunde je Nutzer, `auth.updateUser({ email })` mit sicherer E-Mail-Änderung (Link an alte und neue Adresse).
- `/auth/confirm`: Ziel darf Abfrage und Sprungmarke enthalten; erster von zwei Bestätigungslinks (nur `message`) führt zu `?email=teilweise` statt zur Fehlermeldung.
- Hilfe-Center: Artikel „email-adresse-aendern“ (Selbst-Tracker/Kunde) und „email-adresse-aendern-coach“ in de/en/tr, Neuerungen-Eintrag. E2E-Test `tests/e2e/email-change.spec.ts`. Keine Migration.

## [Unreleased] – Super-Admin: Ansicht wechseln (Coach / Klient / Selbst-Tracker + Tarif) (2026-12-19)

### Hinzugefügt
- `/admin/ansicht` ersetzt „Zur App“ im Super-Admin-Menü: mit dem eigenen Admin-Konto als Coach, Klient oder Selbst-Tracker öffnen und den Tarif wählen (alle Coach-Tarife bzw. Nutzer-Abos, Testphase, ohne Tarif). Leiste oben im Coach- und Kundenbereich zum direkten Wechseln und „Zurück zum Admin“.
- Migration `20261219000600_admin_view_as.sql`: `admin_view_as(role, plan)` (nur Super-Admin mit 2FA) legt je Admin bis zu drei Test-Bereiche an (`av-<rolle>-<id>`, `is_demo`, ohne Stripe, manuelle Vergabe) und setzt den Tarif; Audit `admin.view_as`.
- `getActiveMembership` blendet die Test-Bereiche aus, solange sie nicht per Cookie gewählt sind (Admin landet nach der Anmeldung weiter im Admin-Bereich). E2E-Test `tests/e2e/admin-view-as.spec.ts`.

## [Unreleased] – Training verwerfen per Papierkorb (2026-12-19)

### Geändert
- Trainings-Tracker: Papierkorb (`IconAction`, `tracker-abandon`) neben „Training abschließen“ öffnet direkt die Sicherheitsabfrage „Training verwerfen“ mit Hinweis (nicht gewertet, nicht rückgängig); Bestätigungstaste heißt dort „Verwerfen“. Hilfe-Tipp de/en/tr. Keine Migration.

## [Unreleased] – Übungskarte: Tasten erklärt, Überspringen mit Rückgängig (2026-12-19)

### Geändert
- Neues `IconAction` (`src/components/ui/icon-action.tsx`): Icon-Taste mit `aria-label` und Erklärungsblase bei langem Drücken (Touch, ohne Aktion auszulösen), Mauszeiger oder Tastatur-Fokus; im Trainings-Tracker für Info, Muskeln, Tauschen, Überspringen und Entfernen.
- Übersprungene Übung: Hinweiskasten „Übersprungen – …“ (mit Zahl bereits abgehakter Sätze) und Taste „Rückgängig“; Überspringen-Taste gold, solange aktiv. Hilfe-Artikel „Training aufzeichnen“ (de/en/tr) um zwei Tipps ergänzt. Keine Migration.

## [Unreleased] – Wochenkonto: Trainingstage im Vorschlag automatisch höher (2026-12-19)

### Geändert
- `bankBase(goal, boost, counted, train)`: im Modus „Trainingstage“ bekommen automatische Trainingstage +10 % (`BANK_TRAIN_BUMP`) des Tagesziels, die übrigen automatischen Tage gleichen aus (höchstens −10 %), Wochensumme unverändert; `weekBank` und die Wochenkonto-Einstellungen (Hinweis, Feldnotiz „auto · Training“) nutzen das. Keine Migration.

## [Unreleased] – Wochenkonto: Untergrenze je Tag einstellbar, Tippen ersetzt Wert (2026-12-19)

### Neu
- Migration `20261219000200_week_bank_min.sql`: `client_nutrition_settings.bank_min_unit` (pct/kcal), `bank_min_value` (pct 30–95, kcal 500–5000, NULL = 60 %), `bank_min_by_staff`; Trigger `private.week_bank_min_guard` (Kunde kann gesperrte Grenze nicht ändern, Kennzeichen nur per RPC), RPC `set_client_bank_min` (Recht `nutrition.manage`)
- `BankMinField` (Umschalter Prozent/kcal) in den Wochenkonto-Einstellungen und Karte „Wochenkonto: Untergrenze je Tag“ in `/app/kunden/[id]/ernaehrungsziele` (festlegen und sperren / freigeben); `bankDayMin`, `convertBankMin`, `typedOver` in `src/lib/nutrition/smart.ts`

### Geändert
- Tagesfelder: Textfelder mit Ziffernblock, Antippen markiert, erste Eingabe ersetzt den alten Wert; Hinweis, wenn auf ±1.500 kcal begrenzt
## [Unreleased] – Wochenkonto: Kalorien je Tag mit Vorschlagswerten (2026-12-19)

### Geändert
- Wochenkonto-Einstellungen (`week-bank-settings.tsx`): Felder „Kalorien je Tag“ zeigen die Vorschlagswerte aus dem Tagesziel; geänderte Tage werden festgelegt (gold, Abweichung darunter), die automatischen Tage gleichen live aus; „Auf Vorschlag zurücksetzen“; Prüfung „mindestens ein Tag automatisch“ und kein Tag unter 60 % des Tagesziels. Ohne Tagesziel wird die Abweichung je Tag eingetragen.
- Migration `20261219000100_week_bank_day_targets.sql`: `bank_boost` = Abweichung je Wochentag −1500…1500, `NULL` = automatisch (bisherige `0` → `NULL`); `bankBase`/`bankAdj`/`bankBoosted` in `src/lib/nutrition/smart.ts`, `weekBank` rechnet mit Minus-Tagen und festgelegten 0-Tagen
## [Unreleased] – Etikett-Scan, Rezept per Link, Protein-Preis, Essen rund ums Training (2026-12-19)

### Neu
- Etikett scannen `/kunde/ernaehrung/etikett`: Texterkennung mit tesseract.js komplett im Browser, Worker, Kern und Sprachdaten (deu/eng/tur, tessdata_fast) selbst gehostet unter `public/ocr/`; `parseNutritionLabel` (`src/lib/nutrition/label-ocr.ts`, typische OCR-Verwechslungen wie „llg“ und „0,29“), Speichern als eigenes Lebensmittel (`saveLabelFoodAction`)
- Rezept per Link `/kunde/ernaehrung/rezepte` (+ `/[id]`): `fetchPublicHtml` (`src/server/safe-fetch.ts`: nur https, SSRF-Prüfung vor jedem Sprung, max. 3 Weiterleitungen, 8 s, 3 MB, nur HTML), schema.org-JSON-LD über `recipeFromHtml`; Nährwerte der Quelle werden nicht übernommen, sondern aus der Grunddatenbank geschätzt (`parseIngredientLine`, `estimatePerServing`), Rechte-Bestätigung; Portionen ins Tagebuch
- Protein-Preis `/kunde/ernaehrung/protein-preis` (`client_food_prices`, € je 20 g Eiweiß, Vorschläge aus der Einkaufsliste)
- Essen rund ums Training `/kunde/ernaehrung/rund-ums-training` aus `training_schedules` (`trainingWindow`), Hinweiskarte im Tagebuch an Trainingstagen
- Migration `20261218002200_nutrition_s2.sql` (`client_imported_recipes`, `client_food_prices`, Obergrenzen 100/60), RLS-Tests `tests/rls/nutrition-s2.test.ts`, Hilfe-Artikel `etikett-scannen`, `rezept-per-link`, `protein-preis`, `essen-rund-ums-training`, Video `self-nutriLabel`
## [Unreleased] – Angemeldete Geräte, Hinweis-Mail bei neuem Gerät, Fortschritt mit Familie teilen (2026-12-19)

### Neu
- Migration `20261218002400_devices_family_share.sql`: `user_devices` (je Supabase-Sitzung: Browser, System, Geräteart, erste/letzte Aktivität, keine IP), RPCs `touch_device` (prüft `auth.sessions`, markiert frische Anmeldungen ab dem zweiten Gerät für die Hinweis-Mail), `my_devices`, `revoke_device`, `revoke_other_devices` (löschen die eigene Sitzung in `auth.sessions`), `claim_device_alerts` (nur Service-Rolle)
- Proxy erfasst das Gerät höchstens alle 15 Minuten (Cookie `cw_dev`), meldet den Browser ab, wenn seine Sitzung anderswo beendet wurde; Gerätebeschreibung aus dem User-Agent (`src/lib/security/device-label.ts`)
- Job-Schritt `deviceAlerts`: Hinweis-Mail (generischer Betreff, Zeitpunkt + Gerät, Link `/sicherheit#geraete`)
- Karte „Angemeldete Geräte“ in `/app/einstellungen`, `/kunde/einstellungen` und `/sicherheit`
- Familien-Link: `progress_share_links` (nur Hash, Auswahl der Kennzahlen, Ablauf 7/30/90/365 Tage oder ohne, max. 5 aktiv, Coach sieht sie nicht), RPCs `create_progress_share`, `revoke_progress_share`, anonym `public_progress_share` (Trainings je Woche 12 Wochen, Wochenserie, Gewichtsveränderung, Aktivitäten); Seiten `/kunde/fortschritt/familie` und öffentlich `/familie/[token]` (noindex, no-store, no-referrer)
- RLS-Tests `tests/rls/devices-family.test.ts`, Unit-Test Gerätebeschreibung, Hilfe-Artikel `angemeldete-geraete`, `angemeldete-geraete-coach`, `fortschritt-mit-familie`, Video `self-familyDevices`
## [Unreleased] – Sammel-Planwechsel, Zufriedenheits-Puls, Bewertungs-Anfrage beim Meilenstein (2026-12-19)

### Neu
- Sammel-Planwechsel `/app/training/sammelwechsel` (`?art=ernaehrung` für Ernährungspläne): laufende Zuweisungen gruppiert nach Ursprungsplan (individuelle Kopien über `derived_from`), Kunden abwählbar, Zielplan muss veröffentlicht und nicht kundenspezifisch sein; alte Zuweisung endet am Vortag (bzw. wird bei späterem Start storniert), neue ab Starttag (`bulkPlanChangeAction`, max. 200 Kunden, Protokoll je Kunde)
- Reiter „Puls & Bewertungen“ unter Kundenbindung: Einstellungen (`coach_feedback_settings`), Puls-Kennzahlen 90 Tage (Durchschnitt, Antwortquote, 9–10/7–8/0–6), letzte Antworten, gestellte Bewertungs-Anfragen (`review_milestone_log`)
- Zufriedenheits-Puls (`client_pulses`, Antwort nur über `answer_pulse`/`skip_pulse`), Karte auf der Kunden-Startseite, Hinweis an zuständige Coaches bei ≤ 6
- Job-Schritt `coachFeedback` (`process_coach_feedback`): Meilensteine Ziel erreicht, 50 Trainings, 12 Wochen, 6 Monate → `request_testimonial_core`; Puls ab 14 Tagen Betreuung alle 4–26 Wochen
- Migration `20261218002300_coach_s3.sql`, RLS-Tests `tests/rls/coach-s3.test.ts`, Hilfe-Artikel `sammel-planwechsel`, `bewertungs-anfrage-meilenstein`, `zufriedenheits-puls`, Video `coach-coachFeedback`

## [Unreleased] – Training ohne Netz, Deload, Trainingszeiten im Kalender, Serien-Joker (2026-12-19)

### Neu
- Training ohne Netz: `packOfflinePlanAction` packt die Planwoche (Tracker-Vorlagen via `src/lib/workout/day-template.ts`, letzte Leistungen, Rekorde) in IndexedDB `cw-offline-plan`; Seite `/offline/training` (ohne Nutzerdaten im HTML) zeigt Tage und laufende Trainings, Tracker mit `paths`-Prop; Service Worker speichert die Seite samt Build-Dateien auf Anfrage (`CACHE_OFFLINE_TRAINER`), Navigations-Fallback für `/kunde/training*`, nach Updates automatisch neu
- Deload-Vorschlag (`src/lib/workout/deload.ts`, `training_deloads`): Karte auf `/kunde/training` aus 8 Wochen Training (Wochen am Stück, RPE, RPE-Anstieg, Volumensprung), roten Tagen der Erholungsampel und Abstand zur letzten Entlastung; aktiv 7 Tage −10 % und ein Satz weniger, „Nicht jetzt“ = 14 Tage Ruhe
- Trainingszeiten `/kunde/training/zeiten` (`training_schedules`) im Kalender-Abo (`calendar_feed_training`, 8 Wochen im Voraus, nur Zeit/Dauer/Planname)
- Serien-Joker (`streak_jokers`, Trigger: nur Gewohnheiten mit Serie, letzte 3 Tage, max. 2 je Monat), `streak()` berücksichtigt Joker, auch in der Coach-Ansicht
- Migration `20261218002100_training_s1.sql`, RLS-Tests `tests/rls/training-s1.test.ts`, Unit-Tests (Deload, Joker, Kalender, Service Worker parsebar), Hilfe-Artikel `training-ohne-netz`, `deload-woche`, `trainingszeiten-kalender`, `serien-joker`

## [Unreleased] – Monats-Newsletter, Geräte-Wechsel per QR-Code (2026-12-18)

### Neu
- Migration `20261218002000_newsletter_device_switch.sql`: `newsletter_settings` (Opt-out + Abmelde-Token, nur über RPCs), `newsletter_issues` (ein Versand je Monat), `device_login_requests` (Code, Hash des Geheimnisses, 3 Minuten, einmalig); RPCs `my_newsletter`, `set_my_newsletter`, `newsletter_unsubscribe/resubscribe` (anon), `claim_newsletter_issue` (Service-Rolle), `admin_newsletter_stats`, `device_login_start/claim` (Service-Rolle), `device_login_peek/decide`
- Job-Schritt `newsletter`: am 1. ab 9 Uhr (Berlin, Nachholfenster bis zum 7.) Neuerungen des Vormonats aus `src/content/changelog.ts` an Coaches und Selbst-Tracker, gestaffelt im E-Mail-Ausgang, `List-Unsubscribe` + One-Click-POST `/api/newsletter/abmelden`; erste Ausgabe Dezember 2026
- `/login/qr` (neues Gerät zeigt QR + Code, Geheimnis im httpOnly-Cookie), `/verbinden?c=` (angemeldetes Gerät bestätigt), Anmeldung danach über `/auth/passkey` (Sperre/2FA-Prüfung), Einstellungskarten „Auf neuem Gerät anmelden“ und „Monats-Newsletter“, `/newsletter/abmelden`, `/admin/newsletter`
- RLS-Tests `tests/rls/newsletter-device.test.ts`, Hilfe-Artikel `geraet-wechseln`, `geraet-wechseln-coach`, `monats-newsletter`, `monats-newsletter-app`, `newsletter-verwalten`, Video `self-deviceSwitch`

## [Unreleased] – Warteliste, Kunden werben Kunden, Erfolgs-Galerie (2026-12-18)

### Neu
- Migration `20261218001900_coach_growth.sql`: `coach_sites.waitlist_enabled/waitlist_note/show_success_gallery`, Tabelle `client_referral_programs`, `leads.reward_given_at`, `client_social_consents.allow_website`; RPCs `submit_site_waitlist` (Status `waitlist`), `submit_site_contact` mit `p_ref`, `my_client_referral`, `public_site_extras`, `success_gallery_preview`; `grant_social_consent` mit `p_website`
- `/app/warteliste`, `/app/kunden-werben` (crm), `/kunde/weiterempfehlen` + Hinweis auf der Startseite, Warteliste und Erfolgs-Galerie auf `/coach/<slug>` (`?ref=` wird an Formulare übergeben)
- RLS-Tests `tests/rls/coach-growth.test.ts`, Hilfe-Artikel `warteliste`, `kunden-werben-kunden`, `erfolgs-galerie`, `weiterempfehlen`, Video `coach-siteGrowth`, Demo-Daten `scripts/help/coach-growth-demo.mjs`

## [Unreleased] – Check-in-Schnellmodus, Kunden-Vergleich, Tipp-Karten (2026-12-18)

### Neu
- `/app/check-ins/schnell`: Schnellmodus mit Tastaturkürzeln (J/K, R, E, F, O, P, 1–9, Strg+Enter, ?), Textbausteine je Gerät (`cw-quick-replies`), Server Action `quickCheckinAction`
- `/app/kunden/vergleich`: bis zu 4 Kunden nebeneinander (`src/lib/client-compare.ts`, Daten aus `client_churn_signals` + Gewicht 12 Wochen), Mehrfachauswahl „Ausgewählte vergleichen“ in der Kundenliste, auf dem Handy Karten statt Tabelle
- `/app/tipp-karten` + `/app/tipp-karten/bild`: Tipp-Karten (Tipp, Mythos/Fakt, Liste, Zitat) als PNG 1080×1350 oder 1080×1920 mit Logo, Akzentfarbe und Website-Link, nichts gespeichert
- i18n-Namensraum `coachExtra`, Hilfe-Artikel `check-in-schnellmodus`, `kunden-vergleich`, `tipp-karten`, Video `coach-coachSpeed`; keine Migration

## [Unreleased] – Produkt-Duell, Koffein-Uhr, Protein-Verteilung (2026-12-18)

### Neu
- Produkt-Duell `/kunde/ernaehrung/duell`: zwei Produkte per Barcode-Scanner, Suche oder Link (`?a=&b=` ID oder Barcode) gegen die Restmakros des Tages, Gewinner ins Tagebuch (`productDuel` in `src/lib/nutrition/r2.ts`)
- Koffein-Uhr `/kunde/ernaehrung/koffein` (`caffeine_logs`, max. 30 in 24 h): Spiegel jetzt und zur Schlafenszeit, späteste Tasse, Tageskurve, EFSA-Grenzen 400/200 mg; Schlafenszeit und Halbwertszeit im Gerät (localStorage `cw-caffeine`)
- Protein-Verteilung `/kunde/ernaehrung/protein`: Eiweiß je Mahlzeit heute und 7-Tage-Schnitt gegen 0,4 g/kg je Mahlzeit, Mengen-Tipps aus häufigen Lebensmitteln
- Links in den Ernährungs-Werkzeugen, Migration `20261218001800_caffeine.sql`, RLS-Tests `tests/rls/caffeine.test.ts`, Unit-Tests `src/lib/nutrition/r2.test.ts`, Hilfe-Artikel `produkt-duell`, `koffein-und-protein`

## [Unreleased] – Aufwärm-Rechner, Geräte-Gedächtnis, Belohnungen, Gym-Karte (2026-12-18)

### Neu
- Training: Knopf „Aufwärmen“ bei Übungen mit Gewicht (`src/lib/workout/warmup.ts`, Rampe 40–90 %, Stangenwahl), übernimmt offene Aufwärmsätze in den Tracker
- Geräte-Gedächtnis (`machine_settings`): Einstellung je Übung und Studio direkt im Tracker, Übersicht `/kunde/training/geraete`
- Eigene Belohnungen (`client_rewards`): `/kunde/belohnungen`, Fortschritt aus Trainings, Minuten, Lauf-km, Check-ins (`src/lib/rewards.ts`), max. 10 offene
- Gym-Karte `/kunde/training/karte`: Trainingstag (oder letzte Trainings ohne Plan) druckbar und als Sperrbildschirm-PNG mit QR-Code (im Browser erzeugt)
- Migration `20261218001700_gym_tools.sql`, RLS-Tests `tests/rls/gym-tools.test.ts`, Unit-Tests, Hilfe-Artikel `aufwaermen-und-geraete`, `gym-karte`, `eigene-belohnungen`

## [Unreleased] – Admin-Wachstum: gezielte Banner, Wunschliste, Rückgewinnung, Partner-Bereich, A/B-Tests (2026-12-18)

### Neu
- Gezielte Banner (`system_banners`, RPC `my_banners`): Zielgruppe Coach/Klient/Selbst-Tracker und Tarife, Enddatum; Verwaltung in `/admin/system`, Anzeige in `/app` und `/kunde` (wegklickbar, localStorage `cw-banners-hidden`)
- Wunschliste `/app/wuensche` + `/kunde/wuensche` (`feature_wishes`, `feature_wish_votes`, RPC `toggle_wish_vote`, max. 5 pro Tag, sichtbar erst nach Freigabe), Prüfung in `/admin/wuensche`
- Rückgewinnung `/admin/rueckgewinnung` (RPCs `admin_winback_list`, `admin_queue_winback`, `winback_mails`, max. eine Mail je Konto in 90 Tagen, optional mit Gutschein, Mail `emails.winback.*`)
- Partner-Bereich `/app/partner` + `/kunde/partner` (RPC `affiliate_overview`, Menüpunkt nur mit zugeordnetem Code), Verwaltung `/admin/partner` (`promo_codes.partner_user_id/commission_pct`, `partner_payouts`, RPCs `admin_partner_overview`, `admin_set_code_partner`, `admin_record_partner_payout`)
- A/B-Test der Startseiten-Überschrift (`ab_experiments`, `ab_stats`, RPCs `active_ab_experiment`, `ab_track`, Route `/api/ab`, ohne Cookie), Auswertung mit Zwei-Stichproben-Test in `/admin/ab-tests`
- Migration `20261218001600_admin_growth.sql`, Unit-Tests `src/lib/admin-growth/admin-growth.test.ts`, RLS-Tests `tests/rls/admin-growth.test.ts`, Hilfe-Artikel `wunschliste`, `wuensche-und-ideen`, `partner-bereich`, `partner-bereich-app`, `gezielte-banner`, `wuensche-pruefen`, `rueckgewinnung`, `partner-verwalten`, `ab-tests`

## [Unreleased] – Admin-Betrieb: Systemwächter, Status-Verlauf, Datenschutz-Fristen, Steuer-Export, Coach-Gesundheit, Funktions-Pfade, Tarif-Ansicht (2026-12-18)

### Neu
- Systemwächter (`src/server/system-watch.ts`, Jobschritt `systemWatch`): prüft Datenbank, Anmeldung, Systemjob, E-Mail-Versand, Automatisierungen, Fehlerrate; Störungen in `system_incidents`, E-Mail an Super-Admins bei Beginn/Ende; Karte in `/admin/system`
- `/status`: Verlauf der letzten 90 Tage (öffentliche RPC `public_status_history`, nur Datenbank/Anmeldung, ohne Details)
- Datenschutz-Fristen: Frist-Badge in `/admin/datenschutz` und `/app/datenschutz`, Erinnerungen 7/2 Tage vorher und bei Überschreitung (`privacy_deadline_notices`, Jobschritt `privacyDeadlines`)
- Steuer-Export `/admin/umsatz/steuer-export?zeitraum=YYYY-MM|YYYY` (CSV, Semikolon, BOM, Formel-Schutz; RPC `admin_tax_export`)
- `/admin/coach-gesundheit` (RPC `admin_coach_health`, Bewertung in `src/lib/admin-ops/coach-health.ts`), `/admin/funktions-pfade` (RPC `admin_feature_paths`), `/admin/tarif-ansicht` (Menü je Tarif oder Organisation, RPC `admin_org_view`, keine Anmeldung als anderer Nutzer)
- Migration `20261218001500_admin_ops.sql`, Unit-Tests `src/lib/admin-ops/admin-ops.test.ts`, RLS-Tests `tests/rls/admin-ops.test.ts`, Hilfe-Artikel `systemwaechter`, `steuer-export`, `coach-gesundheit`, `funktions-pfade`, `tarif-ansicht`

## [Unreleased] – Coach-Werkzeuge: Heute-Liste, Fragen-Kiste, Klienten-Gedächtnis, Antwortzeit, Plan-Änderungen, Plan-Warnungen, Abschluss-Bericht, Paketpreis-Rechner, Kalender-Abo (2026-12-18)

### Neu
- Dashboard-Kachel „Heute-Liste“ (`todayList`, `src/server/today-list.ts`): Check-ins prüfen/überfällig, hohes Abbruch-Risiko, offene Fragen, Geburtstage, Gedächtnis-Erinnerungen mit Zeitschätzung
- `/kunde/fragen` + Panel „Fragen-Kiste“ in der Kundenakte (`client_questions`, max. 30 offen, Benachrichtigung `questions.new` ohne Fragetext), Agenda-Daten (Trainings 14 Tage, Gewicht, kcal, letzter Check-in)
- „Klienten-Gedächtnis“ (`client_memories`, nur Team, max. 50, Erinnerungsdatum), Anzeige im Coach-Chat
- Antwortzeit-Versprechen (`messaging_settings.reply_promise_hours`, RPC `reply_promise`), Hinweis im Kunden-Chat, Ampel in `/app/nachrichten`
- `/kunde/training/aenderungen`: Vergleich der letzten zwei veröffentlichten Planversionen mit Notiz, Hinweis auf der Trainingsseite
- Plan-Warnungen im Plan-Editor (Beschwerden aus `body_limits`, Trainingsort aus der Anamnese)
- `/app/kunden/[id]/abschluss`: Abschluss-Bericht mit Erhaltungsplan (Druck/PDF, keine Speicherung)
- `/app/coach-einblicke/paketrechner`: Paketpreis-Rechner mit echter Betreuungszeit der letzten 30 Tage
- Kalender-Abo: `/api/kalender-abo/<token>.ics` (Migration `20261218001400_calendar_feed.sql`, nur Hash gespeichert, Karte in `/app/kalender` und `/kunde/kalender`)
- Migrationen `20261218001300_coach_tools.sql`, `20261218001400_calendar_feed.sql`, RLS-Tests `tests/rls/coach-tools.test.ts`, Unit-Tests `src/lib/coach-tools/*.test.ts`, Hilfe-Artikel `heute-liste`, `fragen-kiste-und-gedaechtnis`, `antwortzeit-versprechen`, `plan-warnungen-und-aenderungen`, `abschluss-bericht`, `kalender-abo`, `paketpreis-rechner`, `fragen-an-den-coach`

## [Unreleased] – Gemeinsam: Wochen-Liga, Trainingspartner, Coach-Matching-Quiz (2026-12-18)

### Neu
- `/kunde/liga` (Kunden und Selbst-Tracker): Wochen-Liga mit 5 Stufen (Bronze bis Diamant), Gruppen bis 30, Spitzname statt Name; Punkte aus Training, Aktivitäten, Ernährungstagen, Gewohnheiten und Check-ins (`private.league_points`); montags Wertung per Job-Schritt `leagues` (`process_leagues`, idempotent über `league_weeks`), Benachrichtigung; Kunden eines Coaches spielen unter sich, Selbst-Tracker in einer offenen Liga
- `/kunde/trainingspartner` (nur Selbst-Tracker): Verbindung per Einmal-Code (max. 3 Partner), Partner sieht Kurzname, Einheiten, laufende Einheit mit letzten Sätzen (`partner_overview`), Anfeuern als Benachrichtigung (max. 1 je 10 Min.), jeder kann beenden
- `/kunde/coach-finden/quiz`: Coach-Matching-Quiz im Browser (`src/lib/together/coach-match.ts`), neues optionales Feld „Preis ab“ im Steckbrief (`coach_listings.price_from`)
- Migration `20261218001200_together.sql`, RLS-Tests `tests/rls/together.test.ts`, Unit-Tests `src/lib/together/*.test.ts`, Hilfe-Artikel `wochen-liga`, `trainingspartner`, `coach-matching-quiz`

## [Unreleased] – Haltungs-Check, Fortschritts-Zeitraffer, App-Sperre, Schwangerschafts-Modus (2026-12-18)

### Neu
- `/kunde/alltag/haltung`: Haltungs-Check per Kamera (MediaPipe im Browser, vorne: Schulter-/Beckenstand, Kopf seitlich; seitlich: Kopf und Schulter vor dem Lot), Haltungswert, Übungen, Verlauf; nur Messwerte in `posture_checks` (max. 200, Coach liest mit); Logik `src/lib/everyday/posture.ts`
- `/kunde/fortschritt/zeitraffer`: Zeitraffer-Video aus Fortschrittsfotos (Canvas + MediaRecorder, nichts wird hochgeladen), ab Plus bei Selbst-Trackern
- App-Sperre (`src/components/security/app-lock.tsx`): Sichtschutz je Gerät nach 0/1/5/15 Minuten, Entsperren per Passkey desselben Kontos; Einstellung unter `/kunde/einstellungen#app-sperre`
- `/kunde/schwangerschaft` hinter Schalter `module.pregnancy` (Standard aus, Datenschutzprüfung nötig): SSW, Trimester, Trainingshinweise, Warnzeichen, Kalorien-Mehrbedarf (DGE); Hinweis auf der Trainingsseite; nur die Person selbst (`pregnancy_profiles`)
- Migration `20261218001100_everyday_more.sql`, RLS-Tests `tests/rls/everyday-more.test.ts`, Unit-Tests für Haltung, Schwangerschaft, Zeitraffer, App-Sperre; Hilfe-Artikel `haltungs-check`, `fortschritts-zeitraffer`, `app-sperre`

## [Unreleased] – Alltag: Schlaf-Coach, Atmen, Bewegungs-Snacks, Selbstversuch, große Ansicht (2026-12-18)

### Neu
- `/kunde/alltag` (Kunden und Selbst-Tracker, Menügruppe Gesundheit): Schlaf-Coach aus Tagesform und Erholung (14 Nächte, regelbasierte Tipps), Atemübungen (Box, 4-7-8, Doppel-Einatmen), Bewegungs-Snacks (8 Übungen, Erinnerung per Job-Schritt `moveSnacks`, Einstellungen in `move_snack_settings`), große Ansicht (Cookie `cw_size`, `data-size="large"`)
- `/kunde/alltag/selbstversuch` (M1): Selbstversuch 7–28 Tage mit Vorher-/Versuch-Vergleich, 9 Messgrößen; Logik in `src/lib/everyday/everyday.ts`
- Migration `20261218001000_everyday.sql` (`move_snack_settings`, `self_experiments` max. 20), RLS-Tests `tests/rls/everyday.test.ts`, Unit-Tests `src/lib/everyday/everyday.test.ts`, Hilfe-Artikel `alltag` und `selbstversuch`

## [Unreleased] – Ernährungs-Werkzeuge: Restmakro-Puzzle, Tauschliste, Vorrat, Kochmodus, Heißhunger-SOS (2026-12-18)

### Neu
- `/kunde/ernaehrung/werkzeuge` (Kunden und Selbst-Tracker mit Ernährung, Karte im Tagebuch + Werkzeug-Knopf): Restmakro-Puzzle M3 (1–2 häufige Lebensmittel der letzten 60 Tage + Favoriten, 10-g-Raster, „Ins Tagebuch“), Tauschliste M4 (ähnliches Makro-Profil, gleiche kcal); Logik `src/lib/nutrition/tools.ts`
- `/kunde/ernaehrung/vorrat`: Vorrats-Inventar mit Haltbarkeit (max. 200), Hinweis „im Vorrat“ auf der Einkaufsliste
- `/kunde/ernaehrung/rezept/[id]`: Kochmodus mit Familien-Portionen (Kinder 0,6, im Gerät gespeichert), Schritten aus der Zubereitung, Vorlesen (Web Speech API) und Wake Lock; Links im Tagebuch (Plan + Einträge mit Rezept)
- `/kunde/ernaehrung/heisshunger`: Heißhunger-SOS M9 (5-Minuten-Ablauf, Stärke vorher/nachher, Ausgang), Muster ab 3 Einträgen, Alternativen aus dem Puzzle
- Migration `20261218000900_nutrition_tools.sql` (`pantry_items`, `craving_logs`), RLS-Tests `tests/rls/nutrition-tools.test.ts`, Unit-Tests `src/lib/nutrition/tools.test.ts`, Hilfe-Artikel `ernaehrungs-werkzeuge` und `kochmodus-und-heisshunger`

## [Unreleased] – Trainings-Kompass, Tagesform-Autopilot, Mobility, Rennen-Rechner (2026-12-18)

### Neu
- `/kunde/training/kompass` (Kunden und Selbst-Tracker, Menügruppe Gesundheit, Knopf „Kompass“ auf der Trainingsseite): Muskel-Balance (M5, 4 Wochen, ab 20 Sätzen), Muskelkater-Karte mit Lernliste (M6), beste Trainingszeit (M8, 6 Monate), Reha-Modus mit Beschwerde-Bereichen; Logik in `src/lib/compass/training.ts`
- Tagesform-Autopilot (M2) im Tracker: erster Arbeitssatz gegen letztes Mal (e1RM), ab ±3 % Vorschlag für die restlichen Sätze (max. ±10 %, 1,25-kg-Schritte)
- Kraft-Prognose (M7) unter Rekorde: Ziel je Übung, lineare Regression über 12 Wochen
- Hinweise im Training bei Übungen, die Beschwerde-Bereiche oder heute schmerzende Muskeln belasten; Warnung auf der Trainingsseite; Coach sieht Bereiche in der Trainingsanalyse
- `/kunde/training/mobility` (5 geführte Routinen mit Timer) und `/kunde/training/rennen` (Zwischenzeiten für 8 × 1 km + 8 Stationen)
- Migration `20261218000800_training_compass.sql` (`soreness_logs`, `strength_targets` max. 20, `body_limits`), RLS-Tests `tests/rls/training-compass.test.ts`, Unit-Tests `src/lib/compass/compass.test.ts`, Hilfe-Artikel `trainings-kompass` und `mobility-und-rennen`

## [Unreleased] – Funktions-Entdecker N20 (2026-12-18)

### Neu
- Karte „Schon entdeckt?“ auf `/kunde` und `/app`: eine im Tarif enthaltene, noch nie genutzte Funktion mit einem Satz Nutzen (Texte aus `marketing.featuresSelf`/`marketing.features`), Rotation je Tag, „Kenne ich schon“ per localStorage (`src/lib/discovery.ts`, `src/server/discovery.ts`). Keine Migration; global abschaltbar über den Schalter `module.discovery` (anlegen und aus lassen)
## [Unreleased] – Coach: Einblicke, Zielvertrag, Ergebnis-Siegel, Check-in-Vorschau (2026-12-18)

### Neu
- `/app/coach-einblicke` (Menügruppe Auswertung, `progress.view`): Kapazitäts-Planer (Check-ins/Nachrichten der letzten 4 Wochen, Annahmen in localStorage `cw-capacity`) und Plan-Wirksamkeit je Trainings-Vorlage (`src/lib/coach-insights.ts`, `src/server/coach-insights.ts`, Unit-Tests)
- Kundenakte: Klienten-Zwillinge (ähnlicher Start, Ergebnis der ersten 12 Wochen), Kleidungs-Ziele des Kunden, Zielvertrag-Link
- Zielvertrag (`/app/kunden/[id]/zielvertrag`, `/kunde/zielvertrag`, Startseiten-Hinweis): Meilensteine aus Messwerten (`src/lib/goal-contract.ts`), Bestätigung per RPC `sign_goal_contract`, danach Inhalt fest
- Ergebnis-Siegel auf der Coach-Website (`coach_sites.show_results_seal`, RPC `public_results_seal`/`results_seal_preview`, nur Aggregat ab 5 Kunden bzw. 20 Check-ins)
- Check-in-Vorschau: Wochenbilanz im Check-in-Formular mit „In Notiz übernehmen“ (`src/lib/insights/week-summary.ts`)
- Migration `20261218000600_goal_contract_results_seal.sql`; RLS-Tests `tests/rls/goal-contract.test.ts`; Hilfe-Artikel `coach-einblicke`, `zielvertrag-und-siegel`

## [Unreleased] – Gewohnheiten: Wenn-Dann-Pläne und Ketten (2026-12-18)

### Neu
- `/kunde/gewohnheiten`: Wenn-Dann-Plan je Gewohnheit (Auslöser-Text) und Ketten („nach Gewohnheit X“) mit Karte „Deine Gewohnheits-Ketten“ und „Als Nächstes“ (`src/lib/habit-chains.ts` mit Unit-Tests)
- Migration `20261218000500_habit_plans.sql`: `habit_plans` (Kunde schreibt, Coach liest), Trigger gegen Kreise und fremde Gewohnheiten; RLS-Tests `tests/rls/habit-plans.test.ts`; Datenexport ergänzt
- Hilfe-Artikel `wenn-dann-plaene`

## [Unreleased] – Wochenkonto 2.0, Makros in Prozent (2026-12-18)

### Neu
- Wochenkonto-Optionen (Migration `20261218000700_week_bank_options.sql`: `client_nutrition_settings.week_start`, `bank_mode`, `bank_boost`, `bank_protein_fixed`): Starttag, Verteilung bevorzugt auf Trainingstage (Überlauf über 125 % geht an die übrigen Tage), Extra-kcal je Wochentag (übrige Tage gleichen aus), fixes Protein (`flexMacros`)
- Tagebuch: Schalter Tag/Woche im Tageskopf (Wochenziel − bisher = übrig, Wochenmakros), Wochenleiste ab gewähltem Starttag
- Tagesziele: Makros umschaltbar Gramm/Prozent (gespeichert in Gramm), auch in der Kundenakte
## [Unreleased] – Einblicke: Zusammenhänge, Plateau-Detektiv, Kleidungs-Ziel, Zeitkapsel (2026-12-18)

### Neu
- `/kunde/einblicke` (Menügruppe Gesundheit, Kunden und Selbst-Tracker): persönliche Zusammenhänge aus 60 Tagen (`findPatterns`, je Gruppe ≥ 4 Tage) und Plateau-Detektiv (`detectPlateau`: ≥ 4 Wiegungen über ≥ 14 Tage, |Steigung| < 0,15 kg/Woche; `plateauCauses` vergleicht mit den 4 Wochen davor) in `src/lib/insights/patterns.ts`, Daten aus `src/server/insights.ts`
- Kleidungs-Ziel und Zeitkapsel (Migration `20261218000400_time_capsule_clothing_goal.sql`: `clothing_goals` – Kunde schreibt, Coach liest; `time_capsules` – nur der Kunde selbst, Öffnen erst ab `open_on`, 7–366 Tage); Startseiten-Hinweis bei fälliger Kapsel; Datenexport ergänzt
- RLS-Tests `tests/rls/insights.test.ts`, Hilfe-Artikel `einblicke`

## [Unreleased] – Ernährung: Wochenkonto, Augenmaß, Tracking-Pause (2026-12-18)

### Neu
- Wochen-Kalorienkonto unter dem Tagebuch (`weekBank` in `src/lib/nutrition/smart.ts`): Budget Tagesziel × 7, Kontostand aus abgeschlossenen erfassten Tagen, Vorschlag je Resttag (80–125 % des Tagesziels)
- Augenmaß-Training: Kalorien im Portionsdialog verdeckt bis zur eigenen Schätzung, Verlauf und Treffer nur im Browser (localStorage)
- Tracking-Pause mit Regel (Migration `20261218000300_tracking_pause.sql`: `client_nutrition_settings.pause_from/pause_until/pause_mode`, max. 42 Tage); Hinweis im Tagebuch und für den Coach unter Ernährungsziele
- Hilfe-Artikel `ernaehrung-wochenkonto-augenmass-pause`

## [Unreleased] – Trainings-Modi (2026-12-18)

### Neu
- `/kunde/training`: „Weitere Startoptionen“ mit 15-Minuten-Version (`kurz=1`: 3 Übungen, 2 Arbeitssätze, ohne Aufwärmen, Pause ≤ 60 s) und Reise-Modus (`geraete=…`: fehlende Geräte → Bibliotheksübung gleicher Hauptmuskel, `pickTravelSwap`)
- Comeback-Plan nach ≥ 14 Tagen Pause (`comeback=1`, Stufen −30/−20/−20/−10/−10 %, serverseitig aus der Trainingshistorie berechnet)
- Tracker: „Gegen mein früheres Ich“ – Vergleich mit dem letzten Training je Übung vor 4/8/12 Wochen, Zähler besser/gleich/schwächer + Volumen (`src/lib/workout/modes.ts`)
- Hilfe-Artikel `trainings-modi`; keine Migration

## [Unreleased] – Ernährungstagebuch im Tagebuch-Stil (2026-12-18)

### Geändert
- `/kunde/ernaehrung`: kompakte Tagesrechnung (Ziel − Bisher = Übrig, Makro-Balken) statt Ring, Mahlzeiten in Tagesreihenfolge mit Zeitfenstern (`DIARY_SLOTS`, `SLOT_WINDOWS`), Wasser als Zeile (±0,25 L), Zeile „Aktivitäten“, Wochen-Balken entfernt (Wochenauswertung bleibt). Zusatzkarten (Vorschlag, Scanner, Fasten) stehen unter dem Tagebuch
- Neues „+“ (FAB) mit Tagebucheintrag: Lebensmittel → Mahlzeit wählen (Vorauswahl nach Uhrzeit), Aktivität, Wasser, Gewicht
- Zukünftige Tage (bis 1 Jahr) in der Wochenleiste anwählbar, Hinweis „Tag im Voraus planen“
- Mahlzeiten `snack_2`, `snack_3` (Migration `20261218000200_meal_slots_snacks.sql`, Enum-Werte); `snack` heißt jetzt „Snack 1“

## [Unreleased] – Gruppiertes Menü in der Kunden-App (2026-12-18)

### Geändert
- Kunden-App (Klienten und Selbst-Tracker): Menü in aufklappbare Gruppen (`clientNavGroups`: myCoaching, health, motivation, account) wie im Coach-Portal, „?“-Kurzerklärungen (`navMenu.clientHelp.*`), Gruppen-/Punkt-Reihenfolge unter `/kunde/einstellungen` (Spalte `profiles.client_nav_order`, Migration `20261218000100_client_nav_order.sql`, Gruppen als Platzhalter `/kunde/menue-gruppe/<gruppe>`). Menülogik aus dem Layout nach `src/server/client-nav.ts`
- Hilfe-Artikel `app-menue` (de/en/tr)

## [Unreleased] – Chat: Eingabezeile über der iPhone-Tastatur (2026-12-18)

### Behoben
- `ChatFrame` richtet sich direkt am `visualViewport` aus (oben/Höhe statt `bottom` aus `window.innerHeight`). iOS Safari meldet `innerHeight` bereits verkleinert, dadurch lag die Eingabezeile bei offener Tastatur dahinter. Verlauf bleibt unten, wenn er unten stand

## [Unreleased] – Einheitliche Vorschau in Generatoren (2026-12-18)

### Geändert
- Wochen-Video, Jahresrückblick, Fortschrittskarte und Erfolgspost: Vorschau steht oben, Einstellungen darunter (mobil); am Desktop Vorschau rechts und `lg:sticky`. Hilfe-Screenshots (fortschritt-teilen, jahresrueckblick, erfolgspost) und PDFs neu erzeugt

## [Unreleased] – Chat-Eingabezeile bleibt stehen, keine wischbaren Reiterleisten (2026-12-18)

### Behoben
- Chat (Coach und Kunden): Die Seite war höher als der Bildschirm (Hinweisbanner, Kopfleiste mit Notch), dadurch scrollte die ganze Seite und die Eingabezeile rutschte weg oder hinterließ unten eine Lücke. Neuer fester Rahmen `ChatFrame` unter der Kopfleiste, nur der Nachrichtenverlauf scrollt; mit offener Tastatur endet der Rahmen über der Tastatur (`visualViewport`)
- Reiterleisten (Training, Check-ins, Berichte, Videos, Trainingsanalyse, Fortschrittswerte, Programm-Reiter im Planer) brechen auf dem Smartphone um statt seitlich zu wischen

## [Unreleased] – Admin-Auswertungen: Umsatz, Trichter, Kosten, Handlungsbedarf (2026-12-17)

### Neu
- Super-Admin `/admin/umsatz`: wiederkehrender Umsatz aus Stripe, bezahlte Rechnungen je Monat, Prognose mit Reglern (Startwerte aus echten Zahlen), Kleinunternehmer-Wächter (§ 19 UStG, 25.000 €/100.000 €, Warnung ab einstellbarem Prozentsatz) und Wochenbericht per E-Mail (montags ab 7 Uhr, Job-Schritt `adminWeeklyReport`)
- `/admin/aufgaben`: Testphasen, die bald enden, und Zahlungsprobleme mit Erinnerungsmail per Klick (höchstens alle 72 h je Organisation)
- `/admin/trichter`: Registriert → aktiv → Test → zahlend nach Herkunft (Empfehlung, Gutschein, UTM-Link, freiwillige Angabe bei der Registrierung)
- `/admin/kosten`: Abo-Umsatz, Stripe-Gebühr und geschätzte KI-Kosten je Organisation, Fixkosten, Marge
- `/admin/nutzung`: Nutzung der Funktionen über alle Organisationen (ohne Inhalte)
- `/admin/gutscheine`: je Code zahlende/gekündigte Abos und Monatsumsatz, Kampagnen-Übersicht
- Registrierung: optionale Frage „Wie hast du von uns erfahren?“, UTM-Parameter werden übernommen (Tabelle `signup_attribution`, nur für Super-Admins lesbar; Migration `20261217030000_admin_insights.sql`); Datenschutzerklärung de/en/tr §5 ergänzt

## [Unreleased] – Übungsinfo in der Übungsauswahl, Scroll-Sperre bei Popups (2026-12-17)

### Neu
- `ExercisePicker` mit optionalem `loadInfo`: Info-Knopf („i“) je Zeile öffnet `ExerciseInfoDialog` (neben dem Auswahl-Dialog gerendert, Auswahl bleibt offen). Kunden-Tracker und eigene Zirkel nutzen `exerciseInfoAction`, Coach-Planer, Live-Training und Übungsalternativen das neue `exerciseInfoForStaffAction` (requireStaff, Zod, RLS)

### Geändert
- Hintergrund scrollt nicht mehr, solange ein modaler Dialog (`dialog:modal`), das mobile Menü oder die Tour offen ist (`html:has(...)` in `globals.css`, `scrollbar-gutter: stable` gegen Springen am Desktop)

## [Unreleased] – Übungsinfo im Training (2026-12-17)

### Neu
- Info-Knopf („i“) an jeder Übung im Trainings-Tracker (Kunden und Selbst-Tracker): Dialog mit Beschreibung, Ausführung und häufigen Fehlern in der Oberflächensprache, geladen per `exerciseInfoAction()` (`src/components/training/exercise-info-dialog.tsx`); Hinweis bei Reha-/Mobilitätsübungen, Fehlermeldung offline
- Hilfe-Center „Training aufzeichnen“ und Funktionsseite (de/en/tr) erwähnen die Übungsinfo; türkische Hilfe-Screenshots mit türkischen Übungs- und Plannamen neu aufgenommen (`scripts/help/training-demo.mjs` lokalisiert die Trainings-Demotexte, `help:shots --locales=`)

## [Unreleased] – Freies Training: Zeit startet erst beim Loslegen (2026-12-17)

### Geändert
- Freies Training (`/kunde/training/session?free=1`): `TrackerState.not_started` (nur lokal); Anzeige 00:00, „Start“-Knopf statt Pause, Hinweis. Zeit startet mit „Start“ oder automatisch beim ersten abgehakten Satz/gestarteten Zirkel (`startClock`, `hasActivity`), `started_at` wird dabei auf jetzt gesetzt
- Bis zum Start bleibt die Session nur in IndexedDB (kein Sync, `pendingSessions` überspringt sie); Verwerfen vor dem Start löscht sie lokal, leere nie gestartete Sessions werden beim nächsten freien Training aufgeräumt
- Tracker-Kopfzeile bricht auf schmalen Bildschirmen um (Titel nicht mehr abgeschnitten)

## [Unreleased] – Übungsbeschreibungen auf Englisch und Türkisch (2026-12-17)

### Geändert
- Neue Spalten `exercises.description_en/_tr`, `instructions_en/_tr`, `common_mistakes_en/_tr` (Migration `20261217020000_exercise_texts_i18n.sql`, erzeugt per `node scripts/build-exercise-texts-i18n.mjs` aus `supabase/seed-data/exercises/{en,tr}/`; das Skript prüft gegen die deutsche Quelle, dass jede der 260 Übungen genau einmal mit gleich vielen Schritten und Fehlern übersetzt ist)
- Übungsdetailseite zeigt Beschreibung, Ausführung und häufige Fehler über `exerciseTexts()` in der Oberflächensprache (Türkisch → Englisch → Deutsch); eigene Übungen bleiben, wie der Coach sie geschrieben hat

## [Unreleased] – Türkische Übungsnamen (2026-12-17)

### Geändert
- Neue Spalte `exercises.name_tr` (Migration `20261217010000_exercise_names_tr.sql`): 260 türkische Namen der Bibliothek aus `scripts/muscle-images/names-tr.json` (dieselben wie auf den Muskelbildern), Volltext-Index um `name_tr` erweitert
- `exerciseName()` zeigt auf Türkisch `name_tr`, sonst `name_en`, sonst `name_de`; neuer Helfer `exerciseSecondaryName()` (Zweitname unter dem Titel); Schnappschüsse in Sätzen werden auch aus türkischen Namen übersetzt
- Übungssuche (Bibliothek, Planeditor, Kunden-Tracker, globale Suche) findet auch türkische Namen; Sortierung auf Türkisch nach `name_tr`; eigene Übungen mit optionalem Feld „Türkischer Name“
- Vorlagen-Vorschau nutzt `exerciseName()` (zeigte auf Türkisch Deutsch)
- Jahresrückblick (Lieblingsübung) und Kundenbericht (Top-Übungen, Rekorde) übersetzen gespeicherte Übungsnamen über `translateSnapshotNames()` (`src/server/exercise-names.ts`); vorher immer Deutsch
- Funktionsvideos: `scripts/videos/record.mjs` setzt Trainings-Demotexte (Planname, Woche, Tage, Einheiten) in die Sprache des Clips; 13 Clips mit Übungen in en und tr neu aufgenommen (vorher deutsche Übungsnamen); Demo-Zirkeltrainings (`scripts/help/circuit-demo.mjs`) speichern den Übungsnamen statt des Slugs

## [Unreleased] – Acht weitere Ratgeber (2026-12-17)

### Neu
- Ratgeber (de/en/tr): Personal Trainer und Online-Coaching, Ernährungscoaching online, Abnehmen ohne Muskelverlust, Muskelaufbau für Anfänger, Fortschritt messen, Kunden motivieren, Datenschutz im Fitness-Coaching (DSGVO-Checkliste, keine Rechtsberatung), Gewohnheiten aufbauen; untereinander und mit Rechnern verlinkt

## [Unreleased] – Fünf neue Ratgeber (2026-12-17)

### Neu
- Ratgeber: Fitness-Coaching-Plattform, Kunden gewinnen als Online-Coach, Preise im Online-Coaching kalkulieren, Makros berechnen, Trainingsplan erstellen (de/en/tr), automatisch in der Sitemap
- Startseite: Abschnitt mit drei Ratgebern; Beschreibung der Startseite für Google nennt jetzt „Coaching-Plattform für Fitness- und Ernährungscoaches“

## [Unreleased] – Check-in per Sprache (2026-12-17)

### Neu
- Kunden sprechen ihren Check-in ein (Spracherkennung des Browsers über den vorhandenen Diktat-Knopf, bevorzugt auf dem Gerät) oder tippen frei; „Antworten ausfüllen lassen“ ordnet die Aussagen per Claude (Sonnet 5.5, Effort low, strukturierte Ausgabe) den Fragen zu und schreibt eine Zusammenfassung mit bis zu 4 Stichpunkten für den Coach
- Werte werden lokal streng gegen den Fragen-Snapshot geprüft (`src/lib/ai/voice-checkin-prompt.ts`: Zahlen im Bereich, Skalen auf Schrittweite, Ja/Nein in de/en/tr, nur vorhandene Optionen); Foto-/Datei-Fragen nie; nicht zuordenbare Punkte landen in der Notiz; vorausgefüllte Fragen tragen „von KI ausgefüllt“, bis der Kunde sie ändert; eingereicht wird nur per Klick des Kunden
- Datenschutz: keine Tonaufnahme an die Plattform; Namen/Kontakte pseudonymisiert; Sätze zu Medikamenten, Substanzen, Diagnosen, Therapien werden vor der Übertragung entfernt (bleiben im Text für den Coach); Text + Zusammenfassung in `checkin_voice_notes`, für das Team erst nach dem Einreichen sichtbar (RLS), vom Kunden löschbar, solange der Check-in bearbeitbar ist
- Coach: Karte „Per Sprache eingereicht“ im Check-in mit Zusammenfassung, Stichpunkten und Text; Aktivierung in den Einstellungen (Inhaber/Admin)
- Schranken: API-Schlüssel, Schalter `module.ai_voice_checkin` (AUS), Tariffunktion `ai_voice_checkin` (in keinem Tarif), kein Testzeitraum, Aktivierung der Organisation, Einwilligung `ai_voice_checkin`, KI-Kontingent (`voice_checkin`), 5 Anfragen je 10 Minuten; Migration `20261217004200_voice_checkin.sql`
- Startseite, /funktionen (Check-ins + Video), Neuerungen nur nach Freischaltung (`voice_checkin_advertised`); /preise über die Tariffunktion; Hilfe-Artikel „Check-in per Sprache“ (+ PDFs); Datenschutz §6g/§12 und AVV §1/§6/§7/§8 in de/en/tr; Funktionsvideo coach-voiceCheckin de/en/tr


## [Unreleased] – E-Mail-Adressen auf a-i-1.de (2026-12-17)

### Geändert
- Neue Postfächer zentral in `src/config/legal.ts` (`supportEmail`, `billingEmail`, `partnerEmail`, Helfer `contactEmails`): support@, rechnung@, partner@a-i-1.de
- Kontaktseite: Kasten „Direkt per E-Mail“ (Support, Rechnungen, Kooperationen, Datenschutz); Hilfe-Center: Support-Adresse; Abo-Seiten (Coach und Selbst-Tracker) und Hilfe-Artikel „Tarif wählen und Abo verwalten“: rechnung@ für Fragen zu Rechnungen; Impressum de/en/tr mit den drei Adressen
- Plattform-Mails (Testphase, Empfehlungen, Bestellung) mit Reply-To support@a-i-1.de; Coach-Mails weiterhin ohne Reply-To
- `.env.example`: Absender `no-reply@a-i-1.de` (Umstellung von SMTP in Vercel und Supabase Auth erfolgt in den Einstellungen, nicht im Code)
## [Unreleased] – Erholungsampel aus Wearable-Daten (2026-12-17)

### Neu
- Seite `/kunde/erholung` (Menü „Erholung“, Kunden und Selbst-Tracker, kein Tarif-Gate, globaler Schalter `module.recovery`): Einwilligung (Art. 9 DSGVO), Werte je Nacht (Schlaf, Ruhepuls, HRV) von Hand, Ampel mit Einzelwerten und 14-Tage-Verlauf, Einstellung „an roten Tagen automatisch leichter“, Freigabe an Coaches, „Alle Erholungsdaten löschen“
- Ampel regelbasiert (`src/lib/recovery/score.ts`): Vergleich mit eigenem Median der letzten 28 Tage (ab 4 Tagen), HRV ≥ 93/85 %, Ruhepuls ≤ +3/+7, Schlaf ≥ 7/6 h, Tagesform (Energie/Schlaf ≤ 2) zählt mit; gelb = Vorschlag −10 %, rot = Start-Knopf mit −20 % Gewicht und einem Arbeitssatz weniger (`?leichter=20&weniger=1&grund=erholung`), „Normal trainieren“ bleibt
- Apple Health per iOS-Kurzbefehl: persönlicher Schlüssel (`rcv_…`, nur SHA-256-Hash gespeichert), `POST /api/erholung/apple` (Bearer, Rate-Limit, tolerante Werte: Listen, Einheiten, Dauern; heute bis 7 Tage zurück; fehlende Felder lassen vorhandene Werte stehen)
- Karten im Training und auf der Startseite, Coach-Ansicht in „Freigegebene Gesundheitsdaten“ (nur mit Freigabe, Modul `recovery` in `health_shares`)
- Migration `20261217001100_recovery`: `recovery_settings`, `recovery_logs`, `recovery_ingest_tokens` (keine Rechte für angemeldete Nutzer), RPCs `set_recovery_token`, `revoke_recovery_token`, `recovery_token_status`, `recovery_ingest` (nur Service-Rolle), `delete_recovery_data`, `recovery_module_enabled`; Datenexport enthält Werte und Einstellungen; RLS- und Unit-Tests
- Datenschutzerklärung Abschnitt 6g (de/en/tr), Startseite, /funktionen (Workout-Tracker + Videos), /preise (Funktionsbeschreibung), Hilfe-Center (3 Artikel), Neuerungen, Funktionsvideos coach-recovery und self-recovery de/en/tr

## [Unreleased] – Kühlschrank-Rezept mit KI (2026-12-17)

### Neu
- `/kunde/ernaehrung/kuehlschrank` (Kunden und Selbst-Tracker): 1–3 Fotos von Kühlschrank/Vorrat und optional eingetippte Zutaten, Wünsche (vegetarisch, vegan, wenig Kohlenhydrate, viel Eiweiß), Zeit (15/30/60 Min.) und „letzte Mahlzeit / später noch etwas“ → Claude erkennt die Zutaten und schlägt 3 Rezepte für eine Portion vor (Zutaten mit Menge und Herkunft Foto/eingetippt/Grundzutat/fehlt, Schritte, geschätzte Makros); die Passung zu den Restwerten berechnet die App selbst (gleiche Formel wie Speisekarten-Scanner, Abzug für fehlende Zutaten und überschrittene Zeit, `src/lib/ai/fridge-prompt.ts`)
- Erkannte Zutaten prüfen (abwählen, ergänzen) und „neu vorschlagen“ ohne Foto (nur Text, günstiger); Eintragen als Schnelleintrag
- Einstieg als Karte im Tagebuch (nur heute, nur wenn freigeschaltet); Fotos im Browser verkleinert, serverseitig ohne Metadaten neu kodiert, weder gespeichert noch geloggt
- Schranken: `ANTHROPIC_API_KEY`, Schalter `module.fridge_ai` (standardmäßig AUS), Tariffunktion `fridge_ai` (Coach- und Nutzer-Tarife, zusammen mit `nutrition`), kein Testzeitraum, eigene Einwilligung (`ai_fridge_recipe`), Monatslimit je Person (`system_settings` `ai.fridge_recipe`, Standard 20), 5 Vorschläge je 10 Minuten; Modell `claude-sonnet-5-5` (`AI_FRIDGE_MODEL` änderbar)
- Migration `20261217000100_fridge_recipe`: Schalter, Einstellung, Tabelle `fridge_recipe_usage` (nur Zeitpunkt), Einwilligungstext, `my_fridge_recipe_status`, `fridge_recipe_consume` (nur Systemprozesse); RLS-, Unit- und E2E-Tests (gegen lokalen KI-Ersatz)
- Datenschutzerklärung Abschnitt 6h + Anthropic in der Empfängerliste (de/en/tr); Startseite, /funktionen, Hilfe-Center (2 Anleitungen), Neuerungen, Funktionsvideos de/en/tr

## [Unreleased] – Wochen-Video für Kunden und Selbst-Tracker (2026-12-17)

### Neu
- Wochen-Video (`/kunde/wochenvideo`): persönlicher Wochenrückblick als kurzes Video (9:16, ohne Ton), im Browser per Canvas gezeichnet (Intro, je Kennzahl eine Szene mit hochzählendem Wert und Ring, Abspann mit Übersicht) und per MediaRecorder als MP4 (sonst WebM) gespeichert oder über das Teilen-Menü geteilt; nichts wird hochgeladen
- Kennzahlen Mo–So in der Zeitzone der Organisation, serverseitig über RLS (keine Migration): Trainings, Trainingszeit, bewegtes Gewicht, neue Bestwerte (mit bestem Gewichtsrekord), Aktivitäten/Strecke, erledigte Gewohnheiten, Ernährungstage, neue Abzeichen, Trainingswochen in Folge, Gewichtsveränderung (nie vorausgewählt, nicht bei `hide_body_weight`); Vergleich zur Vorwoche; laufende Woche und vier Vorwochen wählbar
- Coach-Branding (Business): Kunden mit Kunden-App-Branding sehen Logo, Akzentfarbe und App-Namen des Coaches
- Systemjob `weekRecaps`: montags ab 9 Uhr Ortszeit (Nachholen bis Mittwoch) Benachrichtigung `week_recap.ready` (Kategorie Training, Push nach Einstellungen, einmal je Woche per `dedupe_key`) an alle mit mindestens einem Training in der Vorwoche; Hinweis auf der Startseite Mo–Mi
- Startseite (Coach und Selbst-Tracker), /funktionen, Hilfe-Center (Anleitung „Wochen-Video“), Neuerungen, Funktionsvideo self-weekRecap de/en/tr; Unit-Tests
## [Unreleased] – Ziel-Prognose mit Was-wäre-wenn-Regler (2026-12-16)

### Neu
- Prognose-Karte auf der Fortschrittsseite (`/kunde/fortschritt`, `/app/kunden/[id]/fortschritt`, Anker `#prognose`) für aktive Ziele mit Körperwerten (Gewicht, Körperfett, Umfänge) und eigenen Messwerten: „Wenn du so weitermachst, erreichst du dein Ziel am …“ (Coach: „Bei gleichem Tempo …“), Tempo pro Woche, nötiges Tempo fürs Zieldatum, Status (erreicht, im Plan ±7 Tage, vor/hinter dem Plan, Stillstand, gegenläufig, > 2 Jahre, zu wenig Daten)
- Regelbasiert (`src/lib/progress/forecast.ts`, keine KI): lineare Regression über das kürzeste Fenster (28/42/56/84 Tage) mit ≥ 4 Messungen über ≥ 10 Tage, letzte Messung ≤ 21 Tage alt; Werte in der Anzeigeeinheit des Profils (metrisch/imperial)
- Kurve mit Messwerten, Trendlinie, gestrichelter Prognose, Zielwert und Zieldatum; Was-wäre-wenn-Regler für das Wochentempo (Spanne aus Trend, nötigem Tempo und Abstand), Hinweis bei mehr als 1 % Körpergewicht pro Woche
- Kurzkarte „Ziel-Prognose“ auf der Startseite von Kunden und Selbst-Trackern (Gewicht ausgeblendet, wenn „Körpergewicht ausblenden“ aktiv) und in der Kundenakte; voraussichtliches Datum je Ziel in der Zielliste
- Keine Migration (liest `goals` und `body_measurements` per RLS), kein Tarif-Schloss (wie Messwerte und Ziele)
- Startseite (Coach + Selbst-Tracker), /funktionen, Hilfe-Artikel „Ziel-Prognose“ (Selbst-Tracker) und „Ziel-Prognose für Kunden“ (Coach), Neuerungen, Funktionsvideos coach-forecast und self-forecast de/en/tr


## [Unreleased] – Urlaubsvertretung für Coaches (2026-12-17)

### Neu
- Seite `/app/vertretung` (Menü „Verwaltung“, Tarif-Funktion `team` = Business): Vertretung planen (wer ist abwesend, wer vertritt, Zeitraum in Kalendertagen der Org-Zeitzone, höchstens 92 Tage), Umfang Chat und/oder Check-ins, Hinweise an die Vertretung, Kunden im Chat informieren (Systemnachricht `substitute` in der App-Sprache des Kunden de/en/tr, sofort als Vorankündigung; bei Stornierung zurückgezogen)
- Vertreter-Ansicht: betreute Kunden mit ungelesenen Nachrichten und offenen Check-ins, Chat öffnen, Übergabe-Notiz (bis 14 Tage nach Ende); Dashboard-Hinweis „Du vertrittst …“; In-App-Hinweise bei Eintragung und Ende; Rückblick mit Zahlen (Nachrichten, bearbeitete Check-ins, Rückmeldungen)
- Begrenzter Zugriff per RLS: neue Funktion `private.covers_client(client, scope)` nur in `clients_select` (Stammzeile), Direktchat (`is_conversation_member`, `ensure_direct_conversation`), Check-in-Policies und Check-in-Dateien (`files_select`, `client_files_read` nur für `checkin`/`checkin_feedback`); `can_staff_access_client` bleibt unverändert, daher keine Pläne, Messwerte, Fotos, Notizen, Aufgaben, Zahlungen. Zugriff nur im Zeitraum, mit Tarif-Funktion `team` und passendem Recht (`messages.use`/`checkins.manage`)
- Check-in-Ansicht im Vertretungsmodus ohne Kundenakte, KI-Assistent, Aufgaben, Cockpit und Audio/Video-Feedback; Kundenakte leitet Vertretungen auf `/app/vertretung` um
- Migration `20261217005000_coach_substitutions`: Tabelle `coach_substitutions` (keine Überschneidung je Coach per Exclusion-Constraint, kein Vertretungs-Ring), RPCs `create_substitution`, `end_substitution`, `save_substitution_handover`, `activate_my_substitutions`, `substitution_clients`, `substitution_summary`, `client_access_mode`, Systemjob `process_substitutions` (Chat-Aufnahme bei Beginn, Abschluss mit Chat-Austritt und Hinweis an den Coach); Audit-Log ohne Inhalte; RLS- und Unit-Tests
- AVV Ziffer 6 (de/en/tr): Maßnahme Urlaubsvertretung ergänzt
- Startseite, /funktionen (Team), /preise (Funktion „team“), Hilfe-Artikel „Urlaubsvertretung“, Neuerungen, Funktionsvideo coach-substitution de/en/tr

## [Unreleased] – Umsatz-Cockpit mit Prognose (2026-12-16)

### Neu
- Umsatz-Cockpit `/app/umsatz` (Menü „Auswertung“, Tarif-Funktion `finance` = Business, Berechtigung `payments.view`): Umsatz im laufenden Monat mit Vormonat, bis Monatsende erwartet, wiederkehrender Umsatz (MRR, Quartal/Jahr anteilig), Prognose für 3 Monate
- Prognose regelbasiert aus Verträgen (`src/lib/revenue-cockpit.ts`, keine KI): Abbuchungstermine ab Start bzw. nach Probezeit im Abrechnungstakt; „sicher“ bis zum frühestmöglichen Vertragsende (Mindestlaufzeit, Kündigungsfrist ab heute, feste Laufzeit, laufende Verlängerungsperiode, wirksame Kündigung), danach „wahrscheinlich“; „gefährdet“ = wahrscheinlicher Anteil bei hohem Abbruchrisiko; offene Einzelzahlungen ohne Vertrag nach Fälligkeit; Fremdwährungen ausgenommen
- Diagramm 12 Monate Ist + 3 Monate Prognose (gestapelt, schraffiert für wahrscheinlich), Tabelle je Monat
- „Jetzt handeln“: überfällige Zahlungen, wirksame Kündigungen und auslaufende Verträge (60 Tage, nicht bei Folgevertrag), hohes Abbruchrisiko, Vertragsangebote seit ≥ 3 Tagen offen, Upgrade-Kandidaten (kein Risiko, ≥ 60 Tage, nächstteureres wiederkehrendes Paket), aktive Kunden ohne Vertrag; Knöpfe mit vorausgefülltem neuen Vertrag
- Dashboard-Kachel „Umsatz-Prognose“ (Panel-Widget `revenueCockpit`)
- Keine Migration (liest Verträge, Zahlungen, Pakete und Abbruch-Radar per RLS); `formatMoney` nimmt optionale Format-Optionen
- Startseite, /funktionen (Geschäft + Video), /preise (Funktion „finance“ jetzt als Umsatz-Cockpit beschrieben), Hilfe-Artikel „Umsatz-Cockpit mit Prognose“, Neuerungen, Funktionsvideo coach-revenue de/en/tr

## [Unreleased] – Erfolgspost für Social Media (2026-12-16)

### Neu
- Erfolgspost (`/app/kunden/[id]/erfolgspost`): Coach erstellt aus der Erfolgsgeschichte eines Kunden ein Instagram-Karussell (4:5), Story (9:16) und ein Reel (MP4/WebM im Browser per Canvas + MediaRecorder, ca. 2,8 s je Folie, ohne Ton) im eigenen Branding (Website-Logo + Akzentfarbe); Folien Titel, Vorher/Nachher, Zahlen, Gewichtsverlauf, Zitat; Sprache de/en/tr wählbar; Textvorschlag mit Hashtags
- Bild-Route `/app/kunden/[id]/erfolgspost/bild` (next/og, Werte serverseitig, URL nur Auswahl, `no-store`, Rate-Limit); Fotos nur mit Einzel-Veröffentlichungserlaubnis (`progress_photos.publication_consent_at`), Gewicht nicht bei `hide_body_weight`; „Erstellt mit A-I-1“ nur ohne Tarif-Funktion `branding`
- Kundenseite `/kunde/erfolgspost`: Kunde wählt Fotos, Gewichtsverlauf, Kraft-Bestwerte, Trainingszahlen, eigenes Zitat und Namensanzeige, ausdrückliche Einwilligung (Gesundheitsdaten genannt), Widerruf löscht und benachrichtigt den Coach; Hinweis auf der Startseite bei offener Anfrage
- Migration `20261216007100_social_success_posts`: Tabelle `client_social_consents` (RLS, Schreiben nur per RPC), RPCs `request_social_consent`, `grant_social_consent`, `withdraw_social_consent`, Benachrichtigungen `social_post.*`; RLS- und Unit-Tests
- Startseite, /funktionen, Hilfe-Center (2 Anleitungen), Neuerungen, Funktionsvideo coach-socialPost de/en/tr

## [Unreleased] – KI-Planentwurf aus der Anamnese (2026-12-16)

### Neu
- Coach-Seite `/app/kunden/[id]/ki-plan` (Button „KI-Planentwurf“ in der Kundenakte): Claude Sonnet 5.5 (`AI_PLAN_MODEL`) entwirft aus Anamnesebogen, Zielen, Einschränkungen, Alter, Gewicht und Größe einen Trainingsplan (Tage, Übungen per Slug der globalen Bibliothek, Wochen-Progression inkl. Entlastung) und/oder Ernährungsplan (Tagestypen, Mahlzeiten mit BLS-Codes der kuratierten Grunddatenbank); Nährwerte und Skalierung auf das Kalorienziel rechnet die App (`src/lib/ai/plan-prompt.ts`)
- Prüfschritt mit Begründung, Prüfpunkten und Hinweis bei medizinischen Angaben; Übernahme als unveröffentlichte, kundenbezogene Entwürfe in die normalen Plan-Editoren (`saveAiPlanAction`), nichts wird vorher gespeichert
- Gates (Standard AUS): `ANTHROPIC_API_KEY`, Schalter `module.ai_plan_draft`, Tariffunktion `ai_plan_draft`, kein Testzeitraum, Aktivierung der Organisation (`organization_ai_settings.plan_draft_enabled`), Einwilligung des Kunden (`ai_plan_draft`), KI-Kontingent (`ai_consume_quota`, Funktion `plan_draft`); Pseudonymisierung, Medikamenten-/Substanzangaben werden nie übertragen
- Migration `20261216007300_ai_plan_draft`; Einwilligungskarte für Kunden in den Einstellungen und Hinweis nach dem Anamnesebogen; Unit-Tests, RLS-Tests
- Startseite, /funktionen, /preise (Funktionsname, sichtbar sobald ein Tarif sie enthält), Hilfe-Artikel „KI-Planentwurf“, Neuerungen, Funktionsvideo coach-aiPlan de/en/tr

## [Unreleased] – KI-Antwortvorschläge im Coach-Chat (2026-12-16)

### Neu
- Im Direktchat mit einem Kunden (`/app/nachrichten/<id>`) erzeugt der Knopf „Antwort vorschlagen (KI)“ drei Vorschläge (kurz, ausführlich, Rückfrage) im Stil des Coaches; „Übernehmen“ setzt den Text nur ins Eingabefeld, gesendet wird ausschließlich per Klick
- Stil aus eigenen Textbausteinen, persönlichen Stil-Hinweisen (`coach_reply_styles`) und den eigenen Nachrichten aus Chats mit einwilligenden Kunden (max. 30 Beispiele, ohne medizinische/Substanz-Themen); Verlauf max. 20 Nachrichten, nur Text, Anhänge nur als Art; Namen/Kontaktdaten pseudonymisiert und lokal zurückübersetzt; Claude Sonnet 5.5 (`AI_CHAT_MODEL`), strukturierte Ausgabe, serverseitiger Fallback
- Schranken: `ANTHROPIC_API_KEY`, Schalter `module.ai_chat_reply` (aus), Tariffunktion `ai_chat_reply` (in keinem Tarif), kein Testzeitraum, Aktivierung durch die Organisation (Chat-Einstellungen, `organization_ai_settings.chat_replies_enabled`), Einwilligung je Kunde (`ai_chat_reply`), KI-Kontingent des Tarifs (`ai_consume_quota`, Funktion `message_draft`), 10/Minute je Person
- Migration `20261216006200_chat_reply_ai`: RPCs `chat_reply_status`, `my_chat_reply_consent_offer`, `chat_reply_consented_clients`, `chat_reply_advertised` (anon); RLS-, Unit- und E2E-Tests (gegen lokalen KI-Ersatz)
- Datenschutz §6e + §12, AVV §6/§7/§8 (de/en/tr); Startseite, /funktionen und Neuerungen zeigen die Funktion erst, wenn Schalter an und ein buchbarer Tarif sie enthält; Hilfe-Artikel, Funktionsvideo coach-chatReply de/en/tr

## [Unreleased] – Lead-Quiz für die Coach-Website (2026-12-16)

### Neu
- Lead-Quiz unter `/coach/<slug>/quiz`: 6 feste Fragen (Ziel, Erfahrung, Trainingstage, Ort, größte Hürde, Start), Antwort tippen = weiter, Fortschrittsbalken, Fokus auf neue Frage
- Sofortige, regelbasierte Plan-Vorschau im Browser (`src/lib/lead-quiz.ts`): Trainingsaufbau (Ganzkörper, Ober/Unter, PPL), Beispielwoche Mo–So mit Ausdauer/Mobilität nach Ziel, Dauer, Schritte, Ausstattung, Ernährung, Hebel zur größten Hürde, erste 4 Wochen; keine KI, nichts gespeichert ohne Absenden
- Absenden mit Name, E-Mail, optional Telefon/Nachricht, Datenschutz-Einwilligung, Honeypot und IP-Drosselung → Interessent (Quelle `quiz`), Systemaktivität, In-App-Hinweis an Inhaber und Team mit `leads.manage`
- Lead-Bewertung heiß/warm/kalt (0–100 Punkte mit Gründen) wird aus den gespeicherten Antworten berechnet (nicht von außen setzbar); Badge in Pipeline und Liste, Quiz-Karte mit Antworten und gesehener Vorschau in der Interessentenakte
- Einstellungen unter „Website“ (Schalter, Überschrift, Einleitung, Direktlink); Knopf „Kostenloses Plan-Quiz“ und Hinweis-Kasten auf der Coach-Website; öffentlich nur bei veröffentlichter Website und Tarif-Funktion `crm` (ab Professional)
- Migration `20261216007200_lead_quiz`: Tabelle `lead_quizzes` (RLS, Demo-Schutz), RPCs `public_lead_quiz` und `submit_lead_quiz` (anon, feste Antwortschlüssel, Missbrauchsgrenzen); RLS- und Unit-Tests
- Startseite, /funktionen, /preise (CRM-Zeile), Hilfe-Artikel „Lead-Quiz auf deiner Website“, Neuerungen, Funktionsvideo coach-leadQuiz de/en/tr

## [Unreleased] – Kunden-App im eigenen Branding (2026-12-16)

### Neu
- Neue Seite „App-Branding“ (`/app/branding`, Business-Funktion `branding`, Menügruppe Vertrieb & Finanzen): App-Name, Akzentfarbe, Logo (gemeinsam mit der Coach-Website) und App-Icon (PNG 180/192/512 + maskable, per sharp erzeugt) mit Vorschau
- Kunden-App zeigt bei aktiver Funktion Logo bzw. App-Namen des Coaches statt des Produktlogos; Tab-Titel, Apple-Touch-Icon und eigenes Web-App-Manifest (`/api/app-branding/<org>/manifest`) im Coach-Branding; „Powered by“ bleibt klein sichtbar
- Eigene Domain je Coach: Eintrag, DNS-Anleitung, Prüfung und Anlage im Vercel-Projekt per REST-API (`VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`); Proxy erkennt Coach-Domains (RPC `app_branding_for_host`, 60 s Cache), leitet `/` auf `/kunde` und Coach-/Marketingseiten auf die Plattform-Domain um; Anmeldung dort im Coach-Branding ohne Passkey/Google/Apple/Registrierung. Globaler Schalter `module.custom_domains` (Standard aus)
- Migration `20261216007700_client_app_branding`: Spalten `app_name`, `app_icon_path`, `custom_domain` (eindeutig, Plattform-Domains ausgeschlossen), `custom_domain_verified_at` (geschützt, Reset bei Domainwechsel), PNG im Bucket `site-assets`, RPCs `app_branding`, `app_branding_for_host` (anon), `custom_domains_enabled`; RLS- und Unit-Tests
- Startseite, /funktionen, /preise-Texte, Hilfe-Artikel „Kunden-App im eigenen Branding“, Neuerungen, Funktionsvideo coach-appBranding de/en/tr

## [Unreleased] – Abbruch-Radar für Coaches (2026-12-16)

### Neu
- Abbruch-Radar als erster Reiter unter „Kundenbindung“ (`/app/kundenbindung`, Standard-Reiter): regelbasierte Risikobewertung je aktivem Kunden (0–100 Punkte, mittel ab 25, hoch ab 50) aus App-Inaktivität, ausgelassenen Check-ins (28 Tage), Rückgang bei Training und Ernährungstagebuch (14 Tage gegen die 28 Tage davor), Tages-Check (Stimmung/Energie), offenen oder fehlgeschlagenen Zahlungen, schlechter Bewertung (90 Tage) und baldigem Vertragsende; Logik in `src/lib/churn-radar.ts`, keine KI
- Gründe je Kunde, Nachrichtenvorschlag passend zum stärksten Grund in der Sprache des Kunden, bearbeitbar, Senden in den Direktchat (`sendRadarMessageAction`, `messages.use`) oder Kopieren; „Angesprochen“, wenn der Coach in den letzten 7 Tagen geschrieben hat
- Dashboard-Kachel „Abbruch-Radar“ (Panel-Widget `churnRadar`)
- Migration `20261216000500_churn_radar`: RPC `client_churn_signals` (security invoker, nur Team-Mitglieder, Trainer nur zugewiesene Kunden); RLS- und Unit-Tests
- Startseite, /funktionen, /preise-Text, Hilfe-Artikel „Abbruch-Radar“, Neuerungen, Funktionsvideo coach-churnRadar de/en/tr

## [Unreleased] – Team-Challenges mit Live-Rangliste (2026-12-16)

### Neu
- Challenges: Teams (`challenge_teams`, bis 12 je Challenge, 8 Farben), Modus „Teilnehmende wählen“ oder „Coach teilt zu“, Teamwertung Durchschnitt pro Mitglied oder Summe; Coach verschiebt Teilnehmende und verteilt Teilnehmende ohne Team gleichmäßig
- Neue Kennzahlen `running_km`, `distance_km`, `active_days`, `streak_days` (längste Serie aktiver Tage, Training oder Aktivität)
- Datenschutz: Teilnehmende blenden sich für andere aus der Rangliste aus (`challenge_participants.hidden`), zählen aber weiter fürs Team; Plätze werden ohne Ausgeblendete gezählt, das Team sieht sie markiert
- Team-Rangliste (`challenge_team_board`), Einzelrangliste mit Team-Farbe, Medaillen und Fortschrittsbalken; Live-Aktualisierung alle 30 s bei sichtbarem Tab
- 6 Vorlagen beim Anlegen (100.000 Schritte, 12 Trainings, 50 Laufkilometer, 100 km Ausdauer, 21 Tage am Stück, 20 aktive Tage)
- Migration `20261216001800_challenge_teams`; RLS-Tests `tests/rls/challenge-teams.test.ts`
- Startseite, /funktionen, /preise-Text, Hilfe-Center (2 Anleitungen), Neuerungen, Funktionsvideo de/en/tr

## [Unreleased] – Zyklusbasiertes Training (2026-12-16)

### Neu
- Phasenschätzung (`src/lib/cycle/phase.ts`): Periodenstarts aus Einträgen und/oder letztem Periodenstart, Ø-Länge aus bis zu 6 plausiblen Zyklen, Phasen Menstruation/Follikel/Eisprung-Fenster (±1 Tag um Länge−14)/Luteal, „überfällig“ ab Länge+7, hormonelle Verhütung ohne Phasen; Tagesform (Wohlbefinden ≤ 2, starke Blutung) geht vor
- Training: Phasenkarte auf `/kunde/training`, „Leichter starten (−10 %)“ an lockeren Tagen (Menstruation, späte Lutealphase, niedrige Tagesform) senkt die geplanten Gewichte (`session?leichter=10`, Hinweis wird nicht gespeichert)
- Ernährung: optionaler Kalorienzuschlag in der Lutealphase (0–300 kcal, Standard 150, über Kohlenhydrate) auf eigene Tagesziele; Plan vom Coach bleibt unverändert
- `/kunde/zyklus`: Phasenleiste, Einstellungen (Zyklusart, Ø-Länge, Periodendauer, letzter Start, Schalter), eigene ausdrückliche Einwilligung (`sync_consent_at`), Abschalten widerruft sie; Zyklus-Menüpunkt jetzt auch für Selbst-Tracker
- Coach: Phase in „Freigegebene Gesundheitsdaten“ nur mit Freigabe (neue SELECT-Policy auf `cycle_settings`)
- Migration `20261216003000_cycle_sync`: Spalten an `cycle_settings` (Checks, Einwilligungs-Constraint, Schutz-Trigger), `cycle_tracking` in allen Tarifen (Entscheidung 2026-12-16), öffentliche RPC `cycle_module_enabled()`; RLS- und Unit-Tests
- Weiterhin hinter `module.cycle_tracking` (aus bis zur Rechtsprüfung). Preise, Startseite, /funktionen und Neuerungen zeigen die Funktion erst, wenn der Schalter an ist
- Hilfe-Center (2 Anleitungen, Screenshots, PDFs), Funktionsvideos coach-/self-cycleSync de/en/tr

## [Unreleased] – Einkaufsliste aus dem Ernährungsplan mit Meal-Prep (2026-12-16)

### Neu
- Einkaufsliste für Kunden und Selbst-Tracker (`/kunde/ernaehrung/einkaufsliste`): Zeitraum (Startdatum, 3–14 Tage) und Personen (1–6) wählbar, Mengen aus allen Mahlzeiten des Plans im Zeitraum, Rezepte über ihre Zutaten; ohne Plan aus dem Tagebuch der letzten 7 Tage
- Sortierung nach 14 Supermarkt-Abteilungen (Obst & Gemüse, Milchprodukte & Eier, Fleisch, Fisch, Tiefkühl …), Stückzahl-Hinweis („≈ 6 × 1 Stück“), Mengen ab 1000 g als kg
- Abhaken mit großen Touch-Flächen, Erledigte ausblenden, Haken zurücksetzen, eigene Artikel, Teilen (System-Dialog bzw. Kopieren); funktioniert offline und überträgt später
- Reiter „Meal-Prep“: Boxen je Mahlzeit, Menge pro Box und gesamt
- Coach: Wochen-Einkaufsliste unter dem Ernährungsplan und in der Druckansicht nach Abteilungen
- Migration `20261216000100_shopping_lists`: Tabelle `client_shopping_lists` (Zustand je Kunde; nur der Kunde schreibt, Coach liest; Form per Check-Funktionen); RLS- und Unit-Tests
- Startseite, /funktionen, /preise-Text, Hilfe-Center (3 Anleitungen), Neuerungen, Funktionsvideos de/en/tr

## [Unreleased] – KI-Formcheck per Kamera (2026-12-16)

### Neu
- `/kunde/training/formcheck` (Kunden und Selbst-Tracker, kein Tarif-Gate) und Knopf „Formcheck“ im Workout-Tracker bei passenden Bibliotheksübungen: Kamera an, die App zählt Wiederholungen, sagt sie an (Web Speech) und gibt Technik-Hinweise; „N Wiederholungen eintragen“ füllt den nächsten offenen Satz
- 6 Übungen (Kniebeuge, Liegestütz, Ausfallschritt, Schulterdrücken, Bizepscurl, Hüftheben), 48 Bibliotheks-Slugs zugeordnet; Zählen über perspektivunabhängige Höhenverhältnisse, Hinweise je Ansicht (seitlich: Tiefe, Oberkörper, Hüfte, Hohlkreuz, Ellbogen, Schwung; frontal: Knie nach innen, ungleichmäßiges Drücken), unvollständige und zu schnelle Wiederholungen (`src/lib/formcheck/`, Unit-Tests)
- Pose-Erkennung MediaPipe Pose Landmarker Lite (`@mediapipe/tasks-vision` 1.4.0, Apache-2.0) komplett im Browser; WebAssembly und Modell selbst gehostet unter `public/vendor/mediapipe-1.4.0` (Test prüft Gleichheit mit dem Paket). Keine Bilder verlassen das Gerät; die eingebaute Nutzungsstatistik der Bibliothek (odml.pa.googleapis.com) blockiert die CSP
- Startseite, /funktionen, /preise-Listen, Hilfe-Artikel „KI-Formcheck per Kamera“ mit Screenshot und PDFs, Neuerungen, Funktionsvideos coach-formCheck und self-formCheck (de/en/tr); Testfigur-Kamerabild per `scripts/videos/formcheck-media.py` (keine echten Personen)

## [Unreleased] – Speisekarten-Scanner mit KI (2026-12-16)

### Neu
- `/kunde/ernaehrung/speisekarte` (Kunden und Selbst-Tracker): 1–2 Fotos der Restaurantkarte, Wünsche (vegetarisch, vegan, wenig Kohlenhydrate, viel Eiweiß) und „letzte Mahlzeit / später noch etwas“ → Claude liest die Gerichte und schätzt Nährwerte; die Passung (0–100) zu den restlichen Tageswerten berechnet die App selbst (`src/lib/ai/menu-prompt.ts`), Top 3 + alle weiteren Gerichte, Eintragen als Schnelleintrag
- Einstieg als Karte im Tagebuch (nur heute, nur wenn freigeschaltet); Fotos werden im Browser verkleinert, serverseitig ohne Metadaten neu kodiert und weder gespeichert noch geloggt; übertragen werden nur Fotos, Restwerte und Wünsche
- Schranken: `ANTHROPIC_API_KEY`, Schalter `module.menu_ai` (standardmäßig AUS), Tariffunktion `menu_ai` (Coach- und Nutzer-Tarife, zusammen mit `nutrition`), kein Testzeitraum, eigene Einwilligung (`ai_menu_scan`), Monatslimit je Person (`system_settings` `ai.menu_scan`, Standard 20), 5 Scans je 10 Minuten
- Migration `20261216004000_menu_scan`: Schalter, Einstellung, Tabelle `menu_scan_usage` (nur Zeitpunkt), Einwilligungstext, `my_menu_scan_status`, `menu_scan_consume` (nur Systemprozesse); RLS-, Unit- und E2E-Tests (gegen lokalen KI-Ersatz)
- Tarif-Seiten zeigen optionale KI-Funktionen erst, wenn ein Tarif sie enthält; Startseite, /funktionen, Hilfe-Center (2 Anleitungen), Neuerungen, Funktionsvideos de/en/tr

## [Unreleased] – Eigene Zirkel und aufklappbare Zirkel-Vorlagen (2026-12-15)

### Neu
- „Meine Zirkel“ auf der Trainingsseite: eigene Zirkel bauen (`/kunde/training/zirkel/neu`), bearbeiten, löschen und starten (`session?own=<id>`); Art, Runden/Pausen bzw. Zeitlimit/Intervall, 2–12 Übungen mit Wiederholungen, Sekunden oder ohne Vorgabe
- Zirkel-Vorlagen aufklappbar mit Übungsliste und Hinweisen
- Migration `20261215000400_own_circuits`: Tabelle `client_circuits` (nur der Kunde schreibt, Coach liest; max. 30 je Kunde; Form per Check-Funktion); RLS- und Unit-Tests
- Hilfe-Artikel „Eigene Zirkel bauen und speichern“, Texte auf /funktionen, Neuerungen, Funktionsvideo self-circuits neu aufgenommen (de/en/tr)

## [Unreleased] – Zirkeltraining mit AMRAP und EMOM (2026-12-15)

### Neu
- Planbauer: „Zirkel anlegen“ je Trainingstag – klassischer Zirkel (Runden, Pause zwischen Übungen, Pause nach der Runde), AMRAP (Zeitlimit) und EMOM (Intervall × Runden); Mitglieder per Häkchen, Arbeitszeit je Übung optional (dann läuft die Übung nach Zeit), geschätzte Dauer
- Workout-Tracker: geführter Zirkel-Ablauf (Runde X von Y, aktuelle und nächste Übung, automatische Pausen, Signaltöne in den letzten 3 Sekunden, Vibration, Bildschirm bleibt an); Ablauf übersteht Bildschirmsperre, Schließen und Offline-Phasen (Zeitstempel statt Zählern, `src/lib/workout/circuit.ts`)
- Erfassung: ein Satz je Runde wird automatisch abgehakt (AMRAP fügt Runden hinzu); Ergebnis mit Gesamtzeit, Runden (+ Übungen) und Rundenzeiten in `workout_sessions.circuit_results`, sichtbar im Verlauf und für den Coach in der Kundenakte
- „Zirkel bilden“ im freien Training und „Zirkel-Vorlagen“ zum Sofortstarten auf der Trainingsseite (auch Selbst-Tracker)
- Vorlagen-Bibliothek: 4 Zirkel-Pläne (Ganzkörper zu Hause 40/20, AMRAP mit Kettlebell, EMOM Athletik, Studio-Zirkel an Maschinen); der Fettabbau-Plan nutzt jetzt echte Zirkel
- Migration `20261215000300_circuits`: `workout_days.circuits`, `workout_sessions.circuit_results` (Form per Check-Funktion), `save_program_structure`/Versionskopie übernehmen Zirkel; RLS- und Unit-Tests
- Startseite, /funktionen, /preise-Texte, Hilfe-Center (2 Anleitungen), Neuerungen, Funktionsvideos de/en/tr

## [Unreleased] – Lauftraining bis Marathon (2026-12-15)

### Neu
- Laufpläne 5 km (8 Wochen), 10 km (10), Halbmarathon (12), Marathon (16) in zwei Stufen; Einheiten (locker, lang, Tempo, Intervalle, Regeneration, Wettkampf) werden aus Vorlage, Wettkampftag und 3–5 Trainingstagen berechnet (`src/lib/running/plans.ts`), mit Entlastungswochen und Tapering. Zieltempos aus Zielzeit oder Prognose (Riegel)
- Seite „Laufen“ (`/kunde/laufen`) für Kunden und Selbst-Tracker: Planwoche mit Status, Wochenkilometer (12 Wochen), Bestzeiten (1 km bis Marathon), Wettkampfprognose, Laufliste; Lauf eintragen mit Pace-Vorschau und Zuordnung zur Planeinheit
- GPX-Import im Browser (Datei verlässt das Gerät nicht): Distanz, Bewegungszeit, Höhenmeter, Puls, km-Splits, schnellste Abschnitte; Karte mit Leaflet/OpenStreetMap (CSP `img-src tile.openstreetmap.org`), Höhenprofil, Start/Ziel standardmäßig um 200 m gekürzt
- Coach: „Lauftraining“ in der Kundenakte (`/app/kunden/<id>/laufen`), Plan anlegen/ändern mit `training.manage`
- Migration `20261215000200_running`: `running_plans`, `activity_tracks`, Laufspalten an `activities` (Rollen-Schutz erweitert), RLS-, Unit- und E2E-Tests
- Startseite, /funktionen, /preise-Texte, Hilfe-Center (3 Anleitungen), Neuerungen, Funktionsvideos de/en/tr

## [Unreleased] – Anmeldung mit Face ID per Passkey (2026-12-15)

### Neu
- Anmeldung ohne Passwort mit Passkey: Face ID, Touch ID, Fingerabdruck oder Windows Hello. Schaltfläche „Mit Face ID / Passkey anmelden“ auf der Anmeldeseite; auf dem iPhone schlägt auch das E-Mail-Feld den gespeicherten Passkey vor
- Passkeys verwalten in den Einstellungen von Coaches und Kunden: hinzufügen mit automatischem Gerätenamen, Liste mit Datum und letzter Nutzung, entfernen
- Ein Passkey ersetzt nur das Passwort: Wer die Zwei-Faktor-Anmeldung nutzt, gibt danach weiterhin den Code ein. Fingerabdruck und Gesicht verlassen nie das Gerät
- Hilfe-Center-Artikel für Selbst-Tracker und Coaches, Funktionsseite und Datenschutzerklärung ergänzt


## [Unreleased] – Neue Adresse a-i-1.de (2026-12-14)

- Portal läuft unter https://a-i-1.de; coachwerk.vyronshop.de leitet dauerhaft (301) weiter (`LEGACY_HOSTS`).
- Fallback-URL, Auth-Mail-Vorlagen und Open-Food-Facts-User-Agent auf die neue Domain umgestellt.

## [Unreleased] – /funktionen mit zwei Wegen, neues Ernährungsvideo (2026-12-14)

### Geändert
- `/funktionen`: Umschalter „Für Coaches“ / „Für Selbst-Tracker“ wie auf `/preise` (`?fuer=coach|selbst`, nur solange die Selbst-Tracker-Registrierung offen ist; Standard je Besucher wie auf der Preisseite). Selbst-Tracker sehen ihre 12 Funktionen als Karten mit Video, Tarif-Hinweis und Text, darunter die Übersicht. `SELF_FEATURES` liegt jetzt in `src/components/marketing/self-features.ts`.
- Funktionsvideo „Ernährung“ (Coaches) neu aufgenommen: zeigt jetzt das neue Tagebuch aus Sicht der Kundin mit Plan vom Coach (Trainingstag-Ziel, Suche beim Tippen, Ein-Tipp-Plus, Wochenauswertung) statt nur den Planeditor; 16:9, Hochformat und Reels de/en/tr. Clip als `as: "client"` in `scripts/videos/clips.mjs`.

## [Unreleased] – Funktionsvideos auf /funktionen (2026-12-14)

### Geändert
- Seite `/funktionen`: die 28 stummen Funktionsvideos erscheinen jetzt direkt unter der Überschrift des passenden Bereichs („So sieht es aus“, de/en/tr) als kleine Vorschaukacheln, am Smartphone zwei nebeneinander; Klick öffnet das Video im Dialog (schmale Bildschirme im Hochformat). Bisher gab es die Videos nur auf der Startseite.
- Liste der Videos und Zuordnung zu den Bereichen zentral in `src/content/feature-videos.ts`; Startseite nutzt dieselbe Liste. `FeatureVideo` hat eine kompakte Variante.

## [Unreleased] – Menügruppen verschiebbar (2026-12-14)

### Geändert
- Einstellungen › Menü-Reihenfolge: ganze Menügruppen nach oben/unten verschieben. Gespeichert als Platzhalter-Pfade `/app/menue-gruppe/<gruppe>` in `profiles.nav_order` (passt zur bestehenden Prüfung der Spalte, keine Migration); Seitenleiste und mobiles Menü übernehmen die Reihenfolge.

## [Unreleased] – Coach-Menü mit Gruppen und Kurzerklärungen (2026-12-14)

### Geändert
- Coach-Menü: 5 feste Hauptpunkte (Dashboard, Kunden, Nachrichten, Check-ins, Kalender), 5 aufklappbare Gruppen (Coaching, Inhalte & Community, Vertrieb & Finanzen, Auswertung, Verwaltung), Support und Einstellungen unten. Gruppe der aktuellen Seite offen, geöffnete Gruppen je Gerät in `localStorage` (`cw-nav-groups`). Feld `group` in `nav-config.ts`.
- „?“ neben jedem Coach-Menüpunkt: Kurzerklärung klappt unter dem Punkt auf (kein seitliches Scrollen), Link „Mehr in der Hilfe“ via `helpHrefFor`. Am Computer erst beim Überfahren sichtbar (`pointer-fine`), am Smartphone immer. Texte `navMenu.*` in de/en/tr.
- Menü-Reihenfolge in den Einstellungen nach Abschnitten; verschoben wird innerhalb eines Abschnitts. Bestehende `profiles.nav_order` gelten weiter (keine Migration).
- Hilfe-Center: neuer Artikel „Menü und Kurzerklärungen“ (de/en/tr), Screenshot-Skript kann per `click:` ein Element vor der Aufnahme anklicken.

## [Unreleased] – Kurze Demo-Links (2026-12-14)

### Neu
- Lesbare Demo-Adressen ohne Geheimcode: `/demo-coach`, `/demo-klient`, `/demo-selbst`. Je Rolle in `/admin/demo` per „Kurzlink aktivieren“ freischaltbar und sperrbar (Spalte `demo_access_links.short`, Migration 20261214000300); gleiche Schutzregeln wie geheime Links.

## [Unreleased] – Empfehlungen: Coaches nur für neue Coaches (2026-12-14)

### Geändert
- Geht die Gutschrift an eine Coach-Organisation, zählt nur eine geworbene Coach-Organisation mit Coach-Abo; Selbst-Tracker oder Klienten über den Coach-Link bringen keinen Gratismonat.
- Missbrauchsschutz: neuer Status `ineligible` mit Grund (`not_coach`, `own_client`, `same_org`, `same_person` – E-Mail normalisiert inkl. +Zusatz/Gmail-Punkte, `same_payment` – gleicher Karten-/SEPA-Fingerabdruck laut Stripe, geprüft im Job vor der Gutschrift).
- Gutschrift höchstens in Höhe des Monatsbeitrags der geworbenen Organisation (Entscheidung Betreiber, Schalter `reward_cap_to_referred` in `system_settings.referral.program`).
- Empfehlen-Seite, Hilfe-Center und Erinnerungsmail mit eigenen Texten für Coaches (de/en/tr). Migration 20261214000200. Bereits gutgeschriebene Empfehlungen bleiben unverändert (live gab es keine).

## [Unreleased] – Demo-Zugang per Link (2026-12-14)

### Neu
- Super-Admin `/admin/demo`: je Rolle (Coach, Klient, Selbst-Tracker) ein Anmeldelink ohne Passwort für Präsentationen (`/demo/<token>`). 256-Bit-Token, gespeichert nur als SHA-256-Hash (Tabelle `demo_access_links`, Migration 20261214000100), höchstens ein aktiver Link je Rolle, jederzeit erneuern oder sperren, Nutzungszähler.
- Der Link meldet nur in Konten an, die ausschließlich in Demo-Organisationen (`is_demo`) Mitglied und keine Plattform-Admins sind; das Konto wird bei jeder Anmeldung neu bestimmt (Links überstehen das Neuaufsetzen der Demo-Daten) und repariert (Demo-Kennzeichen, Sperre aufheben, von Besuchern eingerichtete 2FA-Faktoren entfernen).
- Demo-Konten tragen `app_metadata.demo` (nur per Service-Role setzbar, steht im JWT). Gesperrt: Abo/Checkout/Kündigung, Gutscheine, Stripe Connect/Zahlungslinks/Erstattungen, Kurskauf, bezahlte Termine, Team- und Kundeneinladungen, API-Schlüssel/Webhooks, Website und Steckbrief, Coach-Anfragen/Bewertungen, Support-Tickets, Löschantrag/Einwilligungswiderruf, Passwort ändern, neue Organisation, KI-Funktionen; 2FA-Bereich ausgeblendet. Zusätzlich in der Datenbank (`private.block_demo_session`) und keine E-Mails aus Demo-Organisationen oder an Demo-Konten (`email_outbox` → cancelled).
- Hinweisbanner „Demo-Zugang“ in Coach-Portal und Kunden-App (de/en/tr).
- Demo-Skripte im Repo: `scripts/demo/demo-presentation-seed.mjs` (Coach + Kundin) und neu `scripts/demo/demo-self-tracker-seed.mjs` (Selbst-Tracker „Max Muster“, Premium ohne Stripe).

## [Unreleased] – Funktionsvideos Storno-Belege und Termine (2026-12-13)

### Geändert
- Funktionsvideos „Storno-Belege und DATEV-Export“ und „Rundnachrichten, Community und Termine“ neu aufgenommen (16:9, Smartphone, Reels de/en/tr); Startseiten-Karten entsprechend umbenannt. Hilfe-PDFs neu erzeugt.

## [Unreleased] – Termine bearbeiten und verschieben (2026-12-13)

### Neu
- Coaches bearbeiten geplante Termine direkt in der Terminansicht (Titel, Art, Beginn, Dauer, Ort, Videolink, Hinweis); Überschneidungen werden abgelehnt.
- Wird ein Kundentermin von jemand anderem als dem Kunden verschoben, bekommt der Kunde eine Benachrichtigung `client.appointment_moved` (Trigger auf `appointments.starts_at`, Migration 20261213005100).

## [Unreleased] – Storno- und Korrekturbelege (2026-12-13)

### Neu
- Stornieren einer Forderung mit Rechnung erzeugt automatisch eine Stornorechnung, jede Erstattung (manuell oder über Stripe) eine Rechnungskorrektur – mit eigenem Nummernkreis (`RK-…`), eigenem Datum, Verweis auf die Originalrechnung und unveränderlichem Snapshot (Tabelle `invoice_corrections`, Trigger auf `coaching_payments`, Migration 20261213005000).
- Coach und Kunde sehen die Belege bei der Forderung bzw. Rechnung und können sie drucken/als PDF speichern.
- DATEV-Export: Storno als Generalumkehr am Stornodatum, Erstattung als Erlösminderung und (mit Zahlungen) als Auszahlung; CSV-Liste enthält die Belege mit negativen Beträgen.

## [Unreleased] – Übungsnamen und Automationen in Englisch und Türkisch (2026-12-13)

### Geändert
- Übungsnamen erscheinen in der Sprache der Oberfläche (Englisch auch für Türkisch): Bibliothek, Plan-Editor, Training, Übungssuche, Rekorde, Verlauf, Live-Modus, Trainingsanalyse inkl. CSV, Bericht. Gespeicherte Satz-Namen werden über die Übungs-ID übersetzt, solange sie dem Bibliotheksnamen entsprechen (`src/lib/exercise-name.ts`).
- System-Automatisierungen zeigen übersetzte Namen, solange der Coach sie nicht umbenannt hat; unveränderte Standardtexte gehen in der Sprache der Kundin/des Kunden raus, E-Mails tragen deren Sprache (Migration 20261213004900).

## [Unreleased] – Entscheidungen aus dem Portal-Test (2026-12-13)

### Geändert
- „Coach finden“: Solange weniger freigegebene Coaches als die Mindestanzahl da sind, zeigt die App „Bald verfügbar“ statt den Menüpunkt zu verstecken; Preis-, Start- und Funktionsseite bewerben „Coach finden“ dann nur als „folgt bald“ (neue öffentliche RPC `marketplace_open`, Migration 20261213004700).
- Rechnungen brauchen jetzt immer eine Steuernummer oder USt-IdNr., auch bei Kleinunternehmern (§ 14 Abs. 4 Nr. 2 UStG; Migration 20261213004800).
- Kündigungsseite `/kuendigung`: eigener Abschnitt für Selbst-Tracker mit Button „Verträge hier kündigen“ (§ 312k BGB); Kündigungen werden sofort per E-Mail bestätigt.
- `/neuerungen` gibt es jetzt auf Deutsch, Englisch und Türkisch, nutzerfreundlich formuliert (`src/content/changelog.ts`); dieses technische Protokoll bleibt intern.

## [Unreleased] – Fehlerbehebungen aus dem Portal-Test (2026-12-13)

### Behoben
- Tarif-Verwaltung (Super-Admin): Beim Speichern eines Coach-Tarifs ging die Funktion „Coach-Marktplatz“ verloren (fehlte in der Auswahl); jetzt werden alle Funktionen angeboten
- Formulare behalten bei einem Fehler die Eingaben (vorher leerte React das Formular, z. B. bei Rundnachrichten, Terminen, Verträgen, Lektionen, Gewohnheiten, Aktivitäten, Leistungstests)
- Einstellungen: Sprache, Darstellung, Einheiten und Benachrichtigungen springen nach dem Speichern nicht mehr auf alte Werte zurück (ein zweites Speichern hat die erste Änderung überschrieben)
- Aktivität erfassen: eine zweite Aktivität wird nicht mehr mit falscher Art gespeichert
- Benachrichtigungen zeigen Zahlen und Namen statt Platzhaltern wie „{count}“
- Training abschließen: der Button zum Verwerfen heißt „Verwerfen“ statt ein zweites „Abbrechen“
- Chat in der Kunden-App: Das Eingabefeld liegt am Handy nicht mehr hinter der unteren Leiste
- Vertrags-Druckansicht scrollt am Handy nicht mehr seitlich
- Datenbankfehler zeigen eine Fehlerseite statt Schlössern/Upgrade-Hinweisen, einer Weiterleitung ins Onboarding oder „Seite nicht gefunden“ auf der Coach-Website
- Fastentimer zeigt Start- und Zielzeit in Ortszeit statt UTC
- Fortschrittsdiagramm: der höchste Wert liegt nicht mehr außerhalb der Achse
- Dashboard: „Standard wiederherstellen“ aktualisiert die Ansicht sofort
- Zahlenfelder (Ernährungsplan-Menge, Rezept-Portionen/Zutaten, Intervall-Timer) springen beim Tippen nicht mehr auf das Minimum, Komma wird verstanden
- Intervall-Timer im Training läuft weiter, wenn der Dialog geschlossen wird
- Kontolöschung beantragen braucht eine Bestätigung
- Selbst-Tracker sehen Coach-Seiten (Nachrichten, Check-ins, Kalender …) auch per Direktaufruf nicht mehr
- Kundenakte: „Trainingserfahrung: keine Angabe“ wird gespeichert
- Fortschrittskarte: Datenschutzhinweis korrigiert (das Bild wird für dich erzeugt, nicht gespeichert)
- Training: Ein fortgesetztes Training (nach „Training fortsetzen“, Neuladen oder auf einem anderen Gerät) ließ sich nicht mehr speichern oder abschließen und blieb dauerhaft „offen“. Zeitstempel aus der Datenbank (`+00:00`) werden jetzt angenommen; gilt auch für den Live-Modus

## [Unreleased] – Kunden binden: Erfolgsgeschichten, Kündigen mit Pause, Geburtstag, Tagesform (2026-12-13)

### Neu
- Erfolgsgeschichten: Coach bittet in der Kundenakte (oder per Automatisierung) um eine Geschichte; der Kunde schreibt sie selbst unter `/kunde/erfolgsgeschichte`, wählt die Namensanzeige und willigt ein. Der Coach veröffentlicht oder blendet aus (ohne Textänderung), veröffentlichte Stimmen erscheinen auf der Coach-Website mit Hinweis zur Herkunft. Jede Änderung braucht eine neue Freigabe, Zurückziehen löscht sofort
- Abo kündigen (Coach-Abo und Selbst-Tracker-Abo): „Jetzt kündigen“ mit einem Klick (§ 312k BGB), freiwilliger Grund und Kommentar; alternativ 1–3 Monate pausieren (Restzeit als Guthaben, automatische Fortsetzung) oder einmalig 50 % Rabatt auf die nächste Monatsrechnung (nur Monatsabos, einmal je Konto); Auswertung der Gründe im Super-Admin-Dashboard
- Automatisierungen: neue Auslöser „Geburtstag des Kunden“ und „Coaching-Jubiläum (jährlich)“ mit ausgeschalteten Vorlagen, neue Aktion „Um Erfolgsgeschichte bitten“, Platzhalter {jahre}. Geburtstag in der Kundenakte oder vom Kunden selbst in den Einstellungen
- Tägliche Ein-Tipp-Abfrage „Wie geht's dir heute?“ (Stimmung, Energie, Schlaf, je 1–5) auf der Startseite der Kunden-App; 14-Tage-Verlauf unter Fortschritt und in der Kundenakte, Hinweis für den Coach bei mehreren schlechten Tagen
- Startseite, Funktionen, Preise-Text, Hilfe-Artikel (Tagesform, Erfolgsgeschichten, Kunden binden, Abo kündigen) und Funktionsvideos in Deutsch, Englisch und Türkisch
- Sicherheit: Migrationen `20261213004200`–`20261213004600`, RLS-Tests für Erfolgsgeschichten, Kündigungen, Geburtstag/Jubiläum und Tagesform

## [Unreleased] – Trainings-Werkzeuge (2026-12-13)

### Neu
- Eigene Übungsvideos: Coaches laden zu jeder Übung (auch aus der Bibliothek) ein eigenes Technik-Video hoch; Kunden sehen es im Training direkt bei der Übung. Privat gespeichert, zählt zum Speicher des Tarifs
- Übung tauschen im Training: Vorschläge des Coaches zuerst, danach ähnliche Übungen mit demselben Hauptmuskel; Coaches legen Alternativen je Übung fest
- Intervall-Timer für EMOM, AMRAP, Tabata und eigene Intervalle mit Vorlauf, Signaltönen, Vibration und Bildschirm-an; im Training und unter „Training“ → „Intervall-Timer“
- Scheiben-Rechner im Training: welche Scheiben auf jede Seite der Stange gehören, mit wählbarer Stange, Verschlüssen und vorhandenen Scheiben; Gewicht mit einem Tipp übernehmen
- Posen-Hilfe für Fortschrittsfotos: Das letzte Foto der Ansicht liegt halb durchsichtig über dem Kamerabild, mit Selbstauslöser; das Kamerabild bleibt auf dem Gerät

## [Unreleased] – Werkzeuge fürs Coaching-Geschäft (2026-12-13)

### Neu
- Rechnungsexport unter Zahlungen → „Export (DATEV/CSV)“: Rechnungen eines Monats oder Geschäftsjahres als DATEV-Buchungsstapel (EXTF 700, SKR03/SKR04, Windows-1252) oder als CSV-Liste; Stornos als Generalumkehr, Zahlungseingänge optional; Berater-/Mandantennummer und Konten in den DATEV-Einstellungen
- Dateianhänge an Support-Tickets: bis zu fünf Bilder oder PDFs je Nachricht (je 4 MB), Bilder ohne Metadaten neu gespeichert, privat abgelegt, Download nur über kurze Links; nicht abgeschickte Uploads werden automatisch gelöscht
- Feedback diktieren: Mikrofon-Knopf am Check-in-Feedback, vom Inhaber unter Einstellungen → „Diktat (Spracheingabe)“ ein- und ausschaltbar („Nur auf dem Gerät“ oder „Auch über den Browser-Dienst“), mit Datenschutzhinweis vor der ersten Nutzung; kein Audio wird gespeichert
- Bezahlte Termine (vorbereitet, noch ausgeschaltet): Termintypen mit Preis, Kunden zahlen bei der Buchung über das Stripe-Konto des Coaches; unbezahlte Reservierungen verfallen nach 35 Minuten. Erscheint erst, wenn Online-Zahlungen (Stripe Connect) für das Konto freigeschaltet sind

## [Unreleased] – Jahresrückblick (2026-12-13)

### Neu
- „Jahresrückblick“ in der Kunden-App für Selbst-Tracker und betreute Kunden: das Trainingsjahr als Story- (9:16) oder Beitragskarte (1:1) zum Teilen
- Bis zu sechs Werte: Trainings, Trainingsstunden, bewegtes Gewicht, neue Bestleistungen, längste Serie an Trainingswochen, aktive Tage, Gewohnheiten, Cardio-Einheiten und -Strecke, Ernährungstage, Check-ins, neue Abzeichen sowie die Lieblingsübung
- Nichts ist vorausgewählt; kein Körpergewicht, keine Gesundheitswerte; optional Vorname sowie Link und QR-Code
- Laufendes Jahr und Vorjahr wählbar; im Dezember und Januar Hinweis auf der Startseite
- Hilfe-Artikel, Startseite, Funktionen und Funktionsvideo in Deutsch, Englisch und Türkisch
- Sicherheit: Werte nur in der Datenbank aus den eigenen Einträgen (`year_in_review`, nur für die Person selbst), Migration `20261213004100_year_in_review.sql`, RLS-Tests

## [Unreleased] – Ernährungsziele, Fastentimer und Supplements (2026-12-13)

### Neu
- Eigene Ziele für Trainings- und Ruhetage (Carb Cycling): Trainingstag ist ein geplanter Wochentag oder jeder Tag mit eingetragenem Training; das Tagebuch zeigt „Trainingstag“ bzw. „Ruhetag“ mit passendem Ziel. Coaches setzen die Ziele auch ohne Ernährungsplan in der Kundenakte
- Adaptives Kalorienziel: einmal pro Woche ein Vorschlag aus eingetragener Zufuhr und Gewichtstrend (höchstens ±250 kcal je Woche, nie unter 1.200 kcal). Selbst-Tracker bestätigen selbst, bei Coach-Kunden bestätigt der Coach; nichts ändert sich ohne Bestätigung
- Fastentimer mit Protokollen von 12:12 bis 24 h, eigener Dauer, Startzeit-Korrektur und Verlauf; laufendes Fasten auch im Tagebuch
- Supplement-Plan nach Tageszeit und Wochentagen zum Abhaken; Coaches legen Einträge an und sehen die Einnahme der letzten 7 Tage

## [Unreleased] – Suche, Profilbilder und Einführungstour (2026-12-12)

### Neu
- Globale Suche im Coach-Portal: „Suchen …“ im Menü, Lupe auf dem Smartphone oder Strg/⌘ + K. Findet Seiten, Kunden (auch per Kundennummer), Interessenten, Trainings- und Ernährungspläne, Übungen, Rezepte und Nachrichten; nur was man ohnehin sehen darf. In der Kunden-App: Seiten und Nachrichten
- Profilbilder für Kunden: Coach lädt in der Kundenakte hoch, Kunden in ihren Einstellungen; quadratisch zugeschnitten, ohne Standortdaten, privat gespeichert; sichtbar in Kundenliste, Kundenakte, Suche und Menü der Kunden-App
- Kurze Einführungstour beim ersten Login (Coach, Kunde, Selbst-Tracker): Menü, Suche, Benachrichtigungen, Hilfe und Startliste; überspringbar und in den Einstellungen erneut startbar

## [Unreleased] – Texte passend zu Seitentiteln (2026-12-13)

### Verbessert
- Einleitungstexte auf Startseite, Funktionen, FAQ, Hilfe-Center, Ratgeber, Rechnern und Zielgruppenseiten greifen die Begriffe aus Seitentitel und Überschrift auf, in Deutsch, Englisch und Türkisch
- Jede Hilfe-Anleitung nennt unter der Überschrift, für wen sie gedacht ist und wie viele Schritte sie hat
- Die drei Rechner haben eigene Hinweistexte zur App statt eines gemeinsamen Textblocks

## [Unreleased] – Suchmaschinen-Feinschliff nach Onpage-Analyse (2026-12-13)

### Verbessert
- Eigene Seitentitel und Beschreibungen für Impressum, Datenschutz, AGB, Nutzungsbedingungen, AVV und Registrierung; Titel und Beschreibungen ohne Abschneiden in Google (per Test geprüft)
- Aussagekräftige Hauptüberschriften auf Funktionen, Preisen, FAQ, Hilfe-Center, Ratgeber und den Zielgruppenseiten
- Zielgruppenseiten (Online-Coaches, Personal Trainer, Ernährungscoaches) mit ausführlichen Abschnitten, häufigen Fragen und Links zum Ratgeber, in Deutsch, Englisch und Türkisch
- Hilfe-Anleitungen mit eindeutigen Seitentiteln; Registrierungs-Varianten zeigen Google nur noch eine Adresse
- Vorschaubilder der Funktionsvideos mit Bildbeschreibung, Ratgeber-Karten mit aussagekräftigen Linktexten

## [Unreleased] – Ratgeber und Suchmaschinen-Optimierung (2026-12-13)

### Neu
- Ratgeber unter /ratgeber mit vier Artikeln in Deutsch, Englisch und Türkisch: Online-Coaching starten, Coaching-Software auswählen, Kalorienbedarf berechnen, Check-ins im Online-Coaching (mit Inhaltsverzeichnis, häufigen Fragen und Links zu Rechnern und Funktionen); Link im Fußbereich und auf dem Kalorienrechner

### Verbessert
- Seitentitel und Beschreibungen für Google mit Suchbegriffen (Coaching-Software, Fitness-Coach-App), Überschrift der Startseite mit Suchbegriffen
- Zusatzdaten für Google: Firma mit Logo, Website, App, Hilfe-Artikel und Ratgeber-Artikel mit Brotkrümelpfad und häufigen Fragen
- Die Vercel-Adresse wird nicht mehr von Suchmaschinen aufgenommen; Sitemap mit Änderungsdatum und Ratgeber
- Vorbereitung für den Umzug auf eine eigene Domain (dauerhafte Weiterleitung der alten Adresse)

## [Unreleased] – Pakete direkt auf der Coach-Website buchen (2026-12-12)

### Neu
- „Jetzt buchen“ auf der Coach-Website: Interessenten wählen ein Paket, lesen den Vertragstext, geben ihre Daten ein und zahlen direkt über das eigene Stripe-Konto des Coaches – als Einmalzahlung oder Abo (monatlich, vierteljährlich, jährlich)
- Nach der Zahlung entstehen Kunde, aktiver Vertrag, Zahlung und Einladung automatisch; die buchende Person richtet sofort ihr Konto ein und startet ins Onboarding, eine Bestätigungs-E-Mail enthält denselben Link
- Coaches schalten die Online-Buchung je Paket frei („Auf der Website online buchbar“) und sehen alle Buchungen unter „Zahlungen“ → „Online-Buchungen“
- Folgezahlungen von Abo-Paketen erscheinen automatisch unter Zahlungen; fehlgeschlagene Abbuchungen melden sich beim Team
- Kündigen, Beenden oder Verlängern eines online gebuchten Vertrags stellt die Abbuchung in Stripe automatisch passend ein
- Vor der Zahlung geprüft: freie Plätze im Paket, Kundenlimit des Tarifs, keine Doppelbuchung derselben Adresse

## [Unreleased] – Funktionsseiten, Hilfe und Video zur Ernährung aktualisiert (2026-12-13)

### Neu
- Funktionsseite: neues Ernährungstagebuch (Lebensmitteldatenbank beim Tippen, Barcode-Scanner, Portionen, Wochenauswertung), Verbesserungen im Workout-Tracker, KI-Assistent für Check-ins (Business) und teilbare Fortschrittskarten; eigener Abschnitt für Selbst-Tracker mit Link zu den kostenlosen Rechnern
- Startseite: neue Texte und neues Kurzvideo zur Ernährung (Tagebuch und Wochenauswertung) in Deutsch, Englisch und Türkisch
- Hilfe-Center: neue Anleitungen „Barcode scannen“ und „Wochenauswertung Ernährung“, aktualisierte Screenshots und PDF-Anleitungen
- Alle öffentlichen Hilfe-Anleitungen stehen jetzt in der Sitemap

## [Unreleased] – Mahlzeitenfotos im Ernährungstagebuch (2026-12-12)

### Neu
- Kunden und Selbst-Tracker fotografieren ihren Teller direkt im Ernährungstagebuch (Kamera-Symbol an jeder Mahlzeit) oder wählen ein Bild aus der Mediathek; Notiz und Mahlzeit lassen sich nachträglich ändern
- Coaches sehen die Fotos in der Kundenakte (Bereich Ernährung, eigene Seite „Mahlzeitenfotos“ mit den letzten 60 Tagen), kommentieren direkt am Foto, Kunden antworten; Fotos ohne Kommentar sind markiert
- Benachrichtigungen ohne Inhalte: Coach höchstens einmal pro Kunde und Tag bei neuen Fotos, Kunde bei neuem Kommentar
- Datenschutz: Fotos liegen privat (Abruf nur über kurzlebige Links), werden im Browser verkleinert und auf dem Server ohne Metadaten wie Aufnahmeort neu gespeichert; nur der Kunde selbst kann Fotos löschen
- Hilfe-Center: zwei neue Anleitungen (Selbst-Tracker/Kunden und Coach) in Deutsch, Englisch und Türkisch

## [Unreleased] – Vorlagen-Bibliothek für Coaches (2026-12-12)

### Neu
- Vorlagen-Bibliothek im Coach-Portal (Menü „Vorlagen-Bibliothek“, ab Professional): 8 fertige Trainingspläne (Ganzkörper Einsteiger im Studio und zuhause, Oberkörper/Unterkörper, Push/Pull/Beine, 4-Wochen-Kraftblock mit Entlastungswoche, Fettabbau-Zirkel mit Ausdauer, Unterkörper- und Po-Fokus, Mobilität und Rücken) und 4 Ernährungspläne (Fettabbau 1.800 kcal, Muskelaufbau 3.000 kcal mit Trainings- und Ruhetag, vegetarisch 2.000 kcal, mediterran 2.100 kcal)
- Vorschau jedes Plans mit allen Tagen, Übungen, Sätzen und Pausen bzw. Mahlzeiten, Mengen und aus der Grunddatenbank berechneten Nährwerten
- „Als Vorlage übernehmen“ legt den Plan mit einem Klick als veröffentlichte, frei bearbeitbare Vorlage an – sofort zuweisbar; Lebensmittel werden aus der Grunddatenbank übernommen und bei erneuter Übernahme wiederverwendet
- „Aus Bibliothek starten“ auf den Seiten Training und Ernährung; der Onboarding-Schritt „Erstes Programm“ führt direkt in die Bibliothek
- Alle Inhalte in Deutsch, Englisch und Türkisch; neuer Hilfe-Artikel „Vorlagen-Bibliothek“

## [Unreleased] – Erfolge und Abzeichen (2026-12-12)

### Neu
- „Erfolge“ in der Kunden-App für Selbst-Tracker und betreute Kunden: 55 Abzeichen in 10 Bereichen – Trainings, Trainingswochen in Folge, Bestleistungen, bewegtes Gewicht, Gewohnheiten, Cardio-Einheiten und -Strecke, Check-ins, Tage im Ernährungstagebuch und Tagebuch-Serie
- Fortschrittsbalken zum nächsten Abzeichen, Datum je erreichtem Abzeichen, „Neu“-Markierung
- Hinweis auf der Startseite und eine Benachrichtigung, sobald neue Abzeichen erreicht sind
- Kundenakte: Coaches sehen die zuletzt erreichten Abzeichen ihrer Kunden
- Abzeichen bleiben dauerhaft; kein Körpergewicht, keine Gesundheitswerte, keine Rangliste
- Hilfe-Artikel, Startseite, Funktionen und Funktionsvideo in Deutsch, Englisch und Türkisch
- Sicherheit: Freischalten nur in der Datenbank aus den eigenen Einträgen, Migration `20261212006000_achievements.sql`, RLS-Tests

## [Unreleased] – Trainings-Tracking verbessert (2026-12-12)

### Behoben
- Versehentlich hinzugefügte Übungen lassen sich im laufenden Training wieder entfernen (Mülleimer oben rechts an der Übung; mit Rückfrage, sobald Werte eingetragen sind). Bereits gespeicherte Sätze werden dabei auch auf dem Server gelöscht.
- Übungsauswahl im Training schließt sich nach dem Hinzufügen und zeigt „Im Training“ bzw. „2× im Training“ an jeder Übung – so landet dieselbe Übung nicht mehr unbemerkt mehrfach im Training
- Trainingsseite zeigt ein auf dem Gerät laufendes Training auch dann mit „Training fortsetzen“, wenn der Server es noch nicht kennt (z. B. nach „Zurück“ im Browser oder bei schlechtem Empfang); so wird nicht aus Versehen ein zweites, leeres Training gestartet
- Smartphone: Seiten und Fenster lassen sich nicht mehr seitlich verschieben. Ursache war vor allem das automatische Hineinzoomen des iPhones beim Antippen kleiner Eingabefelder (Felder haben auf Touch-Geräten jetzt mind. 16 px Schrift); außerdem Überstände in Kundenprofil (Coach), Interessenten-Auswertung und Fortschrittsbericht behoben

## [Unreleased] – Kostenlose Fitness-Rechner (2026-12-12)

### Neu
- Kostenlose Rechner auf der Website unter „Kostenlose Rechner“ (/rechner), ohne Anmeldung, in Deutsch, Englisch und Türkisch: Kalorienbedarf (Grund- und Gesamtumsatz, Ziele zum Abnehmen, Halten und Muskelaufbau), Makros (Protein, Fett, Kohlenhydrate) und Körperfett (Maßband-Methode der US Navy)
- Vom Kalorienrechner direkt zum Makrorechner mit übernommenen Werten
- Berechnung nur im Browser, nichts wird gespeichert; Hinweis, dass die Ergebnisse keine ärztliche Beratung ersetzen
- Kostenlose Testphase direkt vom Ergebnis aus starten

## [Unreleased] – Funktionsvideos auf der Startseite (2026-12-12)

### Neu
- Kurze, stumme Videos zu den Funktionen der Startseite (6 für Coaches, 5 für Selbst-Tracker) in Deutsch, Englisch und Türkisch: Vorschaubild auf der Karte, Video im Dialog, auf dem Smartphone im Hochformat
- Aufgenommen mit Beispieldaten in der lokalen App (`scripts/videos`)
- iPhone-App vom Home-Bildschirm: Kopfzeile und Menü liegen nicht mehr unter der Statusleiste

## [Unreleased] – Hilfe-Center und Sprachauswahl (2026-12-12)

### Neu
- Hilfe-Center unter „Hilfe“: 70 einfache Schritt-für-Schritt-Anleitungen mit Screenshots für Selbst-Tracker und Kunden, Coaches und (nur für Super-Admins mit 2FA) den Admin-Bereich, in Deutsch, Englisch und Türkisch
- Suche über alle Anleitungen (findet auch ohne Umlaute), Vor/Zurück und verwandte Anleitungen
- Jeder Bereich als PDF-Bedienungsanleitung zum Herunterladen (in der gewählten Sprache)
- „?“ in der App führt direkt zur passenden Anleitung der aktuellen Seite
- Sprachauswahl (Deutsch, English, Türkçe) in der Kopfzeile der Website und auf Anmelde-/Registrierungsseiten

### Behoben
- Gewohnheiten mit Zielwert liefen auf dem Smartphone aus der Karte heraus
- Selbst-Tracker sahen beim Training den Hinweis „Dein Coach hat dir noch keinen Trainingsplan freigegeben“

## [Unreleased] – Gutscheincodes (2026-12-12)

### Neu
- Gutscheincodes für Aktionen und Influencer: Super-Admin legt Rabattcodes an und sieht je Code Einlösungen, laufende Abos und Umsatz
- Einlösen per Link (z. B. `/?code=AI1LAUNCH` oder `/g/AI1LAUNCH`) oder im Feld auf der Abo-Seite; der Rabatt wird beim Abschluss automatisch angewendet

## [Unreleased] – Teilbare Fortschrittskarten (2026-12-12)

### Neu
- Fortschritt teilen: Bild im A-I-1-Look als Story (9:16) oder Beitrag (1:1), z. B. „−5 kg in 8 Wochen“
- Du wählst selbst, was zu sehen ist (Gewichtsveränderung, Trainings, Trainingswochen in Folge, Gewohnheiten, Cardio) – nichts ist vorausgewählt
- Optional Vorname sowie Link mit QR-Code (für Selbst-Tracker der persönliche Empfehlungslink)
- Teilen direkt aus der App (z. B. in die Instagram-Story) oder Herunterladen

## [Unreleased] – Empfehlungsprogramm und Onboarding (2026-12-12)

### Neu
- Empfehlen: eigener Link mit QR-Code; Geworbene testen 14 statt 7 Tage, Werbende erhalten pro Empfehlung mit Abo einen Gratismonat als Guthaben
- Checkliste „Deine ersten Schritte“ für neue Coaches und Selbst-Tracker
- Erinnerungs-E-Mails an Tag 3 und kurz vor Ende der Testphase

## [Unreleased] – Rechtstexte für Selbst-Tracker, Stufe 6 (2026-12-11)

### Neu
- Nutzungsbedingungen für Selbst-Tracker und Widerrufsbelehrung mit Muster-Widerrufsformular
- Datenschutzerklärung ergänzt um den persönlichen Bereich und „Coach finden“
- Selbst-Tracker stimmen bei der Registrierung den Nutzungsbedingungen zu
- Bestellbestätigung per E-Mail nach Abschluss eines Nutzer-Abos

## [Unreleased] – Übernahme und Datenimport, Stufe 5 (2026-12-11)

### Neu
- Nach beidseitiger Zustimmung übernimmt der Coach die Person mit ihrer Kennung
- Die Person wählt, welche Daten aus ihrem persönlichen Bereich in die Betreuung kopiert werden
- Ein laufendes Nutzer-Abo wird während der Betreuung pausiert; die bezahlte Restzeit wird gutgeschrieben
- Betreuung beenden (Coach oder Person): das Abo läuft danach weiter oder kann mit anteiliger Erstattung gekündigt werden

## [Unreleased] – Coach anfragen, Stufe 4 (2026-12-11)

### Neu
- Premium-Nutzer fragen einen Coach direkt aus dem Steckbrief an
- Coaches sehen Anfragen unter „Anfragen“ und schlagen einen Termin für ein Kennenlerngespräch per Videocall vor
- Nutzer nehmen den Termin an (mit Kalendereintrag) oder wünschen einen anderen
- Nach dem Gespräch stimmen beide der Zusammenarbeit zu

## [Unreleased] – Coach finden, Stufe 3 (2026-12-11)

### Neu
- Coaches (ab Professional) legen einen Steckbrief mit Foto, optionalem 1-Minuten-Video und freien Plätzen an
- Jeder Steckbrief wird vor der Veröffentlichung im Super-Admin geprüft
- Nutzer mit Premium-Abo sehen unter „Coach finden“ alle freigegebenen Coaches mit freien Plätzen (sobald mindestens 5 sichtbar sind)

## [Unreleased] – Nutzer-Abos, Stufe 2 (2026-12-11)

### Neu
- Drei Abos für Selbst-Tracker: Basic, Plus und Premium (Preise folgen nach Freigabe)
- 7 Tage kostenlos testen im Umfang von Basic, ohne Zahlungsdaten
- Seite „Mein Abo“ mit Vergleich, Abschluss und Verwaltung; gesperrte Bereiche zeigen, welches Abo sie enthält
- Nach Ablauf bleiben alle Daten sichtbar und exportierbar, nur neue Einträge sind gesperrt

## [Unreleased] – Selbst-Tracker, Stufe 1 (2026-12-11)

### Neu
- Registrierung mit Auswahl „Selbst tracken“ oder „Als Coach arbeiten“ (zunächst ausgeschaltet, Freischaltung im Super-Admin)
- Persönlicher Bereich für Selbst-Tracker: Training, Ernährung, Fortschritt, Gewohnheiten und Cardio ohne Coach
- Eigene Kennung je Konto in den Einstellungen (für die spätere Zuordnung zu einem Coach)

## [Unreleased] – Muskelbilder für Übungen (2026-12-11)

### Neu
- Für alle 260 Übungen der Bibliothek ein Bild mit Primärmuskel (gold) und Hilfsmuskeln (gold schraffiert), Vorder- und Rückansicht und Hauptlogo – auf Deutsch, Englisch und Türkisch
- Coach-Portal: Bild auf der Übungsseite, Download je Sprache
- Kunden-App: „Muskeln anzeigen“ je Übung im Training

## [Unreleased] – Markenauftritt A-I-1 by VYRON (2026-12-10)

### Geändert
- Neuer offizieller Produktname „A-I-1 by VYRON“ mit Slogan „ONE BRAND. ONE VISION. ONE SYSTEM.“ und Werbeslogan „Dein gesamtes Coaching. Ein System.“
- Freigegebene Logos auf Startseite, Anmeldung, Navigation, mobiler Ansicht, Druck-/PDF-Ansichten, App-Icons und Favicons
- Android-App-Icon im runden Zuschnitt (maskable)
- Gebrandete Anmelde-E-Mails (Bestätigung, Passwort, Einladung, Anmeldelink, E-Mail-Wechsel, Code) auf Deutsch
- Alle E-Mails (Anmeldung und App) im dunklen Schwarz-Gold-Design, auch im Darkmode von Gmail (iOS) und Apple Mail

## [Unreleased] – Markenauftritt VYRON A-I-1 (2026-12-10)

### Geändert
- Neuer Produktname „VYRON A-I-1“ mit finalem Logo, App-Icons und Vorschaubild für soziale Netzwerke

## [Unreleased] – Phase 34: Deployment-Vorbereitung (2026-12-10)

### Hinzugefügt
- Öffentliche Systemstatusseite und Health-Check für Uptime-Monitoring
- Zwei-Faktor-Einrichtung auch für Konten ohne eigenen Arbeitsbereich
- Prüfskript für Umgebungsvariablen vor dem Deployment
- Automatische Prüfungen (CI) bei jeder Änderung
- Einladungen für Kunden und Teammitglieder werden zusätzlich per E-Mail verschickt
- Separat aktivierbare Demo-Umgebung mit fiktiven Daten

## [Unreleased] – Phase 33: Fehlerbehebung und Lücken (2026-12-10)

### Hinzugefügt
- Coach-Dashboard mit allen Kennzahlen, Zeitraumfilter und persönlich anpassbaren Bereichen
- Kundengruppen, Sammelaktionen und benutzerdefinierte Felder in der Kundenverwaltung
- QR-Code für Einladungslinks
- Kundenübergabe an andere Coaches und Co-Coaches
- Digitaler Anamnesebogen für neue Kunden (freiwillige Gesundheitsangaben nur mit Einwilligung)
- Support-Tickets mit Antworten des Plattform-Supports und Benachrichtigung

## [Unreleased] – Phase 32: Gesamttests (2026-12-10)

### Verbessert
- Barrierefreiheit: Bedienelemente und Links besser beschriftet bzw. erkennbar, Tabellen per Tastatur scrollbar
- Automatisierte Barrierefreiheitsprüfung für öffentliche Seiten, Coach- und Kundenbereich

## [Unreleased] – Phase 31: Sicherheitsprüfung (2026-12-10)

### Sicherheit
- Rate Limits nutzen eine nicht fälschbare Client-IP (konfigurierbare Proxy-Kette)
- Strengere Prüfung von Weiterleitungszielen
- Interne Datenbankfunktionen sind ohne Anmeldung nicht mehr aufrufbar

## [Unreleased] – Phase 30: Datenschutzfunktionen (2026-12-10)

### Hinzugefügt
- Vollständiger Datenexport für Nutzer und Kundendatenexport für das Team (JSON)
- Kunden endgültig löschen inklusive Dateien, mit Bestätigung und Protokoll
- Datenschutzanfragen der Kunden für Coaches (Bereich „Datenschutz“)
- Übersicht und Widerruf von Einwilligungen in den Einstellungen; Nachweis der Zustimmung bei Registrierung
- Automatische Löschung abgelaufener Betriebsdaten nach konfigurierbaren Fristen

### Sicherheit/Datenschutz
- Kunden mit ausgestellten Rechnungen können wegen gesetzlicher Aufbewahrung nicht gelöscht werden (stattdessen archivieren)

## [Unreleased] – Phase 29: Öffentliche Website (2026-12-10)

### Hinzugefügt
- Neue Seiten: Funktionen, Zielgruppen, Preise mit Tarifvergleich, FAQ, Hilfe-Center, Über uns, Kontakt, Neuerungen, Kündigung, Widerruf
- Kontaktformular mit Spam- und Missbrauchsschutz; Anfragen im Super-Admin-Bereich
- Suchmaschinenoptimierung: Seitentitel, Beschreibungen, Canonical-Links, Open-Graph-Bild, Sitemap, strukturierte Daten

## [Unreleased] – Phase 28: KI-Assistent vorbereitet (2026-12-10)

### Hinzugefügt
- Integrationspunkt und Schutzregeln (Ablehnung medizinischer/Substanz-Anfragen, Pseudonymisierung) – Modul bleibt ohne freigegebenen Anbieter deaktiviert
- Hinweis in den Einstellungen, dass keine Daten an KI-Dienste übertragen werden

## [Unreleased] – Phase 27: PWA und Benachrichtigungen (2026-12-10)

### Hinzugefügt
- Service Worker mit Offline-Seite, automatischer Update-Erkennung und Versionsanzeige
- Installationshinweis für Android und iOS
- Web-Push-Benachrichtigungen (VAPID) mit generischen Texten, je Gerät aktivierbar
- Benachrichtigungseinstellungen je Kategorie (E-Mail, Push) und persönliche Ruhezeiten mit Zeitzone
- In-App-Hinweis bei neuen Chat-Nachrichten (ohne Inhalt)
- 6 RLS-Tests, E2E-Ablauf PWA und Einstellungen

### Sicherheit/Datenschutz
- Service Worker speichert keine Seiten oder Nutzerdaten; Push-Abo des Geräts wird beim Abmelden entfernt

## [Unreleased] – Phase 26: Super-Admin-Bereich (2026-12-10)

### Hinzugefügt
- Plattform-Übersicht mit Kennzahlen (Organisationen, Benutzer, Abos, MRR/ARR nur aus freigegebenen Preisen, Speicher, Fehler)
- Organisationen und Benutzer verwalten: Suche, Sperren/Entsperren mit Pflichtbegründung, individuelle Limits und Zusatzfunktionen
- Systemstatus, Integrationsstatus, Wartungsmodus, Ankündigungen, Rabattcodes-Schalter, Feature Flags
- Audit-Log und datensparsames Fehlerprotokoll, Übersicht der Datenschutzanfragen
- 6 RLS-Tests, E2E-Ablauf Super-Admin (2FA, Organisationen, Sperre, Ankündigung)

### Sicherheit
- Super-Admin-Rechte in der Datenbank nur noch mit abgeschlossener 2FA (aal2)
- Gesperrte Konten werden abgemeldet und können sich nicht mehr anmelden

## [Unreleased] – Phase 25: Kunden-App (2026-12-10)

### Hinzugefügt
- Untere Navigationsleiste auf Smartphones, übersichtliches Menü für weitere Module
- Neue Startseite: Schnellzugriff, heutiges Training, heutige Ernährung, nächster Check-in, Fortschritt, Gewohnheiten, Hinweise
- Aufgabenseite für Kunden (offen/erledigt)

## [Unreleased] – Phase 24: Statistiken und Berichte (2026-12-10)

### Hinzugefügt
- Statistikseite mit Kunden-, Umsatz-, Beteiligungs-, Termin- und Teamkennzahlen, Monatsentwicklung, Zeitraumwahl, CSV-Export und Druckansicht
- Statusverlauf der Kunden als Grundlage für Kündigungsquote und Kundenbindung
- Kundenbericht (Wochen-, Monats-, Abschlussbericht) für Coach und Kunde
- 6 RLS-/Integrationstests, 2 Unit-Tests, E2E-Ablauf Statistiken

## [Unreleased] – Phase 23: Dokumentenbibliothek (2026-12-10)

### Hinzugefügt
- Bibliothek für Dateien/PDFs, Artikel, Links und Videos mit Kategorien, Tags, Suche und Filtern
- Zielgruppen (alle Kunden, ausgewählte Kunden/Gruppen, nur Team), zeitgesteuerte Freigabe, Lesebestätigung
- Automatische Versionierung veröffentlichter Inhalte, Lesestatus je Empfänger
- Kunden-App „Dokumente“
- 6 RLS-/Integrationstests, 2 Unit-Tests, E2E-Ablauf Bibliothek

## [Unreleased] – Phase 22: Automatisierungen (2026-12-10)

### Hinzugefügt
- Automatisierungen mit 11 Auslösern und 5 Aktionsarten, Vorlagen je Organisation, eigene Regeln (Tariffunktion)
- Job-Queue mit Duplikatschutz, Wiederholungen, Ruhezeiten und Protokoll; Systemjob `/api/jobs/run`
- Benachrichtigungszentrale für Team und Kunden; E-Mail-Versand über SMTP (generische Betreffzeilen)
- 10 RLS-/Integrationstests, 2 Unit-Tests, E2E-Ablauf Termin-Erinnerung

## [Unreleased] – Phase 21: Coaching-Zahlungen (2026-12-10)

### Hinzugefügt
- Forderungen, Zahlungseingänge, Erstattungen, Stornos; Übersicht mit Kennzahlen
- Rechnungen mit fortlaufender Nummer, Steuer-/Kleinunternehmerausweis und Druckansicht (Vorlage, steuerlich prüfen)
- Zahlungseinstellungen inkl. Bankverbindung; Kunden-App „Zahlungen“
- Stripe Connect vorbereitet (eigenes Konto des Coaches, Zahlungslinks, Erstattungen, Connect-Webhook) – nicht freigeschaltet
- Kunden-App blendet Module nach Tarif aus
- 14 RLS-/Integrationstests, 3 Unit-Tests, E2E-Ablauf Zahlungen

## [Unreleased] – Phase 20: Abo und Tarife (2026-12-10)

### Hinzugefügt
- Tarife mit Limits und Funktionsumfang, im Super-Admin-Bereich pflegbar (Preise bewusst nicht festgelegt)
- 14-tägige Testphase, Kulanzzeit bei Zahlungsausfall, Limits in der Datenbank erzwungen
- Abo-Seite mit Nutzung, Tarifen, Stripe Checkout und Kundenportal (nur Testmodus), Rechnungen, Hinweisbanner
- Zusatzmodule je Tarif freigeschaltet
- Stripe-Webhook mit Signaturprüfung, Idempotenz und Reihenfolge-Schutz
- 13 RLS-/Integrationstests, E2E-Ablauf Abo-Seite

## [Unreleased] – Phase 10: Verträge und Pakete (2026-12-10)

### Hinzugefügt
- Coaching-Pakete mit Preis, Laufzeit, Fristen, Testphase, Verlängerung, Leistungen und Kundenlimit
- Vertragsvorlagen mit Platzhaltern und Muster (Entwurf, rechtlich zu prüfen), Versionierung und Prüfvermerk
- Verträge: Entwurf mit Vorschau, Versand mit festgeschriebenem Text und Prüfsumme, digitale Bestätigung durch den Kunden, Kündigung mit berechnetem Ende, Verlängerung, Beenden, Protokoll, Druckansicht
- Angebote an Interessenten (Paketauswahl), Verträge in Kundenakte und Kunden-App
- 8 RLS-Tests, 3 Unit-Tests, E2E-Ablauf Verträge

## [Unreleased] – Phase 9: Interessenten (2026-12-10)

### Hinzugefügt
- Öffentliche Bewerbungsformulare mit eigenen Fragen, Einwilligung, Volljährigkeit, Warteliste und Spamschutz
- Erstgespräch-Buchung direkt nach der Bewerbung (Einmal-Token, freie Zeiten aus dem Kalender)
- Pipeline (Spalten/Liste), Verlauf, Wiedervorlagen, Zuständigkeit, Quellen, Umwandlung in Kunden
- E-Mail-Vorlagen (Versand über das eigene Mailprogramm), Empfehlungscodes, Auswertung
- Termine können einem Interessenten zugeordnet werden
- 12 RLS-Tests, E2E-Ablauf Interessenten

## [Unreleased] – Phase 8: Kalender (2026-12-10)

### Hinzugefügt
- Termintypen, wöchentliche Verfügbarkeit, Abwesenheiten
- Coach-Wochenkalender, Termine mit Serien, Status und Serien-Absage
- Online-Buchung durch Kunden, Absage/Verschiebung innerhalb der Frist, ICS-Export
- Doppelbuchungsschutz per Exclusion-Constraint
- Nächste Termine und ungelesene Nachrichten auf Dashboard und Kunden-Startseite
- 7 RLS-Tests, 7 Unit-Tests, E2E-Ablauf Kalender

### Geändert
- Login-Limit pro Konto zählt nur noch Fehlversuche

## [Unreleased] – Phase 7: Nachrichten (2026-12-10)

### Hinzugefügt
- Direktchats Kunde ↔ zugewiesene Coaches, Gruppenchats und Ankündigungskanäle
- Text, Sprachnachrichten, Bilder, Videos, PDFs; Verknüpfung mit Trainingsplan, Ernährungsplan oder Check-in
- Antworten, Bearbeiten/Löschen nach festen Regeln (24 h, Moderation durch Inhaber), Ungelesen-Zähler, Stummschalten, Suche, Lesebestätigungen, Archiv
- Textbausteine, Willkommensnachricht, Abwesenheitsnotiz, Geschäftszeiten
- Echtzeit über Supabase Realtime mit Polling-Rückfallebene
- 13 RLS-Tests, E2E-Ablauf Nachrichten

### Geändert
- Dateiablage: Dateien gehören entweder zu einem Kunden oder zu einer Unterhaltung (`files.conversation_id`, Pfad `<org>/conversations/<id>/…`)

## [Unreleased] – Phase 6: Gewohnheiten und Aktivitäten (2026-12-10)

### Hinzugefügt
- Gewohnheiten mit Wochentagen oder Wochenziel, Zielwerten, optionalen Serien, Pausieren, Coach-Kommentaren
- Cardio-/Aktivitätstracking: Coach plant, Kunde erfasst oder erledigt geplante Einheiten
- 5 RLS-Tests, 6 Unit-Tests, E2E-Ablauf

## [Unreleased] – Phase 5: Fortschritt (2026-12-10)

### Hinzugefügt
- Messwerte (inkl. eigener Messwerte), automatische Übernahme von Körpermaßen aus Check-ins
- Verlaufsdiagramm mit Zeiträumen, Tag/Woche/Monat/Jahr, gleitendem Durchschnitt und Zielverlauf
- Ziele, CSV-Export, Druckbericht
- Fortschrittsbilder mit Vergleich (nebeneinander mit synchronem Zoom, Slider) und Veröffentlichungs-Einwilligung
- 5 RLS-Tests, 6 Unit-Tests, E2E-Ablauf Fortschritt

### Geändert
- Login-Rate-Limit zweistufig: 30/min pro IP und 10/15 min pro Konto

## [Unreleased] – Phase 4: Check-ins (2026-12-10)

### Hinzugefügt
- Private Dateiablage (Supabase Storage) mit Metadaten-Tabelle, Typprüfung per Magic Bytes, EXIF-Entfernung, Signed URLs
- Check-in-Vorlagen mit 9 Fragetypen und 25 vordefinierten Fragen, Standardvorlage
- Zeitpläne je Kunde, Einzelanforderung, Eingang mit Filtern, Vergleich mit vorherigem Check-in
- Feedback als Text, Sprachaufnahme oder Video; Aufgaben aus Check-ins; Rücksprache-Markierung
- Kunden-App: Check-ins ausfüllen (Entwurf, Fotos, Gesprächswunsch), Historie, Feedback
- 7 RLS-Tests, 9 Unit-Tests, E2E-Ablauf Check-in

## [Unreleased] – Phase 3: Ernährung (2026-12-10)

### Hinzugefügt
- Lebensmittel (eigene + Open Food Facts mit Quellenangabe), Rezepte mit automatischer Nährwertberechnung
- Ernährungsplan-Builder mit Tagestypen, Mahlzeiten, Alternativen, Zielwerten, Versionierung, Druckansicht, Einkaufsliste
- Zuweisung und Coach-Feedback im Kundenprofil
- Ernährungstracker für Kunden: Protokoll, Plan übernehmen, Barcode, Favoriten, Wasser, gespeicherte Mahlzeiten, Einstellungen
- 8 RLS-Tests, 6 Unit-Tests, E2E-Ablauf Ernährung

## [Unreleased] – Phase 2: Training (2026-12-10)

### Hinzugefügt
- Übungsbibliothek (260 eigene Übungen), eigene Übungen mit Video-Link
- Trainingsplan-Builder mit Wochen/Tagen, Drag-and-drop, Autosave, Versionierung, Vorlagen, Druckansicht
- Zuweisung von Programmen an Kunden (optional als individuelle Kopie)
- Workout-Tracker für Kunden inkl. Offline-Erfassung (IndexedDB) und Synchronisierung, Pausen-Timer, Rekorde, Historie
- Unit-Tests für Rekord-/Statistiklogik und Plan-Kalender, E2E-Test für den kompletten Trainingsablauf inkl. Offline-Satz

## [Unreleased] – Phase 1 (2026-12-10)

### Hinzugefügt
- Projektgrundlage: Next.js 16, TypeScript strict, Tailwind 4, Supabase
- Datenmodell: Organisationen, Rollen, Berechtigungen, Kunden-CRM, Einladungen, Aufgaben, Audit, Einwilligungen
- Row Level Security mit 26 Integrationstests
- Authentifizierung inkl. E-Mail-Verifizierung, Passwort-Reset und TOTP-2FA
- Coach-Bereich: Dashboard, Kunden, Aufgaben, Team, Einstellungen
- Kunden-App: Startseite, Einstellungen
- Designsystem Schwarz-Gold, i18n DE/EN, zentrales Branding (Arbeitstitel „VYRON Coaching Suite“)
- Öffentliche Startseite, Rechtstext-Entwürfe, robots/sitemap/Manifest
- E2E-Tests (Playwright, Desktop + Mobile)
