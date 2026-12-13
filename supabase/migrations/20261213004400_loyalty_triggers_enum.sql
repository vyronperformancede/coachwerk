-- Kunden binden: neue Automatisierungs-Auslöser Geburtstag und Coaching-Jubiläum.
-- Eigene Migration, weil neue Enum-Werte erst nach dem Commit verwendet werden dürfen.
alter type public.automation_trigger add value if not exists 'client_birthday';
alter type public.automation_trigger add value if not exists 'coaching_anniversary';
