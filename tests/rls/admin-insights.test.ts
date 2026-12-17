import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/**
 * Admin-Auswertungen (Umsatz, Trichter, Kosten, Handlungsliste, Funktionsnutzung, Wochenbericht) und
 * Herkunft neuer Konten: nur Super-Admins mit 2FA lesen; Herkunft wird bereinigt gespeichert.
 */
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

let superAdmin: TestUser;
let coach: TestUser;
let org: string;

const RPCS: [string, Record<string, unknown>?][] = [
  ["admin_revenue_overview"], ["admin_funnel", { p_days: 90 }], ["admin_org_costs", { p_days: 30 }],
  ["admin_action_list"], ["admin_feature_usage", { p_days: 30 }], ["admin_weekly_snapshot"],
];

beforeAll(async () => {
  superAdmin = await createSuperAdmin("insights-admin");
  coach = await createUser("insights-coach");
  org = (await coach.client.rpc("create_organization", { p_name: "Insights Org", p_slug: slug("insights") })).data as string;
  expect(org).toBeTruthy();
});

describe("Admin-Auswertungen", () => {
  it("nur Super-Admins mit 2FA dürfen die Auswertungen abrufen", async () => {
    const noMfa = await createSuperAdmin("insights-nomfa", { mfa: false });
    for (const [name, args] of RPCS) {
      expect((await coach.client.rpc(name, args)).error, `${name} coach`).toBeTruthy();
      expect((await noMfa.client.rpc(name, args)).error, `${name} ohne 2FA`).toBeTruthy();
      expect((await anon().rpc(name, args)).error, `${name} anon`).toBeTruthy();
      expect((await superAdmin.client.rpc(name, args)).error, `${name} admin`).toBeNull();
    }
  });

  it("liefert die neue Organisation im Trichter und in der Handlungsliste, ohne Demo-Organisationen", async () => {
    // Testphase endet morgen
    await admin().from("subscriptions").update({ trial_end: new Date(Date.now() + 86_400_000).toISOString() }).eq("organization_id", org);
    const funnel = (await superAdmin.client.rpc("admin_funnel", { p_days: 30, p_kind: "coach" })).data as { source: string; registered: number }[];
    expect(funnel.reduce((a, r) => a + Number(r.registered), 0)).toBeGreaterThanOrEqual(1);
    const list = (await superAdmin.client.rpc("admin_action_list")).data as { trials: { id: string }[] };
    expect(list.trials.some((r) => r.id === org)).toBe(true);
    // Demo-Organisation taucht nicht auf
    await admin().from("organizations").update({ is_demo: true }).eq("id", org);
    const list2 = (await superAdmin.client.rpc("admin_action_list")).data as { trials: { id: string }[] };
    expect(list2.trials.some((r) => r.id === org)).toBe(false);
    await admin().from("organizations").update({ is_demo: false }).eq("id", org);
  });

  it("ungültige Zeiträume werden abgelehnt", async () => {
    expect((await superAdmin.client.rpc("admin_funnel", { p_days: 1 })).error).toBeTruthy();
    expect((await superAdmin.client.rpc("admin_funnel", { p_days: 30, p_kind: "x" })).error).toBeTruthy();
    expect((await superAdmin.client.rpc("admin_org_costs", { p_days: 9999 })).error).toBeTruthy();
  });

  it("Erinnerung: nur Super-Admin, nur bekannte Betreffs, höchstens eine je 72 Stunden", async () => {
    const args = { p_org: org, p_kind: "trial_ending", p_subject_key: "emails.reminder.trial.subject", p_bodies: { de: "Hallo Test", en: "Hi Test", tr: "Merhaba" } };
    expect((await coach.client.rpc("admin_queue_reminder", args)).error).toBeTruthy();
    expect((await superAdmin.client.rpc("admin_queue_reminder", { ...args, p_subject_key: "emails.automation.footer" })).error).toBeTruthy();
    expect((await superAdmin.client.rpc("admin_queue_reminder", args)).error).toBeNull();
    const second = await superAdmin.client.rpc("admin_queue_reminder", args);
    expect(second.error?.message).toContain("reminder_recent");
    const mails = (await admin().from("email_outbox").select("to_user_id, subject_key, body").eq("organization_id", org).eq("subject_key", "emails.reminder.trial.subject")).data ?? [];
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to_user_id: coach.id, body: "Hallo Test" });
    // Tabelle für Nutzer nicht lesbar
    expect((await coach.client.from("admin_reminders").select("*")).data ?? []).toHaveLength(0);
  });
});

describe("Herkunft neuer Konten", () => {
  it("speichert Angabe und bereinigte UTM-Werte aus den Registrierungsdaten", async () => {
    const email = `src-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
    const { data, error } = await admin().auth.admin.createUser({
      email, password: `T3st!${randomUUID()}`, email_confirm: true,
      user_metadata: { full_name: "Quelle", signup_source: "instagram", utm_source: "IG Story!", utm_campaign: "Launch-2027", utm_medium: "<script>" },
    });
    expect(error).toBeNull();
    const row = (await admin().from("signup_attribution").select("*").eq("user_id", data.user!.id).single()).data;
    expect(row).toMatchObject({ source: "instagram", utm_source: "igstory", utm_campaign: "launch-2027", utm_medium: "script" });
  });

  it("unbekannte Angaben werden ignoriert, die Registrierung klappt trotzdem", async () => {
    const { data, error } = await admin().auth.admin.createUser({
      email: `src-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`, password: `T3st!${randomUUID()}`, email_confirm: true,
      user_metadata: { full_name: "Quatsch", signup_source: "hacker" },
    });
    expect(error).toBeNull();
    expect((await admin().from("signup_attribution").select("*").eq("user_id", data.user!.id)).data).toHaveLength(0);
  });

  it("nach Google/Apple: einmalig per RPC, nur für sich selbst; nur Super-Admins lesen", async () => {
    const u = await createUser("src-social");
    expect((await u.client.rpc("record_signup_source", { p_source: "tiktok" })).error).toBeNull();
    // zweiter Aufruf ändert nichts
    expect((await u.client.rpc("record_signup_source", { p_source: "google" })).error).toBeNull();
    expect((await admin().from("signup_attribution").select("source").eq("user_id", u.id).single()).data?.source).toBe("tiktok");
    expect((await u.client.from("signup_attribution").select("*")).data ?? []).toHaveLength(0);
    expect((await anon().rpc("record_signup_source", { p_source: "tiktok" })).error).toBeTruthy();
    expect(((await superAdmin.client.from("signup_attribution").select("user_id").eq("user_id", u.id)).data ?? [])).toHaveLength(1);
    // Quelle erscheint im Trichter, sobald eine Organisation existiert
    const o = (await u.client.rpc("create_organization", { p_name: "Social Org", p_slug: slug("social") })).data as string;
    expect(o).toBeTruthy();
    const funnel = (await superAdmin.client.rpc("admin_funnel", { p_days: 30 })).data as { source: string }[];
    expect(funnel.some((r) => r.source === "tiktok")).toBe(true);
  });
});
