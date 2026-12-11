import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Coach-Marktplatz Stufe 1: Kontoart, Kurzkennung, persönlicher Bereich für Selbst-Tracker.
 * Nur synthetische Daten. Der globale Schalter signup.self_tracking wird für den Test aktiviert und danach zurückgesetzt.
 */
const CODE = /^A1-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;
let flagBefore = false;

async function createTypedUser(label: string, accountType?: string): Promise<TestUser> {
  const email = `${label}-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  const password = `T3st!${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { full_name: `${label} Tester`, ...(accountType ? { account_type: accountType } : {}) },
  });
  if (error) throw error;
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

const setFlag = async (enabled: boolean) =>
  admin().from("feature_flags").upsert({ key: "signup.self_tracking", description: "Registrierung als Selbst-Tracker", enabled });

let selfA: TestUser;
let selfB: TestUser;
let coach: TestUser;

beforeAll(async () => {
  flagBefore = Boolean((await admin().from("feature_flags").select("enabled").eq("key", "signup.self_tracking").maybeSingle()).data?.enabled);
  await setFlag(true);
  selfA = await createTypedUser("self-a", "self");
  selfB = await createTypedUser("self-b", "self");
  coach = await createUser("self-coach");
});

afterAll(async () => {
  await setFlag(flagBefore);
});

describe("Kontoart und Kurzkennung", () => {
  it("Registrierung übernimmt 'self' nur bei aktivem Schalter; Kurzkennung immer", async () => {
    const pa = (await admin().from("profiles").select("account_type, public_code").eq("id", selfA.id).single()).data!;
    expect(pa.account_type).toBe("self");
    expect(pa.public_code).toMatch(CODE);

    await setFlag(false);
    const off = await createTypedUser("self-off", "self");
    const po = (await admin().from("profiles").select("account_type, public_code").eq("id", off.id).single()).data!;
    expect(po.account_type).toBeNull();
    expect(po.public_code).toMatch(CODE);
    expect(po.public_code).not.toBe(pa.public_code);
    await setFlag(true);

    const junk = await createTypedUser("self-junk", "admin");
    expect((await admin().from("profiles").select("account_type").eq("id", junk.id).single()).data?.account_type).toBeNull();
  });

  it("Kontoart und Kurzkennung sind nicht selbst änderbar", async () => {
    expect((await selfA.client.from("profiles").update({ account_type: "coach" }).eq("id", selfA.id)).error).not.toBeNull();
    expect((await selfA.client.from("profiles").update({ public_code: "A1-AAAA-AAAA" }).eq("id", selfA.id)).error).not.toBeNull();
  });

  it("Schalterzustand ist ohne Anmeldung abfragbar", async () => {
    const anon = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const { data, error } = await anon.rpc("self_tracking_signup_enabled");
    expect(error).toBeNull();
    expect(data).toBe(true);
  });
});

describe("Persönlicher Bereich", () => {
  let orgA: string;
  let clientA: string;

  it("wird idempotent mit Kundenakte und Kundenrolle angelegt, mit Nutzer- statt Coach-Testphase", async () => {
    const first = await selfA.client.rpc("create_personal_workspace");
    expect(first.error).toBeNull();
    orgA = first.data as string;
    const again = await selfA.client.rpc("create_personal_workspace");
    expect(again.data).toBe(orgA);

    const org = (await admin().from("organizations").select("kind, created_by").eq("id", orgA).single()).data!;
    expect(org).toEqual({ kind: "personal", created_by: selfA.id });
    const members = (await admin().from("organization_members").select("user_id, role").eq("organization_id", orgA)).data!;
    expect(members).toEqual([{ user_id: selfA.id, role: "client" }]);
    const clients = (await admin().from("clients").select("id, user_id, status").eq("organization_id", orgA)).data!;
    expect(clients).toHaveLength(1);
    expect(clients[0]).toMatchObject({ user_id: selfA.id, status: "active" });
    clientA = clients[0].id;
    const sub = (await admin().from("subscriptions").select("status, subscription_plans(key)").eq("organization_id", orgA).single()).data!;
    expect(sub.status).toBe("trialing");
    expect((sub.subscription_plans as unknown as { key: string }).key).toBe("consumer_basic");
    expect((await admin().from("automations").select("id").eq("organization_id", orgA)).data).toEqual([]);
  });

  it("hat in der Testphase nur den Basic-Umfang (ohne Ernährung)", async () => {
    const { data, error } = await selfA.client.rpc("my_org_features", { p_org: orgA });
    expect(error).toBeNull();
    expect(data).toContain("self_tracking");
    expect(data).not.toContain("nutrition");
  });

  it("Art des Bereichs ist nicht änderbar", async () => {
    const res = await selfA.client.from("organizations").update({ kind: "coach" }).eq("id", orgA).select("id");
    expect(res.error !== null || (res.data ?? []).length === 0).toBe(true);
    expect((await admin().from("organizations").select("kind").eq("id", orgA).single()).data?.kind).toBe("personal");
  });

  it("Selbst-Tracker pflegt eigene Gewohnheiten, fremde nicht", async () => {
    const habit = { id: randomUUID(), organization_id: orgA, client_id: clientA, title: "10.000 Schritte", start_date: "2026-12-11", created_by: selfA.id };
    expect((await selfA.client.from("habits").insert(habit)).error).toBeNull();
    expect((await selfA.client.from("habits").update({ archived_at: new Date().toISOString() }).eq("id", habit.id)).error).toBeNull();

    await selfB.client.rpc("create_personal_workspace");
    expect((await selfB.client.from("habits").select("id").eq("id", habit.id)).data).toEqual([]);
    const foreign = await selfB.client.from("habits").insert({ ...habit, id: randomUUID(), created_by: selfB.id });
    expect(foreign.error).not.toBeNull();
  });

  it("Selbst-Tracker legt keine Coach-Organisation an", async () => {
    const { error } = await selfA.client.rpc("create_organization", { p_name: "Darf nicht", p_slug: slug("self") });
    expect(error?.message).toContain("account_type_self");
  });
});

describe("Coach-Konten", () => {
  it("bekommen keinen persönlichen Bereich und werden beim Anlegen der Organisation als Coach markiert", async () => {
    expect((await coach.client.rpc("create_personal_workspace")).error).not.toBeNull();
    const { data: org, error } = await coach.client.rpc("create_organization", { p_name: "Coach Self Test", p_slug: slug("selfcoach") });
    expect(error).toBeNull();
    expect((await admin().from("profiles").select("account_type").eq("id", coach.id).single()).data?.account_type).toBe("coach");
    expect((await admin().from("organizations").select("kind").eq("id", org as string).single()).data?.kind).toBe("coach");
    expect((await admin().from("subscriptions").select("status").eq("organization_id", org as string).single()).data?.status).toBe("trialing");
  });

  it("Kunden eines Coaches legen weiterhin keine Gewohnheiten selbst an", async () => {
    const { data: org } = await coach.client.rpc("create_organization", { p_name: "Coach Habit Test", p_slug: slug("selfcoach2") });
    const kunde = await createUser("self-kunde");
    const clientId = randomUUID();
    await admin().from("clients").insert({ id: clientId, organization_id: org as string, user_id: kunde.id, status: "active", first_name: "Kunde" });
    await admin().from("organization_members").insert({ organization_id: org as string, user_id: kunde.id, role: "client" });
    const res = await kunde.client.from("habits").insert({ id: randomUUID(), organization_id: org as string, client_id: clientId, title: "x", start_date: "2026-12-11" });
    expect(res.error).not.toBeNull();
  });
});
