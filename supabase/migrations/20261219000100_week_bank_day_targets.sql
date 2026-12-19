-- Wochenkonto: Kalorien je Tag mit Vorschlagswerten. bank_boost wird zur Abweichung je Wochentag
-- vom Tagesziel (0 = Montag): Zahl = vom Nutzer festgelegt (auch negativ, auch 0 = genau Tagesziel),
-- NULL = automatisch (diese Tage gleichen die Summe der festgelegten Tage aus).
-- Bisher bedeutete 0 „automatisch“; diese Einträge werden zu NULL.
alter table public.client_nutrition_settings drop constraint if exists client_nutrition_settings_bank_boost_check;
alter table public.client_nutrition_settings alter column bank_boost set default '{NULL,NULL,NULL,NULL,NULL,NULL,NULL}';
update public.client_nutrition_settings
  set bank_boost = array(select nullif(x, 0) from unnest(bank_boost) with ordinality as u(x, i) order by i)
  where 0 = any (bank_boost);
alter table public.client_nutrition_settings add constraint client_nutrition_settings_bank_boost_check
  check (cardinality(bank_boost) = 7 and -1500 <= all (bank_boost) and 1500 >= all (bank_boost));
comment on column public.client_nutrition_settings.bank_boost is
  'Abweichung vom Tagesziel je Wochentag (0 = Montag), -1500 bis 1500; NULL = automatisch, gleicht die festgelegten Tage aus';
