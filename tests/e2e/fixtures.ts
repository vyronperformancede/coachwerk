import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { test } from "@playwright/test";

/** Synthetische Testumgebung für die Erweiterungsmodule (direkt über die lokale Datenbank, ohne UI-Registrierung). */
function env(name: string) {
  if (process.env[name]) return process.env[name]!;
  const line = readFileSync(".env.local", "utf8").split("\n").find((l) => l.startsWith(`${name}=`));
  return line?.slice(name.length + 1).trim() ?? "";
}
export const service = () => createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });

export interface Account { id: string; email: string; password: string; client: SupabaseClient }

export async function account(label: string, fullName: string): Promise<Account> {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `E2e!${randomUUID()}`;
  const { data, error } = await service().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error) throw error;
  const client = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: sErr } = await client.auth.signInWithPassword({ email, password });
  if (sErr) throw sErr;
  return { id: data.user.id, email, password, client };
}

/** Coach mit eigener Organisation (Tarif: Testphase mit allen Funktionen gemäß Standard). */
export async function coachWithOrg(label = "ext-coach") {
  const coach = await account(label, "Clara Coach");
  const { data: org, error } = await coach.client.rpc("create_organization", { p_name: `Studio ${label}`, p_slug: `${label}-${randomUUID().slice(0, 6)}` });
  if (error) throw error;
  await service().from("organizations").update({ onboarding_completed_at: new Date().toISOString() }).eq("id", org);
  const { data: member } = await service().from("organization_members").select("id").eq("organization_id", org).eq("user_id", coach.id).single();
  return { coach, orgId: org as string, memberId: member!.id as string };
}

/** Kunde mit App-Konto, dem Coach zugewiesen. */
export async function clientFor(orgId: string, memberId: string, first: string, last: string) {
  const user = await account(`ext-${first.toLowerCase()}`, `${first} ${last}`);
  const id = randomUUID();
  const { error } = await service().from("clients").insert({ id, organization_id: orgId, first_name: first, last_name: last, user_id: user.id, status: "active", email: user.email });
  if (error) throw error;
  await service().from("organization_members").insert({ organization_id: orgId, user_id: user.id, role: "client" });
  await service().from("coach_client_assignments").insert({ organization_id: orgId, client_id: id, member_id: memberId, is_primary: true });
  return { id, user };
}

export const isoDay = (offset: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

/** Individueller, veröffentlichter Plan (1 Woche, Montag–Sonntag gleiche Übung) + Zuweisung. */
export async function individualProgram(orgId: string, clientId: string, exerciseName = "Kniebeuge") {
  const s = service();
  const { data: ex } = await s.from("exercises").select("id, name_de").is("organization_id", null).ilike("name_de", `${exerciseName}%`).limit(1).single();
  const program = randomUUID(), ver = randomUUID(), week = randomUUID();
  await s.from("workout_programs").insert({ id: program, organization_id: orgId, name: "Kraftblock A", client_id: clientId });
  await s.from("workout_program_versions").insert({ id: ver, program_id: program, organization_id: orgId, version: 1, status: "published", effective_from: isoDay(-60), published_at: new Date().toISOString() });
  await s.from("workout_weeks").insert({ id: week, version_id: ver, organization_id: orgId, week_index: 0 });
  for (let day = 0; day < 7; day++) {
    const dayId = randomUUID();
    await s.from("workout_days").insert({ id: dayId, week_id: week, organization_id: orgId, day_index: day, name: "Ganzkörper" });
    await s.from("workout_exercises").insert({ day_id: dayId, organization_id: orgId, exercise_id: ex!.id, sort_order: 0, sets: 3, reps_min: 8, reps_max: 10, weight_kg: 60 });
  }
  await s.from("program_assignments").insert({ organization_id: orgId, program_id: program, client_id: clientId, start_date: isoDay(-60), repeat: true, status: "active" });
  return { programId: program, exerciseId: ex!.id as string, exerciseName: ex!.name_de as string };
}

/** Dokumentierte Einheiten: pro Eintrag ein Tagesversatz und Sätze (Gewicht × Wdh.). */
export async function loggedSessions(orgId: string, clientId: string, exerciseId: string, exerciseName: string, entries: { offset: number; sets: [number, number][] }[]) {
  const s = service();
  for (const e of entries) {
    const id = randomUUID();
    const start = new Date(`${isoDay(e.offset)}T09:00:00Z`);
    await s.from("workout_sessions").insert({ id, organization_id: orgId, client_id: clientId, title: "Ganzkörper", status: "completed", started_at: start.toISOString(), finished_at: new Date(start.getTime() + 55 * 60000).toISOString(), perceived_exertion: 7 });
    const rows = e.sets.map(([w, r], i) => ({ id: randomUUID(), session_id: id, organization_id: orgId, client_id: clientId, exercise_id: exerciseId, exercise_name: exerciseName, set_index: i, weight_kg: w, reps: r, completed: true, completed_at: start.toISOString() }));
    const { error } = await s.from("workout_sets").insert(rows);
    if (error) throw error;
  }
}

/** Eingereichter Check-in mit Gewichtsfrage. */
export async function submittedCheckin(orgId: string, clientId: string, offset: number, weight: number, opts: { call?: boolean } = {}) {
  const s = service();
  const id = randomUUID();
  const questions = [{ key: "weight", kind: "number", label: "Körpergewicht", required: true, config: { unit: "kg", step: 0.1 }, metric_key: "weight" }];
  const { error } = await s.from("checkins").insert({ id, organization_id: orgId, client_id: clientId, title: "Wöchentlicher Check-in", questions, due_date: isoDay(offset), status: "submitted", submitted_at: new Date(`${isoDay(offset)}T10:00:00Z`).toISOString(), call_requested: !!opts.call });
  if (error) throw error;
  await s.from("checkin_answers").insert({ checkin_id: id, organization_id: orgId, client_id: clientId, question_key: "weight", kind: "number", metric_key: "weight", value_number: weight });
  return id;
}

export async function login(page: Page, email: string, password: string) {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.goto("/login");
    await page.getByLabel("E-Mail-Adresse").fill(email);
    await page.getByLabel("Passwort").fill(password);
    await page.getByRole("button", { name: "Anmelden", exact: true }).click();
    const limited = page.getByText("Zu viele Versuche. Bitte warte einen Moment.");
    const outcome = await Promise.race([
      page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 10_000 }).then(() => "ok"),
      limited.waitFor({ timeout: 10_000 }).then(() => "limited"),
    ]).catch(() => "other");
    if (outcome !== "limited") return;
    test.info().setTimeout(test.info().timeout + 75_000);
    await page.waitForTimeout(61_000);
  }
}
