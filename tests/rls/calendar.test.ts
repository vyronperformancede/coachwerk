import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Kalender und Buchung. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, coachA2: TestUser, staffA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string, typeId: string, booked: string;

const day = (offset: number) => new Date(Date.now() + offset * 86400_000).toISOString().slice(0, 10);

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, coachA2, staffA] = await Promise.all(
    ["k-ownerA", "k-ownerB", "k-clientA", "k-clientA2", "k-coachA", "k-coachA2", "k-staffA"].map(createUser),
  );
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Kalender A", p_slug: slug("cal-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Kalender B", p_slug: slug("cal-b") });
  for (const [u, n] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: n, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (n === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA2.id, role: "coach" });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: staffA.id, role: "staff" });
});

describe("Termintypen und Verfügbarkeit", () => {
  it("nur Team mit Kalenderrecht legt Termintypen an", async () => {
    typeId = randomUUID();
    expect((await coachA.client.from("appointment_types").insert({ id: typeId, organization_id: orgA, name: "Coaching-Call", duration_min: 60, min_notice_hours: 0, cancel_notice_hours: 24 })).error).toBeNull();
    for (const u of [staffA, clientA, ownerB]) {
      expect((await u.client.from("appointment_types").insert({ organization_id: orgA, name: "x", duration_min: 30 })).error).not.toBeNull();
    }
    expect((await clientA.client.from("appointment_types").select("id").eq("id", typeId)).data).toHaveLength(1);
    expect((await ownerB.client.from("appointment_types").select("id").eq("id", typeId)).data).toEqual([]);
  });

  it("Verfügbarkeit nur für sich selbst (Inhaber auch für andere)", async () => {
    const rows = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ organization_id: orgA, user_id: coachA.id, weekday: d, start_time: "08:00", end_time: "20:00" }));
    expect((await coachA.client.from("availability_rules").insert(rows)).error).toBeNull();
    expect((await coachA2.client.from("availability_rules").insert({ organization_id: orgA, user_id: coachA.id, weekday: 0, start_time: "06:00", end_time: "07:00" })).error).not.toBeNull();
    expect((await ownerA.client.from("availability_rules").insert({ organization_id: orgA, user_id: coachA2.id, weekday: 0, start_time: "08:00", end_time: "09:00" })).error).toBeNull();
    expect((await clientA.client.from("availability_rules").select("id")).data).toEqual([]);
    // Kunde kann nicht als Gastgeber eingetragen werden
    expect((await ownerA.client.from("availability_rules").insert({ organization_id: orgA, user_id: clientA.id, weekday: 0, start_time: "08:00", end_time: "09:00" })).error).not.toBeNull();
  });
});

describe("Buchung durch Kunden", () => {
  let slot: string;
  it("buchbare Gastgeber sind nur zugewiesene Coaches", async () => {
    const hosts = await clientA.client.rpc("bookable_hosts");
    expect(hosts.data?.map((h: { user_id: string }) => h.user_id)).toEqual([coachA.id]);
    expect((await clientA2.client.rpc("bookable_hosts")).data).toEqual([]);
    expect((await clientA.client.rpc("available_slots", { p_type: typeId, p_host: coachA2.id, p_from: day(3), p_to: day(3) })).error).not.toBeNull();
    const slots = await clientA.client.rpc("available_slots", { p_type: typeId, p_host: coachA.id, p_from: day(3), p_to: day(3) });
    expect(slots.error).toBeNull();
    expect(slots.data!.length).toBeGreaterThan(5);
    slot = slots.data![0].starts_at;
  });

  it("Buchung, keine Doppelbuchung, Sichtbarkeit", async () => {
    const res = await clientA.client.rpc("book_appointment", { p_type: typeId, p_host: coachA.id, p_start: slot, p_note: "Fragen zum Plan" });
    expect(res.error).toBeNull();
    booked = res.data as string;
    expect((await clientA.client.rpc("book_appointment", { p_type: typeId, p_host: coachA.id, p_start: slot })).error?.message).toContain("slot_unavailable");
    expect((await clientA2.client.rpc("book_appointment", { p_type: typeId, p_host: coachA.id, p_start: slot })).error).not.toBeNull();
    // beliebige Uhrzeit außerhalb der Raster ist nicht buchbar
    expect((await clientA.client.rpc("book_appointment", { p_type: typeId, p_host: coachA.id, p_start: `${day(4)}T03:17:00Z` })).error?.message).toContain("slot_unavailable");
    // belegter Slot erscheint nicht mehr
    const after = await clientA.client.rpc("available_slots", { p_type: typeId, p_host: coachA.id, p_from: day(3), p_to: day(3) });
    expect(after.data!.some((s: { starts_at: string }) => s.starts_at === slot)).toBe(false);
    expect((await clientA.client.from("appointments").select("id").eq("id", booked)).data).toHaveLength(1);
    expect((await coachA.client.from("appointments").select("id").eq("id", booked)).data).toHaveLength(1);
    for (const u of [clientA2, coachA2, staffA, ownerB]) expect((await u.client.from("appointments").select("id").eq("id", booked)).data).toEqual([]);
  });

  it("Kunde kann nicht direkt schreiben", async () => {
    expect((await clientA.client.from("appointments").insert({ organization_id: orgA, title: "x", host_user_id: coachA.id, client_id: clientRowA, starts_at: `${day(5)}T10:00:00Z`, ends_at: `${day(5)}T11:00:00Z` })).error).not.toBeNull();
    const upd = await clientA.client.from("appointments").update({ title: "Hack" }).eq("id", booked).select("id");
    expect(upd.data ?? []).toEqual([]);
  });

  it("Team: Überschneidung verhindert, fremder Kunde nicht wählbar", async () => {
    const a = await admin().from("appointments").select("starts_at, ends_at").eq("id", booked).single();
    expect((await coachA.client.from("appointments").insert({ organization_id: orgA, title: "Überschneidung", host_user_id: coachA.id, starts_at: a.data!.starts_at, ends_at: a.data!.ends_at })).error).not.toBeNull();
    expect((await coachA.client.from("appointments").insert({ organization_id: orgA, title: "x", host_user_id: coachA.id, client_id: clientRowA2, starts_at: `${day(6)}T10:00:00Z`, ends_at: `${day(6)}T11:00:00Z` })).error).not.toBeNull();
    expect((await coachA2.client.from("appointments").insert({ organization_id: orgA, title: "x", host_user_id: coachA.id, starts_at: `${day(6)}T10:00:00Z`, ends_at: `${day(6)}T11:00:00Z` })).error).not.toBeNull();
    expect((await staffA.client.from("appointments").insert({ organization_id: orgA, title: "x", host_user_id: staffA.id, starts_at: `${day(6)}T10:00:00Z`, ends_at: `${day(6)}T11:00:00Z` })).error).not.toBeNull();
  });

  it("Verschieben und Absagen nach Frist", async () => {
    const slots = await clientA.client.rpc("available_slots", { p_type: typeId, p_host: coachA.id, p_from: day(4), p_to: day(4) });
    const newStart = slots.data![2].starts_at;
    expect((await clientA.client.rpc("client_reschedule_appointment", { p_id: booked, p_start: newStart })).error).toBeNull();
    expect((await clientA2.client.rpc("client_reschedule_appointment", { p_id: booked, p_start: newStart })).error).not.toBeNull();
    expect((await clientA.client.rpc("client_cancel_appointment", { p_id: booked, p_reason: "krank" })).error).toBeNull();
    const row = await coachA.client.from("appointments").select("status, cancelled_by").eq("id", booked).single();
    expect(row.data).toEqual({ status: "cancelled", cancelled_by: clientA.id });
    // Termin in 2 h: Absagefrist (24 h) abgelaufen
    const soon = randomUUID();
    const start = new Date(Date.now() + 2 * 3600_000);
    expect((await coachA.client.from("appointments").insert({ id: soon, organization_id: orgA, type_id: typeId, title: "Bald", host_user_id: coachA.id, client_id: clientRowA, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 3600_000).toISOString() })).error).toBeNull();
    expect((await clientA.client.rpc("client_cancel_appointment", { p_id: soon })).error?.message).toContain("cancel_window_closed");
    expect((await coachA.client.from("appointments").update({ status: "cancelled" }).eq("id", soon)).error).toBeNull();
  });
});
