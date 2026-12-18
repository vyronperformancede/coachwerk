-- Wochenkonto 2.0: Starttag der Woche, Ausgleich auf Trainingstage, Extra-kcal je Wochentag
-- (z. B. Samstag +500, die übrigen Tage sparen automatisch ein) und fixes Protein.
-- Der Kunde stellt das selbst ein; bestehende Policies von client_nutrition_settings gelten.
alter table public.client_nutrition_settings
  add column week_start smallint not null default 0 check (week_start between 0 and 6),
  add column bank_mode text not null default 'even' check (bank_mode in ('even', 'training')),
  add column bank_boost smallint[] not null default '{0,0,0,0,0,0,0}'
    check (cardinality(bank_boost) = 7 and 0 <= all (bank_boost) and 1500 >= all (bank_boost)),
  add column bank_protein_fixed boolean not null default true;
comment on column public.client_nutrition_settings.week_start is 'Erster Tag der Ernährungswoche (0 = Montag … 6 = Sonntag)';
comment on column public.client_nutrition_settings.bank_boost is 'Extra-kcal je Wochentag (0 = Montag); die Tage ohne Extra gleichen aus';
