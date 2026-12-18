# Beiträge und neue Funktionen

Technische Regeln stehen in `CLAUDE.md`. Diese Datei beschreibt, was zu **jeder neuen oder geänderten
nutzersichtbaren Funktion** gehört – im selben Pull Request oder spätestens in einem Folge-PR vor dem Go-live.

## Neue Funktion: öffentliche Seiten, Hilfe und Videos

Alles in Deutsch (Quelle), Englisch und Türkisch.

1. **Startseite** (`src/app/(public)/page.tsx`, Texte `marketing.features` / `marketing.featuresSelf`):
   Kartentext anpassen oder neue Karte ergänzen.
2. **Funktionsseite** `/funktionen` (Texte `site.features.groups.*`): Punkt in der passenden Gruppe ergänzen;
   „In Arbeit“-Hinweis (`site.features.inProgress`) aktuell halten.
3. **Preise** `/preise`, falls tarifrelevant: Tariffunktion in `billing.features` benennen, Zuordnung im Admin-Bereich.
4. **Hilfe-Center** (`src/content/help/{de,en,tr}.ts`, `registry.ts`): Artikel anpassen oder neu anlegen,
   „?“-Verknüpfung über `appPaths`, Screenshots und PDFs neu erzeugen (`scripts/help/README.md`).
5. **Sitemap** (`src/app/sitemap.ts`): neue öffentliche Seiten eintragen (Hilfe-Artikel kommen automatisch).
6. **Neuerungen**: technischer Eintrag in `CHANGELOG.md` und nutzerfreundlicher Eintrag in `src/content/changelog.ts` (de/en/tr, erscheint auf `/neuerungen`).
7. **Funktionsvideo** (`scripts/videos/README.md`): kurzer, stummer Clip im bestehenden Stil –
   16:9 für die Startseite (`public/videos/funktionen/`) und 9:16-Reels in de/en/tr für Instagram.
   Nur lokal mit fiktiven Daten aufnehmen, nie gegen Produktion.
8. **Beim Livegang sofort** (nicht erst später):
   - Funktionsseite `/funktionen` und Funktionsvideos auf der Website (`src/content/feature-videos.ts`) auf Stand bringen;
     die Reels müssen im Abspann `a-i-1.de` zeigen.
   - Funktionsliste je Nutzergruppe (Coach, Klient, Selbst-Tracker) ergänzen.
   - Deutsches Instagram-Reel mit der abgestimmten Hip-Hop-/Action-Musik (per Code erzeugt, lizenzfrei) und eigenem
     Titelbild erzeugen und direkt in Metricool (Marke A-I-1) einplanen. Werkzeuge liegen in den Projektdateien unter
     `instagram/funktions-reels/quellcode/` (Ablauf in der Projekt-Notiz „Go-live routine“).
9. `IMPLEMENTATION_STATUS.md` ehrlich aktualisieren.

Funktionen hinter einem ausgeschalteten Schalter (z. B. Google-/Apple-Anmeldung) erst bewerben, wenn sie live sind.
