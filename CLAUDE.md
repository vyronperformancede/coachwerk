# Hinweise für KI-Agenten und Entwickler

- Sprache: UI und Doku auf Deutsch; Englisch als zweite Sprache. **Keine UI-Texte hart codieren** – immer über
  `src/i18n/messages/de.ts` (Quelle) und `en.ts`. Produktname nur über `{product}` bzw. `src/config/brand.ts`.
- Next.js 16: Middleware heißt `proxy` (`src/proxy.ts`); `params`/`searchParams` sind Promises; Doku liegt in
  `node_modules/next/dist/docs/`. Nach neuen Routen `pnpm typecheck` (führt `next typegen` aus).
- Datenbank: Nur über Migrationen in `supabase/migrations/` ändern. Jede mandantenbezogene Tabelle hat
  `organization_id`, RLS aktiv und Policies über die `private.*`-Hilfsfunktionen. Danach `pnpm db:reset && pnpm db:types`
  und RLS-Tests (`pnpm test:rls`) ergänzen.
- Geschützte Spalten nicht per `revoke update(col)` absichern (wirkungslos bei Tabellen-Grant), sondern per
  Trigger `private.protect_columns(...)`.
- In `security definer`-Triggern ist `current_user` der Funktionsbesitzer – Rollenprüfung dort über `auth.role()`/`private.*`, nicht über `current_user`.
- Kein `INSERT … RETURNING`, wenn der Einfügende die Zeile laut SELECT-Policy evtl. noch nicht sehen darf – ID vorab erzeugen.
- Neue `public`-Funktionen sind für `anon` nicht ausführbar (Default-Privileges); öffentliche RPCs explizit `grant execute … to anon`.
- Server Actions immer mit `requireStaff`/`requirePermission` + Zod-Validierung; Autorisierung zusätzlich per RLS.
- Service-Role-Client (`createServiceClient`) nur für Systemprozesse (Webhooks, Jobs) nach eigener Prüfung.
- Keine sensiblen Daten in Logs, URLs, Stripe-Metadaten, Push-Texten oder E-Mail-Betreffs.
- Stripe nur Testmodus; keine kostenpflichtigen Dienste ohne Freigabe; Vialwerk niemals verändern.
- Navigation zeigt nur fertige Module (`src/components/layout/nav-config.ts`) – keine funktionslosen Buttons.
- `IMPLEMENTATION_STATUS.md` nach jedem Modul ehrlich aktualisieren.
- Neue oder geänderte Funktionen auch im Hilfe-Center nachziehen (`src/content/help/`, Screenshots/PDFs per `pnpm help:shots`, siehe scripts/help/README.md).
- Jede neue oder geänderte nutzersichtbare Funktion: im selben PR Startseite, `/funktionen`, ggf. `/preise`, Hilfe-Center (Texte, Screenshots, PDFs), Sitemap, `CHANGELOG.md` und `src/content/changelog.ts` (Neuerungen) in de/en/tr nachziehen und ein stummes Funktionsvideo (16:9 + 9:16-Reels de/en/tr) aufnehmen; beim Livegang sofort Funktionsliste ergänzen und ein Instagram-Reel mit Musik und Titelbild in Metricool einplanen – Checkliste in `CONTRIBUTING.md`.
