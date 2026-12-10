# Tests

| Ebene | Werkzeug | Befehl | Inhalt |
|---|---|---|---|
| Unit | Vitest | `pnpm test` | reine Logik (CSV …) |
| Datenbank/RLS | Vitest + lokaler Supabase-Stack | `pnpm test:rls` | Mandantentrennung, Rollen, Einladungen, Mass Assignment |
| End-to-End | Playwright (Desktop + Pixel 7) | `pnpm build && pnpm start` dann `PW_CHANNEL=chrome pnpm test:e2e` | Hauptabläufe im Browser, E-Mails über Mailpit |
| Barrierefreiheit | Playwright + axe-core | Teil von `pnpm test:e2e` (`tests/e2e/a11y.spec.ts`, Abschnitt im Coach-Ablauf) | WCAG 2.1 A/AA, schwerwiegende/kritische Befunde schlagen fehl |
| Statisch | tsc, ESLint | `pnpm typecheck`, `pnpm lint` | |
| Umgebung | Node-Skript | `pnpm env:check` | Pflichtvariablen, Stripe-Testmodus, keine Geheimnisse im Browser |

CI (`.github/workflows/ci.yml`): Lint, Typecheck, Unit-Tests, Build und `pnpm audit` bei Push auf `main` und PRs;
RLS-Tests nur manuell (`workflow_dispatch`). E2E läuft lokal.

Hinweise:
- Vor jedem vollständigen E2E-Lauf den Server neu starten (In-Memory-Rate-Limits der Registrierung).
- Abläufe bauen aufeinander auf (seriell); einzelne Abläufe mit `-g "Coach-Registrierung|<Name>"` zusammen mit der Registrierung starten.

Demo-Daten: `pnpm demo:seed` legt eine markierte Demo-Organisation mit fiktiven Konten an (Passwort wird einmalig
ausgegeben), `pnpm demo:seed --remove` entfernt sie. Nur lokal bzw. mit ausdrücklicher Staging-Freigabe.

Regeln:
- Ausschließlich synthetische Testdaten (`*@test.coachwerk.invalid`).
- Jede neue Tabelle braucht RLS-Tests mit mindestens zwei Organisationen.
- RLS-Tests legen eigene Nutzer/Organisationen an und sind wiederholbar ohne DB-Reset.
