-- Mahlzeitenfotos im Ernährungstagebuch: eigener Dateizweck (eigene Migration, da ein neuer Enum-Wert
-- erst nach dem Commit in derselben Datenbank verwendet werden darf)
alter type public.file_purpose add value if not exists 'meal_photo';
