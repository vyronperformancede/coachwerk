-- Phase 30: Datenschutzfunktionen
-- * Einwilligungen: Plattform-Dokumente (AGB, Datenschutz – Entwürfe), Nachweis bei Registrierung, Widerruf nur per Zeitstempel.
-- * Datenschutzanfragen: nur an eigene Organisationen, unveränderliche Kernfelder, Kunde → Organisation des Coaches.
-- * Kundendaten löschen (Recht + Audit) und exportieren (Audit).
-- * Aufbewahrungsfristen: Systemjob löscht abgelaufene Betriebsdaten (Fristen in system_settings, rechtlich zu bestätigen).

-- ---------------------------------------------------------------------
-- Einwilligungen
-- ---------------------------------------------------------------------
insert into public.consent_documents (organization_id, kind, version, title, body_md, is_draft_legal, published_at) values
  (null, 'terms', 1, 'Allgemeine Geschäftsbedingungen', 'Siehe /agb (Entwurf, rechtlich zu prüfen).', true, now()),
  (null, 'privacy', 1, 'Datenschutzerklärung', 'Siehe /datenschutz (Entwurf, rechtlich zu prüfen).', true, now())
on conflict do nothing;

create trigger consent_records_protect before update on public.consent_records for each row
  execute function private.protect_columns('id', 'user_id', 'organization_id', 'consent_document_id', 'granted', 'granted_at', 'source');

create or replace function private.consent_withdraw_once()
returns trigger language plpgsql as $$
begin
  if old.withdrawn_at is not null and new.withdrawn_at is distinct from old.withdrawn_at then
    raise exception 'already_withdrawn' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger consent_records_withdraw_once before update on public.consent_records for each row execute function private.consent_withdraw_once();

-- Nur veröffentlichte, lesbare Dokumente dürfen eingewilligt werden
drop policy consent_records_insert_own on public.consent_records;
create policy consent_records_insert_own on public.consent_records for insert to authenticated with check (
  user_id = (select auth.uid()) and granted and withdrawn_at is null
  and exists (select 1 from public.consent_documents d where d.id = consent_document_id and d.published_at is not null
              and (d.organization_id is null or private.is_org_member(d.organization_id)))
);

-- Registrierung: Zustimmung zu AGB und Datenschutz (aktuelle Plattform-Version) als Nachweis speichern
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, locale)
  values (
    new.id,
    coalesce(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    case when new.raw_user_meta_data ->> 'locale' = 'en' then 'en' else 'de' end
  );
  if coalesce((new.raw_user_meta_data ->> 'terms_accepted')::boolean, false) then
    insert into public.consent_records (user_id, organization_id, consent_document_id, granted, source)
    select new.id, null, d.id, true, 'signup'
    from public.consent_documents d
    where d.organization_id is null and d.kind in ('terms', 'privacy') and d.published_at is not null
      and d.version = (select max(x.version) from public.consent_documents x where x.organization_id is null and x.kind = d.kind and x.published_at is not null);
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Datenschutzanfragen
-- ---------------------------------------------------------------------
drop policy privacy_requests_insert_own on public.privacy_requests;
create policy privacy_requests_insert_own on public.privacy_requests for insert to authenticated with check (
  user_id = (select auth.uid()) and status = 'open' and completed_at is null
  and (organization_id is null or private.is_org_member(organization_id))
);
create trigger privacy_requests_protect before update on public.privacy_requests for each row
  execute function private.protect_columns('id', 'user_id', 'organization_id', 'kind', 'note', 'created_at');
create index if not exists privacy_requests_org_idx on public.privacy_requests (organization_id, status, created_at desc);

-- ---------------------------------------------------------------------
-- Kundendaten: Export protokollieren, Löschen mit Audit (ohne Namen)
-- ---------------------------------------------------------------------
create or replace function public.audit_client_export(p_client uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  select organization_id into v_org from public.clients where id = p_client;
  if v_org is null or not private.has_permission(v_org, 'clients.export') or not private.can_staff_access_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform private.write_audit(v_org, 'client.exported', 'client', p_client::text, '{}'::jsonb);
end $$;
revoke execute on function public.audit_client_export(uuid) from public, anon;
grant execute on function public.audit_client_export(uuid) to authenticated;

-- Löscht den Kunden samt aller zugehörigen Daten (Kaskade) und gibt die Speicherpfade zurück, die anschließend
-- aus dem privaten Bucket entfernt werden müssen. Die Kundenmitgliedschaft des Nutzerkontos in der Organisation endet.
create or replace function public.delete_client(p_client uuid)
returns table (bucket text, path text) language plpgsql security definer set search_path = '' as $$
declare v_client public.clients;
begin
  select * into v_client from public.clients where id = p_client;
  if v_client.id is null or not private.has_permission(v_client.organization_id, 'clients.delete') or not private.can_staff_access_client(p_client) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Ausgestellte Rechnungen unterliegen der gesetzlichen Aufbewahrungspflicht (Art. 17 Abs. 3 lit. b DSGVO, § 147 AO):
  -- dann nicht löschen, sondern archivieren (Einschränkung der Verarbeitung) und nach Fristablauf löschen.
  if exists (select 1 from public.coaching_payments p where p.client_id = p_client and p.invoice_number is not null) then
    raise exception 'invoices_retained' using errcode = '22023';
  end if;
  return query select f.bucket, f.path from public.files f where f.client_id = p_client;
  if v_client.user_id is not null then
    delete from public.organization_members where organization_id = v_client.organization_id and user_id = v_client.user_id and role in ('client', 'prospect');
  end if;
  delete from public.clients where id = p_client;
  perform private.write_audit(v_client.organization_id, 'client.deleted', 'client', p_client::text, '{}'::jsonb);
  -- offene Löschanfragen dieses Kontos an die Organisation gelten als erledigt
  if v_client.user_id is not null then
    update public.privacy_requests set status = 'completed', completed_at = now()
    where user_id = v_client.user_id and organization_id = v_client.organization_id and kind = 'erasure' and status in ('open', 'in_progress');
  end if;
end $$;
revoke execute on function public.delete_client(uuid) from public, anon;
grant execute on function public.delete_client(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Aufbewahrungsfristen (Tage). Rechtlich zu bestätigen; im Super-Admin über system_settings änderbar.
-- ---------------------------------------------------------------------
insert into public.system_settings (key, value) values
  ('privacy.retention', '{"notifications_read": 180, "notifications_unread": 365, "email_outbox": 30, "push_outbox": 30, "error_events": 90, "automation_runs": 180, "contact_requests_closed": 180, "pending_files_hours": 24}'::jsonb)
on conflict (key) do nothing;

create or replace function public.run_retention()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; c jsonb := '{}'::jsonb; n int;
  days int;
begin
  select value into r from public.system_settings where key = 'privacy.retention';
  r := coalesce(r, '{}'::jsonb);
  days := coalesce((r ->> 'notifications_read')::int, 180);
  delete from public.notifications where read_at is not null and created_at < now() - make_interval(days => days);
  get diagnostics n = row_count; c := c || jsonb_build_object('notifications_read', n);
  days := coalesce((r ->> 'notifications_unread')::int, 365);
  delete from public.notifications where read_at is null and created_at < now() - make_interval(days => days);
  get diagnostics n = row_count; c := c || jsonb_build_object('notifications_unread', n);
  days := coalesce((r ->> 'email_outbox')::int, 30);
  delete from public.email_outbox where status in ('sent', 'failed', 'cancelled') and created_at < now() - make_interval(days => days);
  get diagnostics n = row_count; c := c || jsonb_build_object('email_outbox', n);
  days := coalesce((r ->> 'push_outbox')::int, 30);
  delete from public.push_outbox where status in ('sent', 'failed', 'skipped') and created_at < now() - make_interval(days => days);
  get diagnostics n = row_count; c := c || jsonb_build_object('push_outbox', n);
  days := coalesce((r ->> 'error_events')::int, 90);
  delete from public.error_events where created_at < now() - make_interval(days => days);
  get diagnostics n = row_count; c := c || jsonb_build_object('error_events', n);
  days := coalesce((r ->> 'automation_runs')::int, 180);
  delete from public.automation_runs where status in ('done', 'skipped', 'failed') and created_at < now() - make_interval(days => days);
  get diagnostics n = row_count; c := c || jsonb_build_object('automation_runs', n);
  days := coalesce((r ->> 'contact_requests_closed')::int, 180);
  delete from public.contact_requests where status in ('done', 'spam') and created_at < now() - make_interval(days => days);
  get diagnostics n = row_count; c := c || jsonb_build_object('contact_requests', n);
  return c;
end $$;
revoke execute on function public.run_retention() from public, anon, authenticated;
grant execute on function public.run_retention() to service_role;

-- Verwaiste Uploads (nie fertiggestellt) für den Systemjob (Speicherobjekte werden per Storage-API entfernt)
create or replace function public.claim_stale_pending_files(p_limit int default 200)
returns table (id uuid, bucket text, path text) language plpgsql security definer set search_path = '' as $$
declare h int;
begin
  select coalesce((value ->> 'pending_files_hours')::int, 24) into h from public.system_settings where key = 'privacy.retention';
  return query
    delete from public.files f where f.id in (
      select x.id from public.files x where x.status = 'pending' and x.created_at < now() - make_interval(hours => coalesce(h, 24))
      order by x.created_at limit least(greatest(p_limit, 1), 1000)
    ) returning f.id, f.bucket, f.path;
end $$;
revoke execute on function public.claim_stale_pending_files(int) from public, anon, authenticated;
grant execute on function public.claim_stale_pending_files(int) to service_role;

create or replace function private.validate_retention_setting()
returns trigger language plpgsql as $$
declare k text; v jsonb;
begin
  if new.key <> 'privacy.retention' then return new; end if;
  for k, v in select * from jsonb_each(new.value) loop
    if jsonb_typeof(v) <> 'number' or (v::text)::numeric < 1 or (v::text)::numeric > 3650 then
      raise exception 'invalid_setting' using errcode = '22023';
    end if;
  end loop;
  return new;
end $$;
create trigger system_settings_retention_validate before insert or update on public.system_settings for each row execute function private.validate_retention_setting();
