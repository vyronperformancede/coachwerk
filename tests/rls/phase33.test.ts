import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/** Phase 33: Kundenübergabe, Anamnesebogen, Support-Tickets. Nur synthetische Daten. */
let owner: TestUser, coach1: TestUser, coach2: TestUser, outsider: TestUser, clientUser: TestUser, otherClient: TestUser;
let org: string, otherOrg: string, clientRow: string, otherClientRow: string, m1: string, m2: string, outsiderMember: string;

beforeAll(async () => {
  [owner, coach1, coach2, outsider, clientUser, otherClient] = await Promise.all(["h-owner", "h-coach1", "h-coach2", "h-out", "h-client", "h-client2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Übergabe A", p_slug: slug("ho-a") })).data as string;
  otherOrg = (await outsider.client.rpc("create_organization", { p_name: "Übergabe B", p_slug: slug("ho-b") })).data as string;
  const a = admin();
  m1 = (await a.from("organization_members").insert({ organization_id: org, user_id: coach1.id, role: "coach" }).select("id").single()).data!.id;
  m2 = (await a.from("organization_members").insert({ organization_id: org, user_id: coach2.id, role: "coach" }).select("id").single()).data!.id;
  outsiderMember = (await a.from("organization_members").select("id").eq("organization_id", otherOrg).eq("user_id", outsider.id).single()).data!.id;
  clientRow = randomUUID(); otherClientRow = randomUUID();
  await a.from("clients").insert([
    { id: clientRow, organization_id: org, first_name: "Synth", user_id: clientUser.id, status: "active" },
    { id: otherClientRow, organization_id: org, first_name: "Synth2", user_id: otherClient.id, status: "active" },
  ]);
  await a.from("organization_members").insert([{ organization_id: org, user_id: clientUser.id, role: "client" }, { organization_id: org, user_id: otherClient.id, role: "client" }]);
  await a.from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: m1, is_primary: true });
});

describe("Kundenübergabe", () => {
  it("nur mit clients.reassign; Übergabe ersetzt Coach, Zugriff wechselt, Audit + Hinweis", async () => {
    expect((await coach1.client.rpc("reassign_client", { p_client: clientRow, p_member: m2, p_mode: "transfer" })).error).not.toBeNull();
    expect((await outsider.client.rpc("reassign_client", { p_client: clientRow, p_member: m2, p_mode: "transfer" })).error).not.toBeNull();
    expect((await owner.client.rpc("reassign_client", { p_client: clientRow, p_member: outsiderMember, p_mode: "add" })).error).not.toBeNull();
    expect((await owner.client.rpc("reassign_client", { p_client: clientRow, p_member: m2, p_mode: "steal" })).error).not.toBeNull();

    expect((await owner.client.rpc("reassign_client", { p_client: clientRow, p_member: m2, p_mode: "transfer" })).error).toBeNull();
    const rows = (await admin().from("coach_client_assignments").select("member_id, is_primary").eq("client_id", clientRow)).data;
    expect(rows).toEqual([{ member_id: m2, is_primary: true }]);
    expect((await coach1.client.from("clients").select("id").eq("id", clientRow)).data).toEqual([]);
    expect((await coach2.client.from("clients").select("id").eq("id", clientRow)).data).toHaveLength(1);
    expect((await coach2.client.from("notifications").select("type_key").eq("type_key", "coach.client_assigned")).data).toHaveLength(1);

    // Co-Coach hinzufügen und wieder entfernen; Hauptbetreuung wandert beim Entfernen weiter
    expect((await owner.client.rpc("reassign_client", { p_client: clientRow, p_member: m1, p_mode: "add" })).error).toBeNull();
    expect((await owner.client.rpc("reassign_client", { p_client: clientRow, p_member: m2, p_mode: "remove" })).error).toBeNull();
    expect((await admin().from("coach_client_assignments").select("member_id, is_primary").eq("client_id", clientRow)).data).toEqual([{ member_id: m1, is_primary: true }]);
    const audit = (await admin().from("audit_logs").select("action").eq("entity_id", clientRow)).data ?? [];
    expect(audit.filter((x) => x.action === "client.reassigned")).toHaveLength(3);
  });
});

describe("Anamnesebogen", () => {
  it("nur der Kunde schreibt; Team mit Zugriff liest; Gesundheitsangaben nur mit Einwilligung; Leeren = Widerruf", async () => {
    const base = { client_id: clientRow, goals: "Synthetisches Ziel", experience: "beginner", training_days: 3, facilities: ["gym"] };
    expect((await coach1.client.from("onboarding_responses").insert(base)).error).not.toBeNull();
    expect((await otherClient.client.from("onboarding_responses").insert(base)).error).not.toBeNull();
    expect((await clientUser.client.from("onboarding_responses").insert({ ...base, restrictions: "Synthetische Einschränkung" })).error).not.toBeNull();
    expect((await clientUser.client.from("onboarding_responses").insert({ ...base, facilities: ["weltall"] })).error).not.toBeNull();
    expect((await clientUser.client.from("onboarding_responses").insert({ ...base, organization_id: otherOrg, restrictions: "Synthetisch", health_consent_at: new Date().toISOString() })).error).toBeNull();

    const row = (await admin().from("onboarding_responses").select("organization_id, restrictions").eq("client_id", clientRow).single()).data!;
    expect(row.organization_id).toBe(org); // Organisation wird aus dem Kunden übernommen
    expect((await coach1.client.from("onboarding_responses").select("goals").eq("client_id", clientRow)).data).toHaveLength(1);
    expect((await coach2.client.from("onboarding_responses").select("goals").eq("client_id", clientRow)).data).toEqual([]);
    expect((await outsider.client.from("onboarding_responses").select("goals").eq("client_id", clientRow)).data).toEqual([]);
    expect((await coach1.client.from("onboarding_responses").update({ goals: "geändert" }).eq("client_id", clientRow).select("id")).data ?? []).toEqual([]);

    expect((await clientUser.client.from("onboarding_responses").update({ restrictions: null }).eq("client_id", clientRow)).error).toBeNull();
    const after = (await admin().from("onboarding_responses").select("restrictions, health_consent_at").eq("client_id", clientRow).single()).data!;
    expect(after).toEqual({ restrictions: null, health_consent_at: null });
  });

  it("Formular-Einstellungen: Mitglieder lesen, nur Organisationsverwaltung schreibt", async () => {
    expect((await coach1.client.from("onboarding_forms").insert({ organization_id: org, intro: "x" })).error).not.toBeNull();
    expect((await owner.client.from("onboarding_forms").insert({ organization_id: org, intro: "Synthetische Einleitung" })).error).toBeNull();
    expect((await clientUser.client.from("onboarding_forms").select("intro").eq("organization_id", org)).data).toEqual([{ intro: "Synthetische Einleitung" }]);
    expect((await outsider.client.from("onboarding_forms").select("intro").eq("organization_id", org)).data).toEqual([]);
  });
});

describe("Support-Tickets", () => {
  it("Ersteller und Plattform-Support sehen das Ticket; Statuswechsel und Benachrichtigung", async () => {
    expect((await coach1.client.rpc("create_support_ticket", { p_org: otherOrg, p_category: "question", p_priority: "normal", p_subject: "Synthetische Frage", p_body: "Text" })).error).not.toBeNull();
    expect((await coach1.client.rpc("create_support_ticket", { p_org: org, p_category: "question", p_priority: "urgent", p_subject: "Synthetische Frage", p_body: "Text" })).error).not.toBeNull();
    expect((await coach1.client.from("support_tickets").insert({ created_by: coach1.id, category: "bug", subject: "direkt" })).error).not.toBeNull();
    const created = await coach1.client.rpc("create_support_ticket", { p_org: org, p_category: "bug", p_priority: "high", p_subject: "Synthetischer Fehler", p_body: "Schritte zur Reproduktion" });
    expect(created.error).toBeNull();
    const id = created.data as string;

    expect((await owner.client.from("support_tickets").select("id").eq("id", id)).data).toEqual([]);
    expect((await owner.client.from("support_messages").select("id").eq("ticket_id", id)).data).toEqual([]);
    expect((await owner.client.rpc("reply_support_ticket", { p_ticket: id, p_body: "fremd" })).error).not.toBeNull();
    expect((await coach1.client.from("support_tickets").update({ status: "closed" }).eq("id", id).select("id")).data ?? []).toEqual([]);

    const sa = await createSuperAdmin("support-admin");
    expect((await sa.client.from("support_tickets").select("subject").eq("id", id)).data).toEqual([{ subject: "Synthetischer Fehler" }]);
    const r = await sa.client.rpc("reply_support_ticket", { p_ticket: id, p_body: "Synthetische Antwort" });
    expect(r.error).toBeNull();
    expect(r.data).toBe(true);
    expect((await coach1.client.from("support_tickets").select("status, last_reply_by_staff").eq("id", id).single()).data).toEqual({ status: "waiting", last_reply_by_staff: true });
    expect((await coach1.client.from("notifications").select("type_key").eq("type_key", "support.reply")).data).toHaveLength(1);
    const msgs = (await coach1.client.from("support_messages").select("is_staff").eq("ticket_id", id).order("created_at")).data;
    expect(msgs).toEqual([{ is_staff: false }, { is_staff: true }]);

    expect((await coach1.client.rpc("reply_support_ticket", { p_ticket: id, p_body: "Danke" })).data).toBe(false);
    expect((await coach1.client.from("support_tickets").select("status").eq("id", id).single()).data!.status).toBe("open");
    expect((await sa.client.from("support_tickets").update({ subject: "geändert" }).eq("id", id)).error).not.toBeNull();
    expect((await sa.client.from("support_tickets").update({ status: "closed", priority: "urgent" }).eq("id", id).select("status")).data).toEqual([{ status: "closed" }]);
    expect((await coach1.client.rpc("reply_support_ticket", { p_ticket: id, p_body: "noch was" })).error?.message).toContain("ticket_closed");
  });
});

describe("Dashboard-Kennzahlen", () => {
  it("zählen nur per RLS sichtbare Daten; Umsätze nur mit payments.view; Widget-Auswahl validiert", async () => {
    const a = admin();
    await a.from("coaching_payments").insert({ organization_id: org, client_id: otherClientRow, description: "Synthetisch", amount_cents: 5000 });
    const own = (await owner.client.rpc("coach_dashboard_extra", { p_org: org, p_days: 30 })).data as Record<string, number | boolean>;
    expect(own.openPayments).toBeGreaterThanOrEqual(1);
    expect(own.canSeePayments).toBe(true);
    const foreign = (await outsider.client.rpc("coach_dashboard_extra", { p_org: org, p_days: 30 })).data as Record<string, number | boolean>;
    expect(foreign.openPayments).toBe(0);
    expect(foreign.newClients).toBe(0);
    expect(foreign.canSeePayments).toBe(false);
    expect((await coach1.client.from("profiles").update({ dashboard_widgets: ["active", "newClients"] }).eq("id", coach1.id)).error).toBeNull();
    expect((await coach1.client.from("profiles").update({ dashboard_widgets: ["drop table"] }).eq("id", coach1.id)).error).not.toBeNull();
  });
});

describe("Gruppen und benutzerdefinierte Felder", () => {
  it("Gruppen nur mit clients.manage, keine fremden Kunden; Felddefinitionen nur mit organization.manage", async () => {
    const g = randomUUID();
    expect((await clientUser.client.from("client_groups").insert({ id: g, organization_id: org, name: "x" })).error).not.toBeNull();
    expect((await owner.client.from("client_groups").insert({ id: g, organization_id: org, name: "Synthetische Gruppe" })).error).toBeNull();
    const foreignClient = randomUUID();
    await admin().from("clients").insert({ id: foreignClient, organization_id: otherOrg, first_name: "Fremd", status: "active" });
    expect((await owner.client.from("client_group_members").insert({ group_id: g, client_id: foreignClient, organization_id: org })).error).not.toBeNull();
    expect((await outsider.client.from("client_group_members").insert({ group_id: g, client_id: foreignClient, organization_id: otherOrg })).error).not.toBeNull();
    expect((await owner.client.from("client_group_members").insert({ group_id: g, client_id: clientRow, organization_id: org })).error).toBeNull();
    expect((await outsider.client.from("client_groups").select("id").eq("id", g)).data).toEqual([]);

    expect((await coach1.client.from("custom_field_definitions").insert({ organization_id: org, key: "groesse", label: "Größe", field_type: "text" })).error).not.toBeNull();
    expect((await owner.client.from("custom_field_definitions").insert({ organization_id: org, key: "groesse", label: "Größe", field_type: "text" })).error).toBeNull();
    expect((await coach1.client.from("custom_field_definitions").select("key").eq("organization_id", org)).data).toEqual([{ key: "groesse" }]);
    expect((await clientUser.client.from("custom_field_definitions").select("key").eq("organization_id", org)).data).toEqual([]);
  });
});
