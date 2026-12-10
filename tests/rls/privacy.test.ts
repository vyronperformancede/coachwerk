import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Phase 30 – Datenschutz: Einwilligungen, Anfragen, Löschen/Export, Aufbewahrung. Nur synthetische Daten. */
let owner: TestUser, coach: TestUser, outsider: TestUser, clientUser: TestUser;
let org: string, otherOrg: string, clientRow: string;

beforeAll(async () => {
  [owner, coach, outsider, clientUser] = await Promise.all(["p-owner", "p-coach", "p-outsider", "p-client"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Datenschutz A", p_slug: slug("ds-a") })).data as string;
  otherOrg = (await outsider.client.rpc("create_organization", { p_name: "Datenschutz B", p_slug: slug("ds-b") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "Synth", last_name: "Kunde", user_id: clientUser.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: clientUser.id, role: "client" });
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Einwilligungen", () => {
  it("Registrierung mit Zustimmung speichert AGB + Datenschutz; Widerruf nur einmal, Kernfelder unveränderlich", async () => {
    const email = `consent-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
    const password = `T3st!${randomUUID()}`;
    const created = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: "Synth", terms_accepted: true } });
    expect(created.error).toBeNull();
    const c = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    await c.auth.signInWithPassword({ email, password });
    const rows = (await c.from("consent_records").select("id, source, consent_documents(kind)")).data ?? [];
    expect(rows.map((r) => (r.consent_documents as unknown as { kind: string }).kind).sort()).toEqual(["privacy", "terms"]);
    expect(rows.every((r) => r.source === "signup")).toBe(true);

    const id = rows[0].id;
    expect((await c.from("consent_records").update({ granted_at: "2020-01-01T00:00:00Z" }).eq("id", id)).error).not.toBeNull();
    expect((await c.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).eq("id", id)).error).toBeNull();
    expect((await c.from("consent_records").update({ withdrawn_at: new Date().toISOString() }).eq("id", id)).error).not.toBeNull();
    // Fremde sehen keine Einwilligungen
    expect((await outsider.client.from("consent_records").select("id").eq("id", id)).data).toEqual([]);
  });

  it("ohne Zustimmung keine Einwilligung; eigene Einwilligungen nur für veröffentlichte, lesbare Dokumente", async () => {
    expect((await owner.client.from("consent_records").select("id")).data).toEqual([]);
    const doc = await admin().from("consent_documents").insert({ organization_id: otherOrg, kind: "marketing_photos", version: 1, title: "Fremd", body_md: "x", published_at: new Date().toISOString() }).select("id").single();
    expect((await owner.client.from("consent_records").insert({ user_id: owner.id, consent_document_id: doc.data!.id, granted: true })).error).not.toBeNull();
  });
});

describe("Datenschutzanfragen", () => {
  it("nur an eigene Organisationen; Organisation sieht und bearbeitet sie, Kernfelder unveränderlich", async () => {
    expect((await clientUser.client.from("privacy_requests").insert({ user_id: clientUser.id, kind: "erasure", organization_id: otherOrg })).error).not.toBeNull();
    expect((await clientUser.client.from("privacy_requests").insert({ user_id: clientUser.id, kind: "access", organization_id: org, status: "completed" })).error).not.toBeNull();
    const id = randomUUID();
    expect((await clientUser.client.from("privacy_requests").insert({ id, user_id: clientUser.id, kind: "access", organization_id: org })).error).toBeNull();
    expect((await outsider.client.from("privacy_requests").select("id").eq("id", id)).data).toEqual([]);
    expect((await coach.client.from("privacy_requests").select("id").eq("id", id)).data).toEqual([]); // ohne privacy.manage
    expect((await owner.client.from("privacy_requests").update({ status: "in_progress" }).eq("id", id).select("status")).data).toEqual([{ status: "in_progress" }]);
    expect((await owner.client.from("privacy_requests").update({ kind: "erasure" }).eq("id", id)).error).not.toBeNull();
  });
});

describe("Kundendaten exportieren und löschen", () => {
  it("Export-Audit nur mit Recht; Löschen nur mit clients.delete, kaskadiert, beendet Mitgliedschaft und erledigt Löschanfrage", async () => {
    expect((await outsider.client.rpc("audit_client_export", { p_client: clientRow })).error).not.toBeNull();
    expect((await coach.client.rpc("audit_client_export", { p_client: clientRow })).error).toBeNull();

    await admin().from("client_notes").insert({ organization_id: org, client_id: clientRow, author_id: coach.id, body: "Synthetische Notiz" });
    const fileId = randomUUID();
    await admin().from("files").insert({ id: fileId, organization_id: org, client_id: clientRow, uploaded_by: coach.id, purpose: "document", path: `${org}/${clientRow}/document/${fileId}.pdf`, mime_type: "application/pdf", size_bytes: 10 });
    const reqId = randomUUID();
    await clientUser.client.from("privacy_requests").insert({ id: reqId, user_id: clientUser.id, kind: "erasure", organization_id: org });

    expect((await coach.client.rpc("delete_client", { p_client: clientRow })).error).not.toBeNull(); // Coach ohne clients.delete
    expect((await outsider.client.rpc("delete_client", { p_client: clientRow })).error).not.toBeNull();
    const del = await owner.client.rpc("delete_client", { p_client: clientRow });
    expect(del.error).toBeNull();
    expect(del.data).toEqual([{ bucket: "client-files", path: `${org}/${clientRow}/document/${fileId}.pdf` }]);

    const a = admin();
    expect((await a.from("clients").select("id").eq("id", clientRow)).data).toEqual([]);
    expect((await a.from("client_notes").select("id").eq("client_id", clientRow)).data).toEqual([]);
    expect((await a.from("files").select("id").eq("id", fileId)).data).toEqual([]);
    expect((await a.from("organization_members").select("id").eq("organization_id", org).eq("user_id", clientUser.id)).data).toEqual([]);
    expect((await a.from("privacy_requests").select("status").eq("id", reqId)).data).toEqual([{ status: "completed" }]);
    const audit = (await a.from("audit_logs").select("action, metadata").eq("entity_id", clientRow).order("created_at")).data ?? [];
    expect(audit.map((x) => x.action)).toEqual(expect.arrayContaining(["client.exported", "client.deleted"]));
    expect(JSON.stringify(audit)).not.toContain("Synth");
  });
});

describe("Kunde mit Rechnungen", () => {
  it("ausgestellte Rechnungen verhindern die Löschung (gesetzliche Aufbewahrung)", async () => {
    const a = admin();
    const c3 = randomUUID();
    await a.from("clients").insert({ id: c3, organization_id: org, first_name: "Synth3", status: "active" });
    const ins = await a.from("coaching_payments").insert({ organization_id: org, client_id: c3, description: "Synthetisch", amount_cents: 100, invoice_number: `T-${c3.slice(0, 6)}`, invoice_issued_at: new Date().toISOString(), invoice: {} });
    expect(ins.error).toBeNull();
    expect((await owner.client.rpc("delete_client", { p_client: c3 })).error?.message).toContain("invoices_retained");
    expect((await a.from("clients").select("id").eq("id", c3)).data).toHaveLength(1);
  });
});

describe("Aufbewahrung", () => {
  it("run_retention und claim_stale_pending_files nur für den Systemprozess; löschen nur abgelaufene Daten", async () => {
    expect((await owner.client.rpc("run_retention")).error).not.toBeNull();
    expect((await owner.client.rpc("claim_stale_pending_files", { p_limit: 10 })).error).not.toBeNull();
    const a = admin();
    const old = new Date(Date.now() - 400 * 86400_000).toISOString();
    const oldN = randomUUID(), newN = randomUUID();
    const ni = await a.from("notifications").insert([
      { id: oldN, organization_id: org, user_id: owner.id, category: "system", type_key: "system.test", created_at: old },
      { id: newN, organization_id: org, user_id: owner.id, category: "system", type_key: "system.test", created_at: new Date().toISOString() },
    ]);
    expect(ni.error).toBeNull();
    const c2 = randomUUID();
    await a.from("clients").insert({ id: c2, organization_id: org, first_name: "Synth2", status: "active" });
    const stale = randomUUID(), fresh = randomUUID();
    const fi = await a.from("files").insert([
      { id: stale, organization_id: org, client_id: c2, uploaded_by: owner.id, purpose: "document", path: `${org}/${c2}/document/${stale}.pdf`, mime_type: "application/pdf", size_bytes: 1, created_at: old },
      { id: fresh, organization_id: org, client_id: c2, uploaded_by: owner.id, purpose: "document", path: `${org}/${c2}/document/${fresh}.pdf`, mime_type: "application/pdf", size_bytes: 1, created_at: new Date().toISOString() },
    ]);
    expect(fi.error).toBeNull();
    const r = await a.rpc("run_retention");
    expect(r.error).toBeNull();
    expect((await a.from("notifications").select("id").in("id", [oldN, newN])).data).toEqual([{ id: newN }]);
    const s = await a.rpc("claim_stale_pending_files", { p_limit: 1000 });
    expect(s.error).toBeNull();
    const ids = (s.data as { id: string }[]).map((x) => x.id);
    expect(ids).toContain(stale);
    expect(ids).not.toContain(fresh);
    // Ungültige Fristen werden abgelehnt
    expect((await a.from("system_settings").update({ value: { email_outbox: 0 } }).eq("key", "privacy.retention")).error).not.toBeNull();
  });
});
