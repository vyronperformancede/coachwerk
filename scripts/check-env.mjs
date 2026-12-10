#!/usr/bin/env node
// Aufruf: `pnpm env:check` (liest .env.local, falls vorhanden) oder
// `node --env-file=.env.production scripts/check-env.mjs --production`.
// Gibt nur Variablennamen und Befunde aus, niemals Werte.
import { existsSync } from "node:fs";
import { checkEnv } from "../src/lib/env-check.mjs";

const production = process.argv.includes("--production");
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && existsSync(".env.local")) process.loadEnvFile(".env.local");

const findings = checkEnv(process.env, { production });
const icon = { error: "✗", warn: "!", ok: "✓" };
for (const f of findings) console.log(`${icon[f.level]} ${f.key}: ${f.message}`);
const errors = findings.filter((f) => f.level === "error").length;
console.log(errors ? `\n${errors} Fehler – Deployment nicht starten.` : "\nKeine Fehler.");
process.exit(errors ? 1 : 0);
