-- Erweiterung §4/§5: neue Dateizwecke für Videoanalyse und Bildschirmaufnahmen.
-- Eigene Migration, weil neue Enum-Werte erst nach dem Commit verwendet werden dürfen.
alter type public.file_purpose add value if not exists 'video_analysis';
alter type public.file_purpose add value if not exists 'screen_recording';
