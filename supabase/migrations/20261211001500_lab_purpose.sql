-- Paket 8: eigener Dateizweck für Laborbefunde (separate Migration, da neue Enum-Werte erst nach Commit nutzbar sind)
alter type public.file_purpose add value if not exists 'lab_report';
