-- Kurze, lesbare Demo-Links (/demo-coach, /demo-klient, /demo-selbst) ohne Geheimcode.
-- Ein aktiver Eintrag mit short = true schaltet die Kurzadresse der Rolle frei; Sperren wie bei geheimen Links.
alter table public.demo_access_links add column short boolean not null default false;
alter table public.demo_access_links alter column token_hash drop not null;
alter table public.demo_access_links add constraint demo_access_links_token_check check (short or token_hash is not null);
