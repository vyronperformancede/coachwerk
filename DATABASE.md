# Datenbank

PostgreSQL (Supabase). Alle Änderungen ausschließlich über `supabase/migrations/*.sql`.

## Migrationen

| Datei | Inhalt |
|---|---|
| `20261210000050_api_default_privileges.sql` | Standardrechte der API-Rollen in `public` wie im lokalen Stack (neue Cloud-Projekte vergeben sie nicht mehr automatisch) |
| `20261210000100_foundation.sql` | Profile, Plattform-Admins, Organisationen, Mitglieder, Rollen/Berechtigungen, Hilfsfunktionen, Audit-Log, Einwilligungen, Datenschutzanfragen, System-Einstellungen, Feature Flags, Admin-Ausnahmezugriffe |
| `20261210000200_permissions_seed.sql` | Berechtigungskatalog + Standardrechte je Rolle |
| `20261210000300_clients_crm.sql` | Kunden, Zuweisungen, Notizen, Gruppen, benutzerdefinierte Felder, Einladungen, Aufgaben |
| `20261210000400_app_rpc.sql` | RPCs: `my_permissions`, `peek_invitation`, `is_slug_available`, `coach_dashboard_stats`, `log_event` |
| `20261210000500_training.sql` | Übungen (global/Org), Medien, Alternativen, Programme, Versionen, Wochen, Tage, Planübungen, Zuweisungen, Sessions, Sätze, persönliche Rekorde (Trigger, e1RM nach Epley), RPCs für Versionierung |
| `20261210000510_exercise_library.sql` | 260 Bibliotheksübungen (generiert aus `supabase/seed-data/exercises/*.txt` via `scripts/build-exercise-seed.mjs`) |
| `20261210000700_files_storage.sql` | Privater Bucket `client-files`, Tabelle `files` (Metadaten, Zweck, Status), Storage-Policies über die Metadaten |
| `20261210000710_checkins.sql` | Check-in-Vorlagen + Fragen, Zeitpläne, Check-ins (Fragen-Snapshot, Status), Antworten, Anhänge, Feedback; RPCs `save_checkin_template`, `request_checkin`, `sync_due_checkins`, `submit_checkin`, `generate_due_checkins` (nur service_role) |
| `20261210000800_progress.sql` | Eigene Messwert-Definitionen, Messwerte (Quelle manuell/Check-in/Import, Methode), Ziele, Fortschrittsbilder (Veröffentlichungs-Einwilligung), Trigger Check-in → Messwerte |
| `20261210000900_habits_activities.sql` | Gewohnheiten, Protokoll, Coach-Kommentare, Aktivitäten (Planung durch Team, Durchführung durch Kunde – per Trigger getrennt) |
| `20261210001000_messaging.sql` | Unterhaltungen (direkt/Gruppe/Ankündigung), Mitglieder (Anzeigename-Snapshot), Lesestand, Nachrichten (Antwort, Anhang, Verknüpfung, System), Textbausteine, Einstellungen (Geschäftszeiten, Abwesenheit, Willkommen); `files` um Unterhaltungen erweitert; RPCs `ensure_direct_conversation`, `create_group_conversation`, `update_conversation`, `add_conversation_members`, `remove_conversation_member`, `edit_message`, `delete_message`, `mark_conversation_read`, `set_conversation_muted`, `my_unread_counts`; Realtime-Publikation für `messages` |
| `20261210001100_calendar.sql` | Termintypen, Verfügbarkeitsregeln, Abwesenheiten, Termine (Exclusion-Constraint gegen Überschneidungen je Gastgeber, `blocked_until` inkl. Puffer); RPCs `bookable_hosts`, `available_slots`, `book_appointment`, `client_cancel_appointment`, `client_reschedule_appointment`; Hilfsfunktion `private.user_has_permission` |
| `20261210001200_leads.sql` | Bewerbungsformulare (Fragen als JSON, Warteliste, Erstgespräch-Typ/Gastgeber), Empfehlungscodes, Interessenten (Status-Enum `lead_status`, Antworten, Einwilligung, Buchungs-Token nur als SHA-256-Hash), Verlauf, E-Mail-Vorlagen, `appointments.lead_id`; RPCs `public_lead_form`, `public_lead_forms`, `submit_lead`, `lead_available_slots`, `lead_book_call` (anon), `convert_lead`, `lead_stats` |
| `20261210001300_contracts.sql` | Vertragsvorlagen (Version, Prüfvermerk), Coaching-Pakete, Verträge (Status-Enum `contract_status`, Text-Snapshot + SHA-256, Bestätigung, Kündigung), Vertragsprotokoll; FKs `clients.package_id`/`leads.package_id`; RPCs `send_contract`, `accept_contract`, `withdraw_contract`, `contract_cancel_date`, `cancel_contract`, `renew_contract`, `end_contract`, `process_contract_lifecycle` (nur service_role) |
| `20261210001400_billing.sql` | Tarife, Preise, Abos, Stripe-Ereignisse, Sonderregelungen je Organisation, Tariflimits in der DB |
| `20261210001500_coaching_payments.sql` | Forderungen, Zahlungen, Rechnungen mit Nummernkreis, Zahlungskonten (Connect vorbereitet) |
| `20261210001600_automations.sql` | Automatisierungen, Läufe, Benachrichtigungen, E-Mail-Outbox |
| `20261210001700_library.sql` | Bibliothek: Einträge, Zielgruppen, Versionen, Lesebestätigungen; Dateien mit Bibliotheksbezug |
| `20261210001800_reporting.sql` | Kundenstatusverlauf, RPCs `org_report`, `client_report` |
| `20261210001900_admin.sql` | `is_super_admin` mit aal2, Admin-Lesezugriff auf Audit-Log/Datenschutzanfragen, `error_events`, Systemhinweise (`system_notice`), Audit-Trigger für Systemeinstellungen/Feature Flags/Sonderregelungen, RPCs `admin_platform_stats`, `admin_list_organizations`, `admin_set_organization_status`, `admin_list_users`, `admin_set_user_lock`, `admin_system_status`, `my_account_locked` |
| `20261210002000_notifications_push.sql` | Benachrichtigungseinstellungen (Kanäle je Kategorie, Ruhezeiten, Zeitzone), Push-Abonnements, Push-Warteschlange; RPCs `register_push_subscription`, `claim_push_outbox`/`complete_push` (nur service_role); Trigger: Benachrichtigung → Push, E-Mail-Einstellungen, neue Chat-Nachricht → Benachrichtigung, gelesen → erledigt |
| `20261210002300_security_hardening.sql` | anon-Ausführungsrechte entzogen, Default-Privileges für neue Funktionen |
| `20261210002400_handover_anamnesis_support.sql` | RPC `reassign_client`; `onboarding_forms`, `onboarding_responses` (Gesundheitsangaben nur mit Einwilligung); `support_tickets`, `support_messages`, RPCs `create_support_ticket`, `reply_support_ticket`, `run_retention_support` |
| `20261210002500_dashboard.sql` | `profiles.dashboard_widgets`, RPC `coach_dashboard_extra` (SECURITY INVOKER, zählt nur RLS-sichtbare Daten) |
| `20261210002200_privacy.sql` | Einwilligungsnachweis bei Registrierung, Schutz-Trigger für Einwilligungen/Datenschutzanfragen, RPCs `audit_client_export`, `delete_client` (gesperrt bei Rechnungen), `run_retention`, `claim_stale_pending_files`, Systemeinstellung `privacy.retention` |
| `20261210002100_contact.sql` | Kontaktanfragen der Website; RPCs `submit_contact_request` (anon, gedrosselt), `admin_open_contact_requests` |
| `20261210002600_invitation_email.sql` | `email_outbox.to_email`/`locale` für Empfänger ohne Konto (Einladungen), Einladungslink wird nach Versand entfernt |
| `20261210000600_nutrition.sql` | Lebensmittel (Org/kundeneigen, Quelle), Rezepte + Zutaten, Ernährungspläne + Versionen, Tagestypen, Mahlzeiten, Einträge (mit Alternativen), Zuweisungen, Protokoll (Nährwert-Snapshots), Wasser, Coach-Feedback, Einstellungen (Allergien nur mit Einwilligung), Favoriten, gespeicherte Mahlzeiten, RPCs für Versionierung |
| `20261217000100_coach_substitutions.sql` | Urlaubsvertretung: `coach_substitutions` (Zeitraum, Umfang Chat/Check-ins, Hinweise, Übergabe; keine Überschneidung je Coach), `private.covers_client` erweitert gezielt `clients_select`, Direktchat, Check-in-Policies und Check-in-Dateien; RPCs `create_substitution`, `end_substitution`, `save_substitution_handover`, `activate_my_substitutions`, `substitution_clients`, `substitution_summary`, `client_access_mode`, `process_substitutions` (nur service_role) |

```bash
pnpm db:reset   # lokal: DB neu aufbauen
pnpm db:types   # TypeScript-Typen neu generieren
supabase db push --linked   # Produktion (nach Review, siehe DEPLOYMENT.md)
```

## Prinzipien

- **Mandantenzuordnung:** jede mandantenbezogene Tabelle hat `organization_id` (FK, `on delete cascade`).
- **RLS auf allen Tabellen**, Policies nutzen SECURITY-DEFINER-Funktionen im Schema `private` (nicht per API aufrufbar):
  `is_org_member`, `is_org_staff`, `has_org_role`, `has_permission`, `is_own_client`, `is_assigned_to_me`,
  `can_staff_access_client`, `can_access_client`, `can_staff_client_perm`.
- **Konsistenz über Mandantengrenzen:** Trigger/`with check` verhindern z. B. Zuweisungen eines Kunden aus Org A an ein Mitglied aus Org B.
- **Mass-Assignment-Schutz:** `private.protect_columns(...)`-Trigger sperren Systemspalten (`organization_id`, `user_id`, `client_number`, `token_hash` …) für API-Rollen.
- **Einladungstoken** werden nur als SHA-256-Hash gespeichert; Annahme über `accept_invitation()` (prüft Ablauf, Einmaligkeit, E-Mail-Bindung, Volljährigkeit).
- **Zeitstempel** `created_at`/`updated_at` (Trigger `touch_updated_at`), Beträge künftig in Cent (`bigint`).
- **Indizes** auf allen Filter-/Join-Spalten (`organization_id, status`, Zuweisungen, Aufgaben nach Fälligkeit, GIN auf Tags).
- **Audit-Log** append-only, nur über `private.write_audit` bzw. `log_event()` beschreibbar, keine Inhaltsdaten.

## Entitäten

Umgesetzt: Users (auth.users), Profiles, Organizations, OrganizationMembers, Roles (Enum `org_role`), Permissions,
RolePermissions, MemberPermissionOverrides, Clients, CoachClientAssignments, ClientNotes, ClientGroups,
ClientGroupMembers, CustomFieldDefinitions, Invitations, Tasks, ConsentDocuments, ConsentRecords, PrivacyRequests,
AuditLogs, SystemSettings, FeatureFlags, AdminAccessGrants,
Exercises, ExerciseMedia, ExerciseAlternatives, WorkoutPrograms (inkl. Vorlagen = WorkoutTemplates), WorkoutProgramVersions,
WorkoutWeeks, WorkoutDays, WorkoutExercises, ProgramAssignments, WorkoutSessions, WorkoutSets, PersonalRecords,
Foods, Recipes, RecipeIngredients, NutritionPlans, NutritionPlanVersions, NutritionDays, Meals, MealItems,
NutritionAssignments, NutritionLogs, WaterLogs, NutritionFeedback, ClientNutritionSettings, FoodFavorites, SavedMeals,
Files (= Attachments), CheckInTemplates, CheckInQuestions, CheckInSchedules, CheckIns, CheckInAnswers, CheckInAttachments, CheckInFeedback, ProgressMetricDefinitions, BodyMeasurements, Goals, ProgressPhotos, Habits, HabitLogs, HabitComments, Activities, Conversations, ConversationMembers, ConversationReads, Messages, MessageSnippets, MessagingSettings, AppointmentTypes, Availability (AvailabilityRules, AvailabilityExceptions), Appointments, Leads, LeadForms, LeadActivities, ReferralCodes, EmailTemplates, CoachingPackages, ContractTemplates, CoachingContracts, ContractEvents, SubscriptionPlans, PlanPrices, Subscriptions (inkl. Entitlements über `private.org_entitlements` und `organization_entitlement_overrides`), StripeCustomers, StripeEvents, BillingInvoices, CoachingPayments (inkl. Rechnungen), PaymentSettings, PaymentAccounts, Automations, AutomationRuns, AutomationSettings, EmailOutbox, Notifications, NotificationPreferences, PushSubscriptions, PushOutbox, LibraryItems (= Documents), LibraryItemTargets, LibraryItemVersions, LibraryReads, ClientStatusEvents, ErrorEvents, ContactRequests, OnboardingForms, OnboardingResponses, SupportTickets, SupportMessages.

Besonderheiten:
- **Versionierung (Training/Ernährung):** Struktur wird nur in Entwürfen über `save_*_structure` ersetzt; veröffentlichte Versionen sind unveränderlich (`version_not_draft`). Kunden sehen nur veröffentlichte Versionen zugewiesener Pläne. Gültige Version für ein Datum: `program_version_on` / `nutrition_version_on`.
- **Vergangene Daten bleiben erhalten:** Sätze und Ernährungseinträge speichern Snapshots (Übungsname, Nährwerte), Planänderungen überschreiben sie nicht.
- **Offline-Idempotenz:** `workout_sessions`, `workout_sets`, `nutrition_logs` nutzen clientseitig erzeugte UUIDs (Upsert).
- **Check-ins:** Fragen werden beim Erstellen als Snapshot gespeichert (Vorlagenänderungen wirken nur auf künftige Check-ins). Antworten schreibt nur der Kunde über `submit_checkin` (Validierung gegen den Snapshot: Pflicht, Typ, Wertebereich, Auswahl, eigene Dateien); das Team ändert nur Status/Rücksprache. Antworten mit `metric_key` (z. B. `weight`, `waist`) sind für das Fortschrittsmodul indiziert.
- **Dateien:** Metadatenzeile zuerst (RLS prüft Kundenzugriff), danach Upload; Storage-Policies erlauben Lesen/Schreiben nur über passende `files`-Zeilen. Pfad `<org>/<kunde>/<zweck>/<id>.<ext>` per Check-Constraint erzwungen.
- **Nachrichten:** Zugriff nur über aktive Mitgliedschaft (`private.is_conversation_member`): Kunden über ihre Kundenakte, Team zusätzlich mit `messages.use` und – im Direktchat – aktuellem Kundenzugriff. Nachrichten sind für API-Rollen nicht änderbar; Bearbeiten/Löschen nur per RPC. Systemnachrichten (Willkommen/Abwesenheit) erzeugen nur Trigger/RPCs. Lesebestätigungen liegen in `conversation_reads` (für andere nur sichtbar, wenn aktiviert). Chat-Anhänge: `files.conversation_id`, Pfad `<org>/conversations/<id>/<file>.<ext>`.
- **Interessenten:** Anonyme Einreichung ausschließlich über SECURITY-DEFINER-RPCs (keine Tabellenrechte für `anon`); Antworten werden gegen die Formularfragen geprüft und auf bekannte Schlüssel reduziert. Statuswechsel erzeugt per Trigger einen Verlaufseintrag; `converted_client_id` setzt nur `convert_lead`.
- **Verträge:** Nur Entwürfe sind änderbar (Invoker-Trigger `contract_lock`); Status, Text, Prüfsumme, Bestätigung und Kündigung setzen ausschließlich RPCs. Der Kunde bestätigt mit der Prüfsumme des angezeigten Texts. Bestätigung/Kündigung/Verlängerung schreiben Paket und Laufzeit in die Kundenakte (`coaching_start`/`coaching_end`).
- **Abo/Tarife:** `subscription_plans` + `plan_prices` (Betrag/Stripe-Preis-ID `NULL` = nicht freigegeben; Standardpreise seit Migration `20261211001800`, Stripe-IDs per `pnpm billing:stripe-sync`; Veröffentlichung im Produktivbetrieb über `system_settings` `billing.prices_published` / RPC `billing_prices_published()`) nur durch Super-Admin änderbar (Audit-Trigger). `subscriptions`, `stripe_customers`, `billing_invoices`, `stripe_events` schreibt nur der Webhook (Service-Role). Berechtigungen berechnet `private.org_entitlements` (Tarif + `organization_entitlement_overrides`, Testphase, Kulanzzeit); Limits erzwingen Trigger auf `clients`, `organization_members`, `files` (Fehlercode 54000, gilt auch innerhalb von RPCs über `auth.role()`).
- **Coaching-Zahlungen:** `coaching_payments` (Forderung + Rechnungs-Snapshot), `payment_settings` (Nummernkreis, Steuer, Bank), `payment_accounts` (Stripe-Connect-Konto, nur Service-Role). Statuswechsel per RPC (`record_payment`, `mark_payment_failed`, `reopen_payment`, `void_payment`, `record_refund`, `issue_invoice`) bzw. Connect-Webhook; Inhalte nach Zahlung/Rechnung/Zahlungslink gesperrt; Rechnungsnummer fortlaufend per Zeilensperre.
- **Statistiken:** `client_status_events` (Statusverlauf je Kunde per Trigger, Bestand rückwirkend), `org_report(org, von, bis)` und `client_report(kunde, von, bis)` als SECURITY-DEFINER-RPCs mit eigener Rechteprüfung; Aggregation nur über für den Aufrufer sichtbare Kunden, Zeitgrenzen in der Org-Zeitzone.
- **Bibliothek:** `library_items` (Art, Inhalt, Status, Zielgruppe, `available_from`, `require_ack`, Version; Vollständigkeits-Check beim Veröffentlichen), `library_item_targets` (Kunde oder Gruppe), `library_item_versions` (Snapshot per Trigger bei inhaltlicher Änderung eines veröffentlichten Eintrags), `library_reads` (gelesen/bestätigt je Version, nur über `mark_library_read`). `files.library_item_id` als dritter Datei-Geltungsbereich (`<org>/library/<item>/<id>.<ext>`). Sichtbarkeit über `private.client_library_access`/`can_read_library_file`.
- **Automatisierungen:** `automations` (Auslöser + Aktionen als validiertes JSON), `automation_settings` (Ruhezeiten), `automation_runs` (Queue, eindeutig je Regel und `dedupe_key`), `email_outbox`, `notifications` (nur Übersetzungsschlüssel + Parameter, Nutzer ändern nur `read_at`). Einreihen per Trigger (Ereignisse) bzw. `enqueue_automation_runs`, Ausführung `process_automation_runs` (nur Service-Role, `for update skip locked`, Unterblock je Lauf).
- **Nährwerte:** pro 100 g/ml, `NULL` = unbekannt; Summen werden als unvollständig gekennzeichnet.

Nicht als eigene Tabelle: Integrations (Konfiguration über Umgebungsvariablen; Stripe-Connect-Konten in
`payment_accounts`). Externe Kalender-/Gesundheits-Integrationen sind nicht umgesetzt (siehe ROADMAP.md).

## Löschregeln

- Organisation gelöscht → alle Mandantendaten kaskadierend gelöscht.
- Nutzer gelöscht → Profil/Mitgliedschaften gelöscht; `clients.user_id` → NULL (Coaching-Akte bleibt beim Coach, bis dieser sie löscht – Verantwortlichkeit des Coaches, siehe PRIVACY.md).
- Autoren-/Ersteller-Referenzen → `on delete set null`.
- Kunde gelöscht (`delete_client`) → alle Kundendaten kaskadierend, Speicherobjekte per Server Action, Kundenmitgliedschaft endet. Nicht möglich, solange ausgestellte Rechnungen existieren.
- Betriebsdaten (Benachrichtigungen, Ausgänge, Fehler, Läufe, Kontaktanfragen, verwaiste Uploads) → `run_retention`/`claim_stale_pending_files` im Systemjob.
