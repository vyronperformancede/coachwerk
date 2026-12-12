-- =====================================================================
-- Rundnachrichten: eine Nachricht an alle Kunden oder eine Kundengruppe, sofort oder zeitgesteuert.
-- Grundsätze:
--   * Zustellung als normale Einzelnachricht im Direktchat je Kunde (Empfänger sehen keine anderen Empfänger).
--   * Zugestellt wird immer mit den Rechten der Person, die die Rundnachricht angelegt hat – auch beim
--     zeitgesteuerten Versand durch den Systemjob. Kunden, auf die sie zum Versandzeitpunkt keinen Zugriff
--     mehr hat (Coach-Wechsel, Recht entzogen), werden übersprungen.
--   * Anlegen/Abbrechen nur über RPCs; Lesen: eigene Rundnachrichten, Inhaber/Verwaltung alle der Organisation.
-- =====================================================================

create table public.message_broadcasts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  audience text not null check (audience in ('all', 'group')),
  group_id uuid references public.client_groups (id) on delete set null,
  scheduled_at timestamptz not null default now(),
  status text not null default 'scheduled' check (status in ('scheduled', 'sending', 'sent', 'cancelled', 'failed')),
  recipient_count int not null default 0,
  skipped_count int not null default 0,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index message_broadcasts_org_idx on public.message_broadcasts (organization_id, created_at desc);
create index message_broadcasts_due_idx on public.message_broadcasts (scheduled_at) where status = 'scheduled';
create trigger message_broadcasts_touch before update on public.message_broadcasts for each row execute function private.touch_updated_at();

-- Zuordnung der zugestellten Nachrichten (nur für die Auswertung im Team, für Kunden unsichtbar)
alter table public.messages add column broadcast_id uuid references public.message_broadcasts (id) on delete set null;
create index messages_broadcast_idx on public.messages (broadcast_id) where broadcast_id is not null;

alter table public.message_broadcasts enable row level security;
create policy message_broadcasts_select on public.message_broadcasts for select to authenticated using (
  private.has_permission(organization_id, 'messages.use')
  and (created_by = (select auth.uid()) or private.has_permission(organization_id, 'organization.manage'))
);
-- Kein INSERT/UPDATE/DELETE für API-Rollen: nur über RPCs

-- Platzhalter {name} → Vorname des Kunden
create or replace function private.broadcast_text(p_body text, p_client uuid)
returns text language sql stable security definer set search_path = '' as $$
  select replace(p_body, '{name}', coalesce((select nullif(btrim(c.first_name), '') from public.clients c where c.id = p_client), ''));
$$;

-- Empfänger (Kunden-IDs) mit den Rechten des aktuellen Nutzers (auth.uid())
create or replace function private.broadcast_recipients(p_org uuid, p_audience text, p_group uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select c.id from public.clients c
  where c.organization_id = p_org
    and c.user_id is not null
    and c.status in ('invited', 'onboarding', 'active', 'paused')
    and (p_audience = 'all' or exists (select 1 from public.client_group_members m where m.group_id = p_group and m.client_id = c.id))
    and private.can_staff_client_perm(c.id, 'messages.use');
$$;

-- Zustellung. Läuft mit den Rechten des Erstellers: beim Systemjob werden dessen JWT-Claims
-- transaktionslokal gesetzt, damit dieselben Zugriffsfunktionen wie im Chat greifen.
create or replace function private.dispatch_broadcast(p_id uuid)
returns int language plpgsql security definer set search_path = '' as $$
declare
  v_b public.message_broadcasts;
  v_prev text := current_setting('request.jwt.claims', true);
  v_prev_sub text := current_setting('request.jwt.claim.sub', true);
  v_client uuid;
  v_conv uuid;
  v_sent int := 0;
  v_skipped int := 0;
begin
  select * into v_b from public.message_broadcasts where id = p_id for update;
  if v_b.id is null or v_b.status not in ('scheduled', 'sending') then return 0; end if;
  update public.message_broadcasts set status = 'sending' where id = p_id;

  perform set_config('request.jwt.claims', json_build_object('sub', v_b.created_by, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_b.created_by::text, true);

  if not private.has_permission(v_b.organization_id, 'messages.use')
     or (v_b.audience = 'group' and (v_b.group_id is null
         or not exists (select 1 from public.client_groups g where g.id = v_b.group_id and g.organization_id = v_b.organization_id))) then
    update public.message_broadcasts set status = 'failed', sent_at = now() where id = p_id;
  else
    for v_client in select private.broadcast_recipients(v_b.organization_id, v_b.audience, v_b.group_id) limit 5000 loop
      begin
        v_conv := public.ensure_direct_conversation(v_client);
        insert into public.messages (id, conversation_id, organization_id, sender_id, kind, body, broadcast_id)
        values (gen_random_uuid(), v_conv, v_b.organization_id, v_b.created_by, 'text',
                left(private.broadcast_text(v_b.body, v_client), 8000), v_b.id);
        v_sent := v_sent + 1;
      exception when others then
        v_skipped := v_skipped + 1;
      end;
    end loop;
    update public.message_broadcasts set status = 'sent', sent_at = now(), recipient_count = v_sent, skipped_count = v_skipped where id = p_id;
    perform private.write_audit(v_b.organization_id, 'message.broadcast_sent', 'message_broadcast', p_id::text,
      jsonb_build_object('recipients', v_sent, 'skipped', v_skipped));
  end if;

  perform set_config('request.jwt.claims', coalesce(v_prev, ''), true);
  perform set_config('request.jwt.claim.sub', coalesce(v_prev_sub, ''), true);
  return v_sent;
end $$;
revoke all on function private.dispatch_broadcast(uuid) from public, anon, authenticated;
revoke all on function private.broadcast_text(text, uuid) from public, anon, authenticated;

-- Anzahl Empfänger vorab (für die Vorschau im Formular)
create or replace function public.broadcast_recipient_count(p_org uuid, p_audience text, p_group uuid)
returns int language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_org_staff(p_org) or not private.has_permission(p_org, 'messages.use') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return (select count(*)::int from private.broadcast_recipients(p_org, p_audience, p_group));
end $$;

-- Anlegen; ohne Zeitpunkt (oder in der Vergangenheit) wird sofort zugestellt
create or replace function public.create_broadcast(p_org uuid, p_body text, p_audience text, p_group uuid, p_scheduled_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_at timestamptz := coalesce(p_scheduled_at, now());
begin
  if not private.is_org_staff(p_org) or not private.has_permission(p_org, 'messages.use') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(char_length(btrim(p_body)), 0) not between 1 and 4000 then raise exception 'invalid_body' using errcode = '22023'; end if;
  if p_audience not in ('all', 'group') then raise exception 'invalid_audience' using errcode = '22023'; end if;
  if p_audience = 'group' and not exists (select 1 from public.client_groups g where g.id = p_group and g.organization_id = p_org) then
    raise exception 'invalid_group' using errcode = '22023';
  end if;
  if v_at > now() + interval '90 days' then raise exception 'invalid_schedule' using errcode = '22023'; end if;
  -- Missbrauchsschutz: höchstens 20 Rundnachrichten je Person und Tag
  if (select count(*) from public.message_broadcasts b where b.created_by = auth.uid() and b.created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.message_broadcasts (id, organization_id, created_by, body, audience, group_id, scheduled_at)
  values (v_id, p_org, auth.uid(), btrim(p_body), p_audience, case when p_audience = 'group' then p_group end, greatest(v_at, now()));
  if v_at <= now() + interval '1 minute' then
    perform private.dispatch_broadcast(v_id);
  end if;
  return v_id;
end $$;

-- Geplante Rundnachricht abbrechen (Ersteller oder Verwaltung)
create or replace function public.cancel_broadcast(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_b public.message_broadcasts;
begin
  select * into v_b from public.message_broadcasts where id = p_id;
  if v_b.id is null or not private.has_permission(v_b.organization_id, 'messages.use')
     or not (v_b.created_by = auth.uid() or private.has_permission(v_b.organization_id, 'organization.manage')) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_b.status <> 'scheduled' then raise exception 'not_scheduled' using errcode = '22023'; end if;
  update public.message_broadcasts set status = 'cancelled' where id = p_id;
end $$;

-- Systemjob: fällige Rundnachrichten zustellen (nur service_role)
create or replace function public.process_due_broadcasts(p_limit int default 20)
returns int language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_n int := 0;
begin
  for v_id in
    select id from public.message_broadcasts where status = 'scheduled' and scheduled_at <= now()
    order by scheduled_at limit greatest(1, least(p_limit, 100))
    for update skip locked
  loop
    perform private.dispatch_broadcast(v_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke execute on function public.broadcast_recipient_count(uuid, text, uuid) from anon, public;
revoke execute on function public.create_broadcast(uuid, text, text, uuid, timestamptz) from anon, public;
revoke execute on function public.cancel_broadcast(uuid) from anon, public;
grant execute on function public.broadcast_recipient_count(uuid, text, uuid) to authenticated;
grant execute on function public.create_broadcast(uuid, text, text, uuid, timestamptz) to authenticated;
grant execute on function public.cancel_broadcast(uuid) to authenticated;
revoke execute on function public.process_due_broadcasts(int) from anon, public, authenticated;
grant execute on function public.process_due_broadcasts(int) to service_role;
