-- KI-Planentwurf aus der Anamnese: Die KI entwirft aus Anamnesebogen, Zielen und Einschränkungen einen Trainings- und/oder
-- Ernährungsplan; der Coach prüft ihn und übernimmt ihn als unveröffentlichten Entwurf in die normalen Plan-Editoren.
-- Standardmäßig AUS. Freischaltung braucht ALLE folgenden Bedingungen:
--   1. Server-Variable ANTHROPIC_API_KEY
--   2. Globaler Schalter feature_flags 'module.ai_plan_draft' (Super-Admin)
--   3. Funktion 'ai_plan_draft' im Tarif bzw. als individuelle Freischaltung (Super-Admin in /admin/tarife)
--   4. Kein Testzeitraum (Kostenschutz)
--   5. Aktivierung durch die Organisation (organization_ai_settings.plan_draft_enabled, Bestätigung der Hinweise)
--   6. Ausdrückliche, widerrufbare Einwilligung des Kunden (consent kind 'ai_plan_draft'; Anamnese enthält Gesundheitsdaten)
--   7. KI-Kontingent der Organisation (ai_consume_quota, Funktion 'plan_draft')
-- Weder Eingaben noch Entwürfe werden gespeichert; erst die Übernahme durch den Coach legt normale Plan-Entwürfe an.
-- Der Filter liegt bewusst NICHT in private.org_entitlements (andere Module ändern diese Funktion parallel).

insert into public.feature_flags (key, description, enabled) values
  ('module.ai_plan_draft', 'KI-Planentwurf aus der Anamnese (erst nach Kostenfreigabe aktivieren)', false)
on conflict (key) do nothing;

alter table public.organization_ai_settings add column plan_draft_enabled boolean not null default false;

-- Einwilligungsart + Text (Plattform, Version 1)
-- Bestehende Arten bleiben erhalten, auch wenn andere Migrationen die Liste parallel erweitern
do $$
declare def text;
begin
  select pg_get_constraintdef(oid) into def from pg_constraint
  where conrelid = 'public.consent_documents'::regclass and conname = 'consent_documents_kind_check';
  if def is not null and position('ai_plan_draft' in def) = 0 then
    execute 'alter table public.consent_documents drop constraint consent_documents_kind_check';
    execute 'alter table public.consent_documents add constraint consent_documents_kind_check '
      || replace(def, 'ARRAY[', 'ARRAY[''ai_plan_draft''::text, ');
  end if;
end $$;

insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'ai_plan_draft', 1, 'KI-Planentwurf aus dem Anamnesebogen',
   'Ich willige ein, dass die Angaben aus meinem Anamnesebogen (Ziele, Trainingserfahrung, Trainingstage und -zeiten, Trainingsumgebung, '
   || 'Ausstattung, Ernährungsvorlieben und – falls angegeben – gesundheitliche Einschränkungen) sowie Alter, Körpergewicht und Körpergröße '
   || 'an den KI-Dienst Anthropic (Claude) übertragen werden, damit meinem Coach ein erster Entwurf für meinen Trainings- und Ernährungsplan '
   || 'erstellt wird. Name, E-Mail-Adresse und Telefonnummer werden nicht übertragen; im Text vorkommende Namen und Kontaktdaten werden durch '
   || 'Platzhalter ersetzt. Angaben zu Medikamenten oder Substanzen werden nicht übertragen. Mein Coach prüft und ändert den Entwurf selbst, '
   || 'bevor ich einen Plan erhalte. Die Verarbeitung kann in den USA stattfinden (EU-Standardvertragsklauseln). Der Anbieter verwendet die '
   || 'Daten nicht zum Training. Die Einwilligung ist freiwillig und jederzeit in den Einstellungen widerrufbar.',
   false, now())
on conflict do nothing;

-- Grund, warum die Funktion für eine Organisation (noch) nicht verfügbar ist; null = verfügbar
create or replace function private.ai_plan_draft_reason(p_org uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare e jsonb;
begin
  if not exists (select 1 from public.feature_flags ff where ff.key = 'module.ai_plan_draft' and ff.enabled) then return 'off'; end if;
  e := private.org_entitlements(p_org);
  if not ((e -> 'features') ? 'ai_plan_draft') then return 'off'; end if;
  if coalesce(e ->> 'status', '') in ('trialing', 'expired') then return 'trial'; end if;
  if not coalesce((e ->> 'active')::boolean, false) then return 'off'; end if;
  if not coalesce((select s.plan_draft_enabled from public.organization_ai_settings s where s.organization_id = p_org), false) then return 'org_disabled'; end if;
  return null;
end $$;

-- Hat die Person des Kunden eingewilligt? (intern)
create or replace function private.ai_plan_draft_consent(p_client uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.clients c
    join public.consent_records r on r.user_id = c.user_id
    join public.consent_documents d on d.id = r.consent_document_id
    where c.id = p_client and c.user_id is not null and d.kind = 'ai_plan_draft' and d.organization_id is null
      and r.granted and r.withdrawn_at is null
  )
$$;

-- Status für den Coach zu einem Kunden (nur Teammitglieder mit Trainings- oder Ernährungsrecht für diesen Kunden)
create or replace function public.ai_plan_draft_status(p_client uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_org uuid; v_user uuid;
begin
  if not (private.can_staff_client_perm(p_client, 'training.manage') or private.can_staff_client_perm(p_client, 'nutrition.manage')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select organization_id, user_id into v_org, v_user from public.clients where id = p_client;
  return jsonb_build_object('reason', private.ai_plan_draft_reason(v_org), 'linked', v_user is not null, 'consent', private.ai_plan_draft_consent(p_client));
end $$;
revoke execute on function public.ai_plan_draft_status(uuid) from public, anon;
grant execute on function public.ai_plan_draft_status(uuid) to authenticated;

-- Für Kunden: Bietet der Coach den KI-Planentwurf an? (steuert, ob die Einwilligung angeboten wird)
create or replace function public.my_ai_plan_draft_offered(p_org uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_member(p_org) then return false; end if;
  return private.ai_plan_draft_reason(p_org) is null;
end $$;
revoke execute on function public.my_ai_plan_draft_offered(uuid) from public, anon;
grant execute on function public.my_ai_plan_draft_offered(uuid) to authenticated;

-- Eine Anfrage verbrauchen (nur Systemprozesse nach eigener Prüfung): prüft alles erneut und zählt atomar im KI-Kontingent
create or replace function public.ai_plan_draft_consume(p_client uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_reason text;
begin
  select organization_id into v_org from public.clients where id = p_client;
  if v_org is null then return 'off'; end if;
  v_reason := private.ai_plan_draft_reason(v_org);
  if v_reason is not null then return v_reason; end if;
  if not private.ai_plan_draft_consent(p_client) then return 'no_consent'; end if;
  if not public.ai_consume_quota(v_org, 'plan_draft') then return 'quota'; end if;
  return 'ok';
end $$;
revoke execute on function public.ai_plan_draft_consume(uuid) from public, anon, authenticated;
grant execute on function public.ai_plan_draft_consume(uuid) to service_role;
