# Tests

| Ebene | Werkzeug | Befehl | Inhalt |
|---|---|---|---|
| Unit | Vitest | `pnpm test` | reine Logik (CSV …) |
| Datenbank/RLS | Vitest + lokaler Supabase-Stack | `pnpm test:rls` | Mandantentrennung, Rollen, Einladungen, Mass Assignment |
| End-to-End | Playwright (Desktop + Pixel 7) | `pnpm build && pnpm start` dann `PW_CHANNEL=chrome pnpm test:e2e` | Hauptabläufe im Browser, E-Mails über Mailpit |
| Statisch | tsc, ESLint | `pnpm typecheck`, `pnpm lint` | |

Regeln:
- Ausschließlich synthetische Testdaten (`*@test.coachwerk.invalid`).
- Jede neue Tabelle braucht RLS-Tests mit mindestens zwei Organisationen.
- RLS-Tests legen eigene Nutzer/Organisationen an und sind wiederholbar ohne DB-Reset.
