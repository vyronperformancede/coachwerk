-- Spracheingabe (Diktat) für Coach-Feedback. Die Umwandlung von Sprache in Text übernimmt der Browser
-- (Web Speech API); die Plattform speichert kein Audio. Weil Browser die Sprache je nach Hersteller auch auf
-- eigenen Servern verarbeiten (z. B. Chrome bei Google), entscheidet die Organisation (Verantwortliche) darüber:
--   off   = aus (Standard)
--   local = nur Erkennung direkt auf dem Gerät (sofern der Browser das anbietet)
--   cloud = auch Erkennung über den Dienst des Browser-Herstellers
alter table public.organization_ai_settings
  add column dictation_mode text not null default 'off' check (dictation_mode in ('off', 'local', 'cloud'));
