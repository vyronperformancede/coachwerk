import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createSuperAdmin, createUser, slug, type TestUser } from "./helpers";

/**
 * Bezahlte Termine (Reservierung + Zahlung über Stripe Connect), DATEV-Einstellungen,
 * Anhänge an Support-Tickets und Diktat-Schalter – synthetische Testdaten, zwei Organisationen.
 */
let owner: TestUser, coach: TestUser, client: TestUser, client2: TestUser, outsider: TestUser, staff: TestUser;
let org: string, orgB: string, clientRow: string, clientRow2: string, paidType: string, freeType: string;

const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  [owner, coach, client, client2, outsider, staff] = await Promise.all(
    ["bt-owner", "bt-coach", "bt-client", "bt-client2", "bt-out", "bt-staff"].map(createUser),
  );
  org = (await owner.client.rpc("create_organization", { p_name: "Business A", p_slug: slug("bt-a") })).data as string;
  orgB = (await outsider.client.rpc("create_organization", { p_name: "Business B", p_slug: slug("bt-b") })).data as string;
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("organization_members").insert({ organization_id: org, user_id: staff.id, role: "staff" });
  for (const [u, n] of [[client, 1], [client2, 2]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: `Kunde${n}`, last_name: "Test", user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: id, member_id: cm.data!.id });
    if (n === 1) clientRow = id; else clientRow2 = id;
  }
  await admin().from("availability_rules").insert([0, 1, 2, 3, 4, 5, 6].map((d) => ({ organization_id: org, user_id: coach.id, weekday: d, start_time: "06:00", end_time: "22:00" })));
  paidType = randomUUID(); freeType = randomUUID();
  const t = await coach.client.from("appointment_types").insert([
    { id: paidType, organization_id: org, name: "PT-Session", duration_min: 60, min_notice_hours: 0, cancel_notice_hours: 24, price_cents: 6900, currency: "EUR" },
    { id: freeType, organization_id: org, name: "Kennenlernen", duration_min: 30, min_notice_hours: 0, cancel_notice_hours: 24, price_cents: null, currency: "EUR" },
  ]);
  if (t.error) throw new Error(JSON.stringify(t.error));
});

async function firstSlot(u: TestUser, type: string, offset: number) {
  const s = await u.client.rpc("available_slots", { p_type: type, p_host: coach.id, p_from: day(offset), p_to: day(offset) });
  if (s.error) throw new Error(JSON.stringify(s.error));
  return (s.data as { starts_at: string }[])[0].starts_at;
}

describe("Bezahlte Termine", () => {
  it("Preis unter 0,50 ist unzulässig", async () => {
    expect((await coach.client.from("appointment_types").insert({ organization_id: org, name: "zu billig", duration_min: 30, price_cents: 10 })).error).not.toBeNull();
  });

  it("ohne Online-Zahlungen (Tarif + Stripe-Konto) ist ein Termintyp mit Preis nicht buchbar", async () => {
    const slot = await firstSlot(client, paidType, 3);
    const r = await client.client.rpc("book_appointment", { p_type: paidType, p_host: coach.id, p_start: slot, p_note: "" });
    expect(r.error?.message).toContain("payment_unavailable");
    // kostenlose Typen funktionieren wie bisher
    const free = await client.client.rpc("book_appointment", { p_type: freeType, p_host: coach.id, p_start: await firstSlot(client, freeType, 4), p_note: "" });
    expect(free.error).toBeNull();
  });

  let appt: string, payment: string;
  it("Buchung reserviert den Termin und legt eine offene Forderung über den Preis an", async () => {
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["payments"] });
    await admin().from("payment_accounts").insert({ organization_id: org, stripe_account_id: `acct_BT${randomUUID().slice(0, 8)}`, charges_enabled: true });
    const slot = await firstSlot(client, paidType, 3);
    const r = await client.client.rpc("book_appointment", { p_type: paidType, p_host: coach.id, p_start: slot, p_note: "" });
    expect(r.error).toBeNull();
    appt = r.data as string;
    const { data: a } = await client.client.from("appointments").select("status, payment_id, payment_hold_until, coaching_payments(status, amount_cents, currency)").eq("id", appt).single();
    expect(a!.status).toBe("scheduled");
    expect(a!.payment_hold_until).not.toBeNull();
    expect(a!.coaching_payments).toMatchObject({ status: "open", amount_cents: 6900, currency: "EUR" });
    payment = a!.payment_id!;
    // Zeitfenster ist belegt (auch für andere Kunden)
    const again = await client2.client.rpc("book_appointment", { p_type: paidType, p_host: coach.id, p_start: slot, p_note: "" });
    expect(again.error?.message).toContain("slot_unavailable");
    // Team sieht Forderung und Termin
    expect((await coach.client.from("appointments").select("payment_id").eq("id", appt).single()).data?.payment_id).toBe(payment);
    // fremde Organisation sieht nichts
    expect((await outsider.client.from("coaching_payments").select("id").eq("id", payment)).data).toEqual([]);
  });

  it("Zahlungsbezug kann weder vom Team noch vom Kunden gesetzt oder entfernt werden", async () => {
    expect((await coach.client.from("appointments").update({ payment_hold_until: null }).eq("id", appt)).error?.message).toContain("column_protected");
    const own = randomUUID();
    const ins = await coach.client.from("appointments").insert({
      id: own, organization_id: org, title: "x", host_user_id: coach.id, client_id: clientRow, starts_at: new Date(Date.now() + 9 * 86400_000).toISOString(),
      ends_at: new Date(Date.now() + 9 * 86400_000 + 3600_000).toISOString(), payment_id: payment,
    });
    expect(ins.error?.message).toContain("column_protected");
  });

  it("unbezahlter Termin kann nicht verschoben werden; Zahlungseingang bestätigt ihn", async () => {
    const other = await firstSlot(client, paidType, 5);
    expect((await client.client.rpc("client_reschedule_appointment", { p_id: appt, p_start: other })).error?.message).toContain("payment_pending");
    // Zahlung bestätigt (wie der Connect-Webhook, Service-Role)
    expect((await admin().from("coaching_payments").update({ status: "paid", method: "stripe", paid_at: new Date().toISOString() }).eq("id", payment)).error).toBeNull();
    const { data: a } = await client.client.from("appointments").select("status, payment_hold_until").eq("id", appt).single();
    expect(a).toMatchObject({ status: "scheduled", payment_hold_until: null });
    const { data: n } = await admin().from("notifications").select("type_key").eq("user_id", coach.id).eq("type_key", "coach.appointment_paid");
    expect(n?.length).toBeGreaterThan(0);
  });

  it("höchstens zwei unbezahlte Reservierungen je Kunde; Absage storniert die Forderung", async () => {
    const ids: string[] = [];
    for (const off of [6, 7]) {
      const r = await client2.client.rpc("book_appointment", { p_type: paidType, p_host: coach.id, p_start: await firstSlot(client2, paidType, off), p_note: "" });
      expect(r.error).toBeNull();
      ids.push(r.data as string);
    }
    const third = await client2.client.rpc("book_appointment", { p_type: paidType, p_host: coach.id, p_start: await firstSlot(client2, paidType, 8), p_note: "" });
    expect(third.error?.message).toContain("rate_limited");
    expect((await client2.client.rpc("client_cancel_appointment", { p_id: ids[0], p_reason: "" })).error).toBeNull();
    const { data: a } = await client2.client.from("appointments").select("status, coaching_payments(status)").eq("id", ids[0]).single();
    expect(a).toMatchObject({ status: "cancelled", coaching_payments: { status: "void" } });
  });

  it("Systemjob gibt abgelaufene Reservierungen frei; späte Zahlung stellt den Termin wieder her", async () => {
    const r = await client2.client.rpc("book_appointment", { p_type: paidType, p_host: coach.id, p_start: await firstSlot(client2, paidType, 9), p_note: "" });
    const id = r.data as string;
    // Reservierung künstlich ablaufen lassen (Service-Role umgeht den Spaltenschutz nicht – direkt in der DB über RPC-Ersatz)
    await admin().rpc("release_unpaid_appointments", { p_limit: 10 }); // noch nicht abgelaufen
    expect((await client2.client.from("appointments").select("status").eq("id", id).single()).data?.status).toBe("scheduled");
    expect((await client2.client.rpc("release_unpaid_appointments", { p_limit: 10 })).error).not.toBeNull();
    const pay = (await admin().from("appointments").select("payment_id").eq("id", id).single()).data!.payment_id!;
    await admin().from("appointments").update({ payment_hold_until: new Date(Date.now() - 60_000).toISOString() }).eq("id", id);
    expect((await admin().rpc("release_unpaid_appointments", { p_limit: 10 })).data).toBeGreaterThan(0);
    const after = (await client2.client.from("appointments").select("status, cancel_reason, coaching_payments(status)").eq("id", id).single()).data;
    expect(after).toMatchObject({ status: "cancelled", cancel_reason: "payment_timeout", coaching_payments: { status: "void" } });
    // Zahlung kommt trotzdem noch an (z. B. verzögerte Zahlart) → Termin wird wiederhergestellt, weil frei
    await admin().from("coaching_payments").update({ status: "paid", method: "stripe", paid_at: new Date().toISOString() }).eq("id", pay);
    expect((await client2.client.from("appointments").select("status").eq("id", id).single()).data?.status).toBe("scheduled");
  });

  it("Erstgespräch-Formulare bleiben kostenlos", async () => {
    const f = await owner.client.from("lead_forms").insert({ organization_id: org, slug: slug("f"), title: "Bewerbung", booking_type_id: paidType, booking_host_id: coach.id });
    expect(f.error?.message).toContain("paid_type_not_allowed");
    const ok = await owner.client.from("lead_forms").insert({ organization_id: org, slug: slug("f"), title: "Bewerbung", booking_type_id: freeType, booking_host_id: coach.id });
    expect(ok.error).toBeNull();
    expect((await coach.client.from("appointment_types").update({ price_cents: 5000 }).eq("id", freeType)).error?.message).toContain("type_used_by_form");
  });
});

describe("DATEV-Einstellungen", () => {
  it("nur mit Zahlungsverwaltung änderbar und nur in der eigenen Organisation lesbar", async () => {
    expect((await owner.client.from("payment_settings").upsert({ organization_id: org, datev_consultant_number: 1001, datev_client_number: 12345, datev_chart: "SKR04" })).error).toBeNull();
    expect((await owner.client.from("payment_settings").update({ datev_consultant_number: 99 }).eq("organization_id", org)).error).not.toBeNull();
    expect((await owner.client.from("payment_settings").update({ datev_chart: "SKR99" }).eq("organization_id", org)).error).not.toBeNull();
    const byStaff = await staff.client.from("payment_settings").update({ datev_client_number: 1 }).eq("organization_id", org).select("organization_id");
    expect(byStaff.data ?? []).toEqual([]);
    expect((await outsider.client.from("payment_settings").select("datev_consultant_number").eq("organization_id", org)).data).toEqual([]);
    expect((await owner.client.from("payment_settings").select("datev_chart").eq("organization_id", org).single()).data?.datev_chart).toBe("SKR04");
    void orgB;
  });
});

describe("Anhänge an Support-Tickets", () => {
  let ticket: string, msg: string, attachment: string;
  it("Anhang nur an die eigene, frische Nachricht; sichtbar für Ersteller und Plattform-Support", async () => {
    msg = randomUUID();
    const t = await owner.client.rpc("create_support_ticket", { p_org: org, p_category: "bug", p_priority: "normal", p_subject: "Fehler beim Export", p_body: "Siehe Screenshot", p_message: msg });
    expect(t.error).toBeNull();
    ticket = t.data as string;
    attachment = randomUUID();
    const row = { id: attachment, ticket_id: ticket, message_id: msg, uploaded_by: owner.id, file_name: "screen.png", path: `${ticket}/${attachment}.jpg`, mime_type: "image/jpeg", size_bytes: 1000 };
    // fremde Person und fremde Nachricht
    expect((await outsider.client.from("support_attachments").insert({ ...row, id: randomUUID(), uploaded_by: outsider.id })).error).not.toBeNull();
    expect((await owner.client.from("support_attachments").insert({ ...row, status: "ready" })).error).not.toBeNull();
    expect((await owner.client.from("support_attachments").insert(row)).error).toBeNull();
    expect((await owner.client.from("support_attachments").update({ status: "ready" }).eq("id", attachment)).error).toBeNull();
    expect((await owner.client.from("support_attachments").update({ path: "x/y.jpg" }).eq("id", attachment)).error).not.toBeNull();
    expect((await outsider.client.from("support_attachments").select("id").eq("id", attachment)).data).toEqual([]);
    expect((await coach.client.from("support_attachments").select("id").eq("id", attachment)).data).toEqual([]);
    const sa = await createSuperAdmin("bt-admin");
    expect((await sa.client.from("support_attachments").select("id").eq("id", attachment)).data).toHaveLength(1);
    // Support antwortet mit Anhang
    const reply = randomUUID();
    expect((await sa.client.rpc("reply_support_ticket", { p_ticket: ticket, p_body: "Danke, behoben.", p_message: reply })).error).toBeNull();
    const a2 = randomUUID();
    expect((await sa.client.from("support_attachments").insert({ id: a2, ticket_id: ticket, message_id: reply, uploaded_by: sa.id, file_name: "anleitung.pdf",
      path: `${ticket}/${a2}.pdf`, mime_type: "application/pdf", size_bytes: 500 })).error).toBeNull();
    // Ersteller kann nicht an die Nachricht des Supports anhängen
    const a3 = randomUUID();
    expect((await owner.client.from("support_attachments").insert({ id: a3, ticket_id: ticket, message_id: reply, uploaded_by: owner.id, file_name: "x.pdf",
      path: `${ticket}/${a3}.pdf`, mime_type: "application/pdf", size_bytes: 500 })).error).not.toBeNull();
  });

  it("höchstens 5 Anhänge je Nachricht; nur PDF und Bilder", async () => {
    const m = randomUUID();
    await owner.client.rpc("reply_support_ticket", { p_ticket: ticket, p_body: "Noch mehr", p_message: m });
    const mk = (mime: string, ext: string) => { const id = randomUUID(); return { id, ticket_id: ticket, message_id: m, uploaded_by: owner.id, file_name: `f.${ext}`, path: `${ticket}/${id}.${ext}`, mime_type: mime, size_bytes: 10 }; };
    expect((await owner.client.from("support_attachments").insert(mk("application/zip", "zip"))).error).not.toBeNull();
    for (let i = 0; i < 5; i++) expect((await owner.client.from("support_attachments").insert(mk("image/png", "png"))).error).toBeNull();
    expect((await owner.client.from("support_attachments").insert(mk("image/png", "png"))).error?.message).toContain("too_many_attachments");
  });

  it("Aufräumen nach Ticketlöschung nur durch den Systemjob", async () => {
    expect((await owner.client.rpc("claim_stale_support_attachments", { p_limit: 10 })).error).not.toBeNull();
    await admin().from("support_tickets").delete().eq("id", ticket);
    const r = await admin().rpc("claim_stale_support_attachments", { p_limit: 100 });
    expect(r.error).toBeNull();
    expect((r.data as { path: string }[]).some((x) => x.path.endsWith(`${attachment}.jpg`))).toBe(true);
  });
});

describe("Diktat-Schalter", () => {
  it("nur Organisationsverwaltung stellt den Modus ein; alle Mitglieder lesen ihn", async () => {
    expect((await owner.client.from("organization_ai_settings").upsert({ organization_id: org, dictation_mode: "local", changed_by: owner.id })).error).toBeNull();
    expect((await owner.client.from("organization_ai_settings").update({ dictation_mode: "always" }).eq("organization_id", org)).error).not.toBeNull();
    const byCoach = await coach.client.from("organization_ai_settings").update({ dictation_mode: "cloud", changed_by: coach.id }).eq("organization_id", org).select("organization_id");
    expect(byCoach.data ?? []).toEqual([]);
    expect((await coach.client.from("organization_ai_settings").select("dictation_mode").eq("organization_id", org).single()).data?.dictation_mode).toBe("local");
    expect((await outsider.client.from("organization_ai_settings").select("dictation_mode").eq("organization_id", org)).data).toEqual([]);
    void clientRow2;
  });
});
