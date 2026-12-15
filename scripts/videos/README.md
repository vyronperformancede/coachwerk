# Funktionsvideos der Startseite

Kurze, stumme Clips zu den Funktionskarten der Startseite, aufgenommen in der **lokalen** App mit fiktiven Daten
(niemals gegen Produktion).

1. Lokale Daten wie beim Hilfe-Center: `pnpm demo:seed`, `node scripts/help/seed-help.mjs` (siehe scripts/help/README.md),
   dann `pnpm build && pnpm start`.
   Für die Trainings-Werkzeuge zusätzlich fiktive Demo-Medien erzeugen: `python3 scripts/videos/demo-media.py`
   (Technik-Animation als Übungsvideo, Fake-Kamerabild und Vorlagenfoto für die Posen-Hilfe; keine echten Personen).
2. Aufnehmen: `DEMO_PASSWORD=… PW_CHROMIUM=/opt/pw-browsers/chromium node scripts/videos/record.mjs [--only=coach-clients] [--locales=de]`
   – Abläufe stehen in `clips.mjs`, Ergebnis in `.tmp/videos/rec/<sprache>/`.
3. Texte holen: `npx tsx scripts/videos/texts.ts` (Kartentexte aus den Wörterbüchern).
4. Rendern: `python3 scripts/videos/compose.py [--reels=<ordner>]`
   – Startseite: `public/videos/funktionen/<sprache>/<clip>.mp4` (16:9), `<clip>-hoch.mp4` (9:16, Smartphone), `<clip>.webp` (Vorschau)
   – mit `--reels`: 1080×1920-Versionen mit Abschlusskarte mit der URL `a-i-1.de` (per Umgebungsvariable `CTA_URL` änderbar) für Instagram.

Neue Clips: Ablauf in `clips.mjs` ergänzen und die ID in `VIDEOS` in `src/app/(public)/page.tsx` eintragen.
Benötigt ffmpeg, Python 3 mit Pillow und NumPy sowie die Schrift Inter.
