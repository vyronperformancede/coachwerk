import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/**
 * Mandantentrennung & Rollen – läuft gegen den lokalen Supabase-Stack.
 * Zwei getrennte Testorganisationen (A, B) mit synthetischen Daten.
 */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, coachA2: TestUser, clientA: TestUser, outsider: TestUser;
let orgA: string, orgB: string, clientRowA: string, clientRowA2: string, clientRowB: string;

async function addMember(org: string, user: TestUser, role: string) {
  const { data, error } = await admin().from("organization_members").insert({ organization_id: org, user_id: user.id, role }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

beforeAll(async () => {
  [ownerA, ownerB, coachA, coachA2, clientA, outsider] = await Promise.all(
    ["ownerA", "ownerB", "coachA", "coachA2", "clientA", "outsider"].map(createUser),
  );

  const a = await ownerA.client.rpc("create_organization", { p_name: "Testorg A", p_slug: slug("org-a") });
  expect(a.error).toBeNull();
  orgA = a.data as string;
  const b = await ownerB.client.rpc("create_organization", { p_name: "Testorg B", p_slug: slug("org-b") });
  expect(b.error).toBeNull();
  orgB = b.data as string;

  const coachMember = await addMember(orgA, coachA, "coach");
  await addMember(orgA, coachA2, "coach");

  const insA = await ownerA.client.from("clients").insert({ organization_id: orgA, first_name: "Kunde", last_name: "A1", email: clientA.email }).select("id").single();
  expect(insA.error).toBeNull();
  clientRowA = insA.data!.id;
  const insA2 = await ownerA.client.from("clients").insert({ organization_id: orgA, first_name: "Kunde", last_name: "A2" }).select("id").single();
  clientRowA2 = insA2.data!.id;
  const insB = await ownerB.client.from("clients").insert({ organization_id: orgB, first_name: "Kunde", last_name: "B1" }).select("id").single();
  clientRowB = insB.data!.id;

  // coachA ist nur clientRowA zugewiesen
  const asg = await ownerA.client.from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: coachMember, is_primary: true });
  expect(asg.error).toBeNull();

  // Interne + geteilte Notiz
  await ownerA.client.from("client_notes").insert([
    { organization_id: orgA, client_id: clientRowA, author_id: ownerA.id, visibility: "internal", body: "interne Notiz" },
    { organization_id: orgA, client_id: clientRowA, author_id: ownerA.id, visibility: "shared", body: "geteilte Notiz" },
  ]);

  // Kunde per Einladung verknüpfen
  const token = randomBytes(32).toString("base64url");
  const inv = await ownerA.client.from("invitations").insert({
    organization_id: orgA, email: clientA.email, role: "client", client_id: clientRowA,
    token_hash: createHash("sha256").update(token).digest("hex"), invited_by: ownerA.id,
    expires_at: new Date(Date.now() + 86400000).toISOString(),
  });
  expect(inv.error).toBeNull();
  const acc = await clientA.client.rpc("accept_invitation", { p_token: token, p_confirm_adult: true });
  expect(acc.error).toBeNull();
});

describe("Organisationsisolierung", () => {
  it("Owner A sieht nur eigene Organisation", async () => {
    const { data } = await ownerA.client.from("organizations").select("id");
    expect(data!.map((o) => o.id)).toEqual([orgA]);
  });

  it("Owner B sieht keine Kunden von A", async () => {
    const { data } = await ownerB.client.from("clients").select("id");
    expect(data!.map((c) => c.id)).toEqual([clientRowB]);
  });

  it("Direkter Zugriff (IDOR) auf fremden Kunden liefert nichts", async () => {
    const { data } = await ownerB.client.from("clients").select("id").eq("id", clientRowA);
    expect(data).toEqual([]);
  });

  it("Fremder Owner kann keinen Kunden in Org A anlegen", async () => {
    const { error } = await ownerB.client.from("clients").insert({ organization_id: orgA, first_name: "Eindringling" });
    expect(error).not.toBeNull();
  });

  it("Fremder Owner kann Kunden in Org A nicht ändern oder löschen", async () => {
    const upd = await ownerB.client.from("clients").update({ first_name: "X" }).eq("id", clientRowA).select();
    expect(upd.data ?? []).toEqual([]);
    const del = await ownerB.client.from("clients").delete().eq("id", clientRowA).select();
    expect(del.data ?? []).toEqual([]);
    const check = await admin().from("clients").select("first_name").eq("id", clientRowA).single();
    expect(check.data!.first_name).toBe("Kunde");
  });

  it("Nicht-Mitglied sieht weder Organisationen noch Kunden noch Mitglieder", async () => {
    expect((await outsider.client.from("organizations").select("id")).data).toEqual([]);
    expect((await outsider.client.from("clients").select("id")).data).toEqual([]);
    expect((await outsider.client.from("organization_members").select("id")).data).toEqual([]);
  });

  it("Niemand kann sich selbst in eine fremde Organisation eintragen", async () => {
    const { error } = await outsider.client.from("organization_members").insert({ organization_id: orgA, user_id: outsider.id, role: "owner" });
    expect(error).not.toBeNull();
    const { error: e2 } = await outsider.client.from("organization_members").insert({ organization_id: orgA, user_id: outsider.id, role: "coach" });
    expect(e2).not.toBeNull();
  });

  it("Zuweisung über Organisationsgrenzen wird verhindert", async () => {
    const { data: m } = await admin().from("organization_members").select("id").eq("organization_id", orgB).eq("user_id", ownerB.id).single();
    const { error } = await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: m!.id });
    expect(error).not.toBeNull();
  });
});

describe("Rollen innerhalb einer Organisation", () => {
  it("Coach sieht nur zugewiesene Kunden", async () => {
    const { data } = await coachA.client.from("clients").select("id");
    expect(data!.map((c) => c.id)).toEqual([clientRowA]);
    const { data: other } = await coachA2.client.from("clients").select("id");
    expect(other).toEqual([]);
  });

  it("Coach ohne Zuweisung kann Kunden nicht bearbeiten", async () => {
    const { data } = await coachA2.client.from("clients").update({ goals: "x" }).eq("id", clientRowA2).select();
    expect(data ?? []).toEqual([]);
  });

  it("Coach kann keine Teammitglieder verwalten", async () => {
    const { error } = await coachA.client.from("organization_members").insert({ organization_id: orgA, user_id: outsider.id, role: "coach" });
    expect(error).not.toBeNull();
  });

  it("Owner-Rolle kann nicht per API vergeben werden", async () => {
    const { error } = await ownerA.client.from("organization_members").insert({ organization_id: orgA, user_id: outsider.id, role: "owner" });
    expect(error).not.toBeNull();
  });

  it("Mass Assignment: client_number/organization_id nicht änderbar", async () => {
    const { error } = await ownerA.client.from("clients").update({ organization_id: orgB }).eq("id", clientRowA);
    expect(error).not.toBeNull();
    const { error: e2 } = await ownerA.client.from("clients").update({ client_number: 1 }).eq("id", clientRowA);
    expect(e2).not.toBeNull();
  });

  it("Kundennummern werden fortlaufend pro Organisation vergeben", async () => {
    const { data } = await admin().from("clients").select("client_number").eq("organization_id", orgA).order("client_number");
    expect(data!.map((r) => r.client_number)).toEqual([1001, 1002]);
  });
});

describe("Kundenzugriff", () => {
  it("Kunde sieht nur den eigenen Kundendatensatz", async () => {
    const { data } = await clientA.client.from("clients").select("id, status");
    expect(data).toEqual([{ id: clientRowA, status: "onboarding" }]);
  });

  it("Kunde sieht geteilte, aber keine internen Notizen", async () => {
    const { data } = await clientA.client.from("client_notes").select("body");
    expect(data!.map((n) => n.body)).toEqual(["geteilte Notiz"]);
  });

  it("Coach mit Zuweisung sieht interne Notizen", async () => {
    const { data } = await coachA.client.from("client_notes").select("visibility").order("visibility");
    expect(data!.map((n) => n.visibility)).toEqual(["internal", "shared"]);
  });

  it("Kunde kann eigenen Datensatz nicht ändern und keine Mitglieder sehen", async () => {
    const { data } = await clientA.client.from("clients").update({ status: "active" }).eq("id", clientRowA).select();
    expect(data ?? []).toEqual([]);
    const { data: members } = await clientA.client.from("organization_members").select("user_id");
    expect(members!.map((m) => m.user_id)).toEqual([clientA.id]);
  });

  it("Kunde sieht keine Einladungen", async () => {
    const { data } = await clientA.client.from("invitations").select("id");
    expect(data).toEqual([]);
  });
});

describe("Einladungen", () => {
  it("Einladung ist nur einmal verwendbar und an die E-Mail gebunden", async () => {
    const token = randomBytes(32).toString("base64url");
    const ins = await admin().from("clients").insert({ organization_id: orgA, first_name: "Neu" }).select("id").single();
    await admin().from("invitations").insert({
      organization_id: orgA, email: "jemand-anders@test.coachwerk.invalid", role: "client", client_id: ins.data!.id,
      token_hash: createHash("sha256").update(token).digest("hex"), invited_by: ownerA.id,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });
    const { error } = await outsider.client.rpc("accept_invitation", { p_token: token, p_confirm_adult: true });
    expect(error?.message).toContain("invitation_email_mismatch");
  });

  it("Abgelaufene Einladung wird abgelehnt", async () => {
    const token = randomBytes(32).toString("base64url");
    const ins = await admin().from("clients").insert({ organization_id: orgA, first_name: "Alt" }).select("id").single();
    await admin().from("invitations").insert({
      organization_id: orgA, email: outsider.email, role: "client", client_id: ins.data!.id,
      token_hash: createHash("sha256").update(token).digest("hex"), invited_by: ownerA.id,
      expires_at: new Date(Date.now() - 1000).toISOString(),
    });
    const { error } = await outsider.client.rpc("accept_invitation", { p_token: token, p_confirm_adult: true });
    expect(error?.message).toContain("invitation_expired");
  });

  it("Kunden-Einladung erfordert Volljährigkeitsbestätigung", async () => {
    const token = randomBytes(32).toString("base64url");
    const ins = await admin().from("clients").insert({ organization_id: orgA, first_name: "Jung" }).select("id").single();
    await admin().from("invitations").insert({
      organization_id: orgA, email: outsider.email, role: "client", client_id: ins.data!.id,
      token_hash: createHash("sha256").update(token).digest("hex"), invited_by: ownerA.id,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
    });
    const { error } = await outsider.client.rpc("accept_invitation", { p_token: token, p_confirm_adult: false });
    expect(error?.message).toContain("adult_confirmation_required");
  });
});

describe("Super-Admin", () => {
  it("Super-Admin hat standardmäßig keinen Zugriff auf Kundendaten", async () => {
    await admin().from("platform_admins").insert({ user_id: outsider.id });
    const { data } = await outsider.client.from("clients").select("id");
    expect(data).toEqual([]);
    await admin().from("platform_admins").delete().eq("user_id", outsider.id);
  });

  it("Audit-Log ist nur für Owner sichtbar und nicht beschreibbar", async () => {
    const own = await ownerA.client.from("audit_logs").select("action").eq("organization_id", orgA);
    expect(own.data!.length).toBeGreaterThan(0);
    const coach = await coachA.client.from("audit_logs").select("action");
    expect(coach.data).toEqual([]);
    const ins = await ownerA.client.from("audit_logs").insert({ organization_id: orgA, action: "fake", entity_type: "x" });
    expect(ins.error).not.toBeNull();
  });
});

describe("Aufgaben", () => {
  it("Kunde kann eigene Aufgabe abhaken, aber nicht umschreiben", async () => {
    const { data: t, error } = await ownerA.client.from("tasks")
      .insert({ organization_id: orgA, client_id: clientRowA, created_by: ownerA.id, audience: "client", title: "Meal Prep" })
      .select("id").single();
    expect(error).toBeNull();
    const done = await clientA.client.from("tasks").update({ status: "done" }).eq("id", t!.id).select("status");
    expect(done.data).toEqual([{ status: "done" }]);
    const hack = await clientA.client.from("tasks").update({ title: "geändert" }).eq("id", t!.id);
    expect(hack.error).not.toBeNull();
  });

  it("Team-Aufgaben sind für Kunden unsichtbar", async () => {
    await ownerA.client.from("tasks").insert({ organization_id: orgA, client_id: clientRowA, created_by: ownerA.id, audience: "team", title: "Plan prüfen" });
    const { data } = await clientA.client.from("tasks").select("title");
    expect(data!.map((r) => r.title)).not.toContain("Plan prüfen");
  });
});
