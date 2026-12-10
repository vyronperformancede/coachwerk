# Datenbank

PostgreSQL (Supabase). Alle Änderungen ausschließlich über `supabase/migrations/*.sql`.

## Migrationen

| Datei | Inhalt |
|---|---|
| `20261210000100_foundation.sql` | Profile, Plattform-Admins, Organisationen, Mitglieder, Rollen/Berechtigungen, Hilfsfunktionen, Audit-Log, Einwilligungen, Datenschutzanfragen, System-Einstellungen, Feature Flags, Admin-Ausnahmezugriffe |
| `20261210000200_permissions_seed.sql` | Berechtigungskatalog + Standardrechte je Rolle |
| `20261210000300_clients_crm.sql` | Kunden, Zuweisungen, Notizen, Gruppen, benutzerdefinierte Felder, Einladungen, Aufgaben |
| `20261210000400_app_rpc.sql` | RPCs: `my_permissions`, `peek_invitation`, `is_slug_available`, `coach_dashboard_stats`, `log_event` |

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

## Entitäten (Stand Phase 1)

Umgesetzt: Users (auth.users), Profiles, Organizations, OrganizationMembers, Roles (Enum `org_role`), Permissions,
RolePermissions, MemberPermissionOverrides, Clients, CoachClientAssignments, ClientNotes, ClientGroups,
ClientGroupMembers, CustomFieldDefinitions, Invitations, Tasks, ConsentDocuments, ConsentRecords, PrivacyRequests,
AuditLogs, SystemSettings, FeatureFlags, AdminAccessGrants.

Geplant mit den jeweiligen Modulen (siehe IMPLEMENTATION_STATUS.md): Exercises, Workout*, Nutrition*, Foods, Recipes,
CheckIn*, BodyMeasurements, ProgressPhotos, Goals, Habits, Activities, Conversations/Messages/Attachments,
Appointments/Availability, Leads, CoachingPackages/Contracts, Documents, Notifications, SubscriptionPlans/Subscriptions/
Entitlements, Stripe*, CoachingPayments, Invoices, Automations, Integrations, SupportTickets, OnboardingForms.

## Löschregeln

- Organisation gelöscht → alle Mandantendaten kaskadierend gelöscht.
- Nutzer gelöscht → Profil/Mitgliedschaften gelöscht; `clients.user_id` → NULL (Coaching-Akte bleibt beim Coach, bis dieser sie löscht – Verantwortlichkeit des Coaches, siehe PRIVACY.md).
- Autoren-/Ersteller-Referenzen → `on delete set null`.
