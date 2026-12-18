-- Tracking-Pause mit Plan (z. B. Urlaub): Zeitraum + Vorgehen. Der Kunde setzt sie selbst,
-- der Coach sieht sie in der Kundenakte (bestehende Policies von client_nutrition_settings).
alter table public.client_nutrition_settings
  add column pause_from date,
  add column pause_until date,
  add column pause_mode text check (pause_mode in ('maintain', 'weigh', 'free')),
  add constraint client_nutrition_settings_pause_check check (
    (pause_from is null and pause_until is null and pause_mode is null)
    or (pause_from is not null and pause_until is not null and pause_mode is not null
        and pause_until >= pause_from and pause_until - pause_from <= 41)
  );
comment on column public.client_nutrition_settings.pause_mode is 'Tracking-Pause: maintain = Gewicht halten, weigh = nur wiegen, free = komplette Pause';
