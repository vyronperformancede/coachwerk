-- Profilbild eines Kunden als eigener Dateizweck (eigene Migration: neuer Enum-Wert muss vor der Verwendung committet sein)
alter type public.file_purpose add value if not exists 'avatar';
