import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Coaching-Zahlungen (Zahlungsebene B) und Rechnungen. */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, coach2A: TestUser, clientA: TestUser, clientA2: TestUser;
let orgA: string, orgB: string, clientRowA: string, payId: string;

beforeAll(async () => {
  [ownerA, ownerB, coachA, coach2A, clientA, clientA2] = await Promise.all(["z-ownerA", "z-ownerB", "z-coachA", "z-coach2A", "z-clientA", "z-clientA2"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Zahlung A", p_slug: slug("zl-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Zahlung B", p_slug: slug("zl-b") })).data as string;
  for (const [u, n] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: n, last_name: "Test", user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (n === "a1") clientRowA = cid;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: coach2A.id, role: "coach" });
});

const newPayment = (u: TestUser, extra: Record<string, unknown> = {}) => {
  const id = randomUUID();
  return u.client.from("coaching_payments").insert({ id, organization_id: orgA, client_id: clientRowA, description: "Online-Coaching Januar", amount_cents: 11900, ...extra })
    .then((r) => ({ ...r, id }));
};

describe("Forderungen", () => {
  it("nur mit Verwaltungsrecht anlegbar, Sichtbarkeit für Kunde und zugewiesenen Coach", async () => {
    const r = await newPayment(ownerA);
    expect(r.error).toBeNull();
    payId = r.id;
    expect((await newPayment(coachA)).error).not.toBeNull(); // nur payments.view
    expect((await newPayment(clientA)).error).not.toBeNull();
    expect((await newPayment(ownerB)).error).not.toBeNull();
    expect((await coachA.client.from("coaching_payments").select("id").eq("id", payId)).data).toHaveLength(1);
    expect((await clientA.client.from("coaching_payments").select("id").eq("id", payId)).data).toHaveLength(1);
    for (const u of [coach2A, clientA2, ownerB]) expect((await u.client.from("coaching_payments").select("id").eq("id", payId)).data).toEqual([]);
    const row = await admin().from("coaching_payments").select("created_by, status").eq("id", payId).single();
    expect(row.data).toEqual({ created_by: ownerA.id, status: "open" });
  });

  it("Status und Stripe-/Rechnungsfelder nicht direkt setzbar", async () => {
    expect((await newPayment(ownerA, { status: "paid" })).error).not.toBeNull();
    expect((await newPayment(ownerA, { checkout_url: "https://example.invalid/x" })).error).not.toBeNull();
    expect((await ownerA.client.from("coaching_payments").update({ status: "paid" }).eq("id", payId)).error).not.toBeNull();
    expect((await ownerA.client.from("coaching_payments").update({ invoice_number: "X1" }).eq("id", payId)).error).not.toBeNull();
    expect((await ownerA.client.from("coaching_payments").update({ amount_cents: 12000 }).eq("id", payId)).error).toBeNull();
    expect((await ownerA.client.from("coaching_payments").update({ amount_cents: 11900 }).eq("id", payId)).error).toBeNull();
    // Kunde muss zur Organisation gehören, Vertrag zum Kunden
    const foreignClient = randomUUID();
    await admin().from("clients").insert({ id: foreignClient, organization_id: orgB, first_name: "b", last_name: "x" });
    expect((await ownerA.client.from("coaching_payments").insert({ organization_id: orgA, client_id: foreignClient, description: "x", amount_cents: 1 })).error).not.toBeNull();
  });

  it("Zahlung erfassen nur durch Berechtigte; danach Inhalte gesperrt", async () => {
    for (const u of [coachA, clientA, ownerB]) expect((await u.client.rpc("record_payment", { p_payment: payId, p_method: "bank_transfer" })).error).not.toBeNull();
    expect((await ownerA.client.rpc("record_payment", { p_payment: payId, p_method: "stripe" })).error).not.toBeNull();
    expect((await ownerA.client.rpc("record_payment", { p_payment: payId, p_method: "bank_transfer", p_reference: "Ü-4711" })).error).toBeNull();
    const row = await clientA.client.from("coaching_payments").select("status, method, paid_at, reference").eq("id", payId).single();
    expect(row.data).toMatchObject({ status: "paid", method: "bank_transfer", reference: "Ü-4711" });
    expect(row.data!.paid_at).not.toBeNull();
    expect((await ownerA.client.from("coaching_payments").update({ amount_cents: 1 }).eq("id", payId)).error).not.toBeNull();
    expect((await ownerA.client.rpc("record_payment", { p_payment: payId, p_method: "cash" })).error).not.toBeNull();
    // Bezahlte Forderung ist nicht löschbar
    await ownerA.client.from("coaching_payments").delete().eq("id", payId);
    expect((await admin().from("coaching_payments").select("id").eq("id", payId)).data).toHaveLength(1);
  });

  it("Erstattungen dokumentieren (teilweise, vollständig, nicht mehr als gezahlt)", async () => {
    expect((await ownerA.client.rpc("record_refund", { p_payment: payId, p_amount_cents: 20000 })).error).not.toBeNull();
    expect((await coachA.client.rpc("record_refund", { p_payment: payId, p_amount_cents: 100 })).error).not.toBeNull();
    expect((await ownerA.client.rpc("record_refund", { p_payment: payId, p_amount_cents: 1900 })).error).toBeNull();
    expect((await admin().from("coaching_payments").select("status, refunded_cents").eq("id", payId).single()).data).toEqual({ status: "partially_refunded", refunded_cents: 1900 });
    expect((await ownerA.client.rpc("record_refund", { p_payment: payId, p_amount_cents: 10000 })).error).toBeNull();
    expect((await admin().from("coaching_payments").select("status").eq("id", payId).single()).data!.status).toBe("refunded");
  });

  it("Stornieren, fehlgeschlagen, Löschen nur offener Forderungen", async () => {
    const a = await newPayment(ownerA);
    expect((await ownerA.client.rpc("mark_payment_failed", { p_payment: a.id })).error).toBeNull();
    expect((await admin().from("coaching_payments").select("status, failure_count").eq("id", a.id).single()).data).toEqual({ status: "failed", failure_count: 1 });
    expect((await ownerA.client.rpc("reopen_payment", { p_payment: a.id })).error).toBeNull();
    expect((await ownerA.client.rpc("void_payment", { p_payment: a.id })).error).toBeNull();
    expect((await ownerA.client.rpc("record_payment", { p_payment: a.id, p_method: "cash" })).error).not.toBeNull();
    const b = await newPayment(ownerA);
    await coachA.client.from("coaching_payments").delete().eq("id", b.id);
    expect((await admin().from("coaching_payments").select("id").eq("id", b.id)).data).toHaveLength(1);
    await ownerA.client.from("coaching_payments").delete().eq("id", b.id);
    expect((await admin().from("coaching_payments").select("id").eq("id", b.id)).data).toEqual([]);
  });
});

describe("Rechnungen", () => {
  it("fortlaufende Nummer, Pflichtangaben, Steuerberechnung, unveränderlich", async () => {
    const recipient = { name: "Kunde Synthetisch", address: "Teststraße 1", postalCode: "12345", city: "Musterstadt" };
    const p1 = await newPayment(ownerA);
    expect((await ownerA.client.rpc("issue_invoice", { p_payment: p1.id, p_recipient: recipient })).error?.message).toMatch(/issuer_incomplete/);
    await ownerA.client.from("organizations").update({ legal_name: "Zahlung A GmbH", address_line1: "Coachweg 2", postal_code: "54321", city: "Teststadt" }).eq("id", orgA);
    expect((await ownerA.client.rpc("issue_invoice", { p_payment: p1.id, p_recipient: recipient })).error?.message).toMatch(/tax_id_missing/);
    expect((await coachA.client.from("payment_settings").insert({ organization_id: orgA, tax_number: "12/345/67890" })).error).not.toBeNull();
    // Auch Kleinunternehmer brauchen Steuernummer oder USt-IdNr. (§ 14 Abs. 4 Nr. 2 UStG)
    expect((await ownerA.client.from("payment_settings").insert({ organization_id: orgA, tax_mode: "small_business" })).error).toBeNull();
    expect((await ownerA.client.rpc("issue_invoice", { p_payment: p1.id, p_recipient: recipient })).error?.message).toMatch(/tax_id_missing/);
    expect((await ownerA.client.from("payment_settings").update({ tax_mode: "standard", tax_number: "12/345/67890", iban: "DE02120300000000202051", account_holder: "Zahlung A GmbH" }).eq("organization_id", orgA)).error).toBeNull();
    expect((await ownerA.client.rpc("issue_invoice", { p_payment: p1.id, p_recipient: { ...recipient, address: "" } })).error?.message).toMatch(/recipient_incomplete/);
    expect((await coachA.client.rpc("issue_invoice", { p_payment: p1.id, p_recipient: recipient })).error).not.toBeNull();
    const n1 = await ownerA.client.rpc("issue_invoice", { p_payment: p1.id, p_recipient: { ...recipient, evil: "x" } });
    expect(n1.data).toBe("RE-00001");
    const p2 = await newPayment(ownerA, { amount_cents: 5000 });
    expect((await ownerA.client.rpc("issue_invoice", { p_payment: p2.id, p_recipient: recipient })).data).toBe("RE-00002");
    expect((await ownerA.client.rpc("issue_invoice", { p_payment: p1.id, p_recipient: recipient })).error?.message).toMatch(/invoice_exists/);
    const inv = (await clientA.client.from("coaching_payments").select("invoice").eq("id", p1.id).single()).data!.invoice as Record<string, unknown>;
    expect(inv).toMatchObject({ number: "RE-00001", netCents: 10000, taxCents: 1900, grossCents: 11900, taxRateBps: 1900, issuer: { name: "Zahlung A GmbH", taxNumber: "12/345/67890" } });
    expect(inv.recipient).not.toHaveProperty("evil");
    // Nummernkreis und Rechnungsinhalt nicht manipulierbar
    expect((await ownerA.client.from("payment_settings").update({ next_invoice_number: 1 }).eq("organization_id", orgA)).error).not.toBeNull();
    expect((await ownerA.client.from("coaching_payments").update({ description: "geändert" }).eq("id", p1.id)).error).not.toBeNull();
    await ownerA.client.from("coaching_payments").delete().eq("id", p1.id);
    expect((await admin().from("coaching_payments").select("id").eq("id", p1.id)).data).toHaveLength(1);
  });

  it("Bankverbindung für eigene Kunden lesbar, nicht für Fremde", async () => {
    expect((await clientA.client.from("payment_settings").select("iban").eq("organization_id", orgA)).data).toEqual([{ iban: "DE02120300000000202051" }]);
    expect((await ownerB.client.from("payment_settings").select("iban").eq("organization_id", orgA)).data).toEqual([]);
    expect((await coachA.client.from("payment_settings").update({ iban: "DE89370400440532013000" }).eq("organization_id", orgA).select("iban")).data ?? []).toEqual([]);
  });
});

describe("Storno- und Korrekturbelege", () => {
  it("Storno und Erstattung erzeugen eigene, unveränderliche Belege mit eigener Nummer", async () => {
    const byNo = async (n: string) => (await admin().from("coaching_payments").select("id").eq("organization_id", orgA).eq("invoice_number", n).single()).data!.id;
    const p1 = await byNo("RE-00001");
    const p2 = await byNo("RE-00002");
    expect((await ownerA.client.rpc("void_payment", { p_payment: p1 })).error).toBeNull();
    expect((await ownerA.client.rpc("record_payment", { p_payment: p2, p_method: "bank_transfer" })).error).toBeNull();
    expect((await ownerA.client.rpc("record_refund", { p_payment: p2, p_amount_cents: 2000 })).error).toBeNull();
    const rows = (await clientA.client.from("invoice_corrections").select("kind, number, gross_cents, net_cents, tax_cents, document").eq("organization_id", orgA).order("number")).data!;
    expect(rows.map((r) => [r.kind, r.number, r.gross_cents, r.net_cents, r.tax_cents])).toEqual([
      ["cancellation", "RK-00001", 11900, 10000, 1900],
      ["refund", "RK-00002", 2000, 1681, 319],
    ]);
    expect(rows[0].document).toMatchObject({ kind: "cancellation", number: "RK-00001", refersTo: { number: "RE-00001" }, grossCents: -11900, issuer: { name: "Zahlung A GmbH" } });
    expect(rows[0].document).not.toHaveProperty("bank");
    // Fremde sehen nichts; niemand legt Belege an oder setzt den Nummernkreis zurück
    expect((await ownerB.client.from("invoice_corrections").select("id").eq("organization_id", orgA)).data).toEqual([]);
    expect((await ownerA.client.from("invoice_corrections").insert({ organization_id: orgA, payment_id: p1, client_id: p1, kind: "refund", number: "X", gross_cents: 1, net_cents: 1, tax_cents: 0, currency: "EUR", document: {} })).error).not.toBeNull();
    expect((await ownerA.client.from("invoice_corrections").update({ gross_cents: 1 }).eq("number", "RK-00001").select("id")).data ?? []).toEqual([]);
    expect((await ownerA.client.from("payment_settings").update({ next_correction_number: 1 }).eq("organization_id", orgA)).error).not.toBeNull();
  });
});

describe("Kennzahlen, Tarif und Connect-Konto", () => {
  it("Kennzahlen nur mit Zahlungsrecht; Funktionen für Mitglieder", async () => {
    const today = new Date().toISOString().slice(0, 10);
    expect((await coachA.client.rpc("payment_stats", { p_org: orgA, p_from: "2020-01-01", p_to: today })).error).toBeNull();
    expect((await clientA.client.rpc("payment_stats", { p_org: orgA, p_from: "2020-01-01", p_to: today })).error).not.toBeNull();
    const f = await clientA.client.rpc("my_org_features", { p_org: orgA });
    expect(f.data).toContain("payments");
    expect((await ownerB.client.rpc("my_org_features", { p_org: orgA })).error).not.toBeNull();
  });

  it("Connect-Konto nicht durch Nutzer schreibbar", async () => {
    expect((await ownerA.client.from("payment_accounts").insert({ organization_id: orgA, stripe_account_id: "acct_Fake1" })).error).not.toBeNull();
  });

  it("ohne Zahlungsfunktion im Tarif keine neuen Forderungen", async () => {
    const { data: starter } = await admin().from("subscription_plans").select("id").eq("key", "starter").single();
    await admin().from("subscriptions").update({ plan_id: starter!.id }).eq("organization_id", orgA);
    const r = await newPayment(ownerA);
    expect(r.error?.message).toMatch(/plan_feature_payments/);
    expect((await clientA.client.rpc("my_org_features", { p_org: orgA })).data).not.toContain("payments");
  });
});
