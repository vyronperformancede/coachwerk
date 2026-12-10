-- Berechtigungskatalog + Standardrechte je Rolle.
-- Owner hat implizit alle Rechte (siehe private.has_permission).

insert into public.permissions (key, module, description_de, description_en) values
  ('organization.manage',   'organization', 'Organisation und Branding verwalten', 'Manage organization and branding'),
  ('team.view',             'team',         'Team einsehen', 'View team'),
  ('team.manage',           'team',         'Teammitglieder und Rechte verwalten', 'Manage team members and permissions'),
  ('billing.manage',        'billing',      'Coachwerk-Abonnement verwalten', 'Manage Coachwerk subscription'),
  ('audit.view',            'security',     'Audit-Log einsehen', 'View audit log'),
  ('privacy.manage',        'privacy',      'Datenschutzanfragen bearbeiten', 'Handle privacy requests'),
  ('clients.view_all',      'clients',      'Alle Kunden der Organisation sehen', 'View all clients of the organization'),
  ('clients.view_assigned', 'clients',      'Zugewiesene Kunden sehen', 'View assigned clients'),
  ('clients.manage',        'clients',      'Kunden anlegen und bearbeiten', 'Create and edit clients'),
  ('clients.delete',        'clients',      'Kunden löschen', 'Delete clients'),
  ('clients.export',        'clients',      'Kundendaten exportieren', 'Export client data'),
  ('clients.notes_internal','clients',      'Interne Coach-Notizen', 'Internal coach notes'),
  ('clients.reassign',      'clients',      'Kunden anderen Coaches übergeben', 'Reassign clients to other coaches'),
  ('training.manage',       'training',     'Trainingspläne verwalten', 'Manage training plans'),
  ('exercises.manage',      'training',     'Eigene Übungen verwalten', 'Manage custom exercises'),
  ('nutrition.manage',      'nutrition',    'Ernährungspläne verwalten', 'Manage nutrition plans'),
  ('checkins.manage',       'checkins',     'Check-ins verwalten und beantworten', 'Manage and review check-ins'),
  ('progress.view',         'progress',     'Fortschrittsdaten einsehen', 'View progress data'),
  ('messages.use',          'messages',     'Nachrichten senden', 'Send messages'),
  ('calendar.manage',       'calendar',     'Kalender und Termine verwalten', 'Manage calendar and appointments'),
  ('leads.manage',          'leads',        'Interessenten verwalten', 'Manage leads'),
  ('contracts.manage',      'contracts',    'Pakete und Verträge verwalten', 'Manage packages and contracts'),
  ('payments.view',         'payments',     'Coaching-Zahlungen einsehen', 'View coaching payments'),
  ('payments.manage',       'payments',     'Coaching-Zahlungen verwalten inkl. Erstattungen', 'Manage coaching payments incl. refunds'),
  ('automations.manage',    'automations',  'Automatisierungen verwalten', 'Manage automations'),
  ('library.manage',        'library',      'Dokumentenbibliothek verwalten', 'Manage content library'),
  ('reports.view',          'reports',      'Statistiken und Berichte', 'Statistics and reports'),
  ('ai.use',                'ai',           'KI-Assistent verwenden', 'Use AI assistant');

insert into public.role_permissions (role, permission_key)
select 'coach'::public.org_role, k from unnest(array[
  'team.view','clients.view_assigned','clients.manage','clients.export','clients.notes_internal',
  'training.manage','exercises.manage','nutrition.manage','checkins.manage','progress.view',
  'messages.use','calendar.manage','leads.manage','contracts.manage','payments.view',
  'automations.manage','library.manage','reports.view','ai.use'
]) k
union all
select 'assistant_coach', k from unnest(array[
  'team.view','clients.view_assigned','clients.notes_internal','training.manage',
  'checkins.manage','progress.view','messages.use','calendar.manage'
]) k
union all
select 'nutrition_coach', k from unnest(array[
  'team.view','clients.view_assigned','clients.notes_internal','nutrition.manage',
  'checkins.manage','progress.view','messages.use'
]) k
union all
select 'staff', k from unnest(array['team.view','messages.use']) k;
