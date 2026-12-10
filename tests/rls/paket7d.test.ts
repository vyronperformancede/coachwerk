import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 7d: Standorte, Gruppenstunden mit Warteliste, QR-Check-in. */
let owner: TestUser, coach: TestUser, desk: TestUser, c1: TestUser, c2: TestUser, c3: TestUser, outsider: TestUser;
let org: string, cl1: string, cl2: string, cl3: string, locA: string, locB: string, room: string, cls: string, deskMember: string;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

beforeAll(async () => {
  [owner, coach, desk, c1, c2, c3, outsider] = await Promise.all(["p7d-owner", "p7d-coach", "p7d-desk", "p7d-c1", "p7d-c2", "p7d-c3", "p7d-out"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P7d", p_slug: slug("p7d") })).data as string;
  await outsider.client.rpc("create_organization", { p_name: "P7d X", p_slug: slug("p7dx") });
  [cl1, cl2, cl3] = [randomUUID(), randomUUID(), randomUUID()];
  await admin().from("clients").insert([
    { id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: cl2, organization_id: org, first_name: "Zwei", user_id: c2.id, status: "active" },
    { id: cl3, organization_id: org, first_name: "Drei", user_id: c3.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([c1, c2, c3].map((c) => ({ organization_id: org, user_id: c.id, role: "client" })));
  await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" });
  deskMember = (await admin().from("organization_members").insert({ organization_id: org, user_id: desk.id, role: "staff" }).select("id").single()).data!.id;
});

describe("Standorte und Kursplan", () => {
  it("Verwaltung nur mit studio.manage; Raum- und Trainerkonflikte werden verhindert", async () => {
    locA = randomUUID(); locB = randomUUID(); room = randomUUID(); cls = randomUUID();
    expect((await c1.client.from("locations").insert({ id: randomUUID(), organization_id: org, name: "X" })).error).not.toBeNull();
    expect((await desk.client.from("locations").insert({ id: randomUUID(), organization_id: org, name: "X" })).error).not.toBeNull();
    expect((await coach.client.from("locations").insert({ id: locA, organization_id: org, name: "Mitte" })).error).toBeNull();
    expect((await owner.client.from("locations").insert({ id: locB, organization_id: org, name: "Nord" })).error).toBeNull();
    expect((await coach.client.from("location_rooms").insert({ id: room, location_id: locA, organization_id: org, name: "Kursraum", capacity: 2 })).error).toBeNull();
    expect((await coach.client.from("studio_classes").insert({ id: randomUUID(), organization_id: org, location_id: locA, room_id: room, title: "Zu groß", starts_at: inHours(24), ends_at: inHours(25), capacity: 5 })).error?.message).toContain("room_capacity");
    expect((await coach.client.from("studio_classes").insert({ id: cls, organization_id: org, location_id: locA, room_id: room, title: "Functional", trainer_user_id: coach.id, starts_at: inHours(24), ends_at: inHours(25), capacity: 2 })).error).toBeNull();
    expect((await coach.client.from("studio_classes").insert({ id: randomUUID(), organization_id: org, location_id: locA, room_id: room, title: "Konflikt", starts_at: inHours(24.5), ends_at: inHours(25.5), capacity: 2 })).error?.message).toContain("room_conflict");
    expect((await coach.client.from("studio_classes").insert({ id: randomUUID(), organization_id: org, location_id: locB, title: "Trainer doppelt", trainer_user_id: coach.id, starts_at: inHours(24.5), ends_at: inHours(25.5), capacity: 2 })).error?.message).toContain("trainer_conflict");
    expect((await outsider.client.from("studio_classes").select("id")).data).toEqual([]);
    expect((await c1.client.from("studio_classes").select("id")).data!.map((c) => c.id)).toEqual([cls]);
  });

  it("Buchung mit Teilnehmerlimit, Warteliste und Nachrücken", async () => {
    expect((await c1.client.rpc("book_class", { p_class: cls })).data).toBe("booked");
    expect((await c2.client.rpc("book_class", { p_class: cls })).data).toBe("booked");
    expect((await c3.client.rpc("book_class", { p_class: cls })).data).toBe("waitlist");
    expect((await outsider.client.rpc("book_class", { p_class: cls })).error?.message).toContain("not_found");
    // Buchungen sind nicht direkt beschreibbar
    expect((await c3.client.from("class_bookings").insert({ class_id: cls, organization_id: org, client_id: cl3, status: "booked" })).error).not.toBeNull();
    expect((await c1.client.from("class_bookings").select("client_id")).data).toEqual([{ client_id: cl1 }]);
    expect((await c1.client.rpc("cancel_class_booking", { p_class: cls })).error).toBeNull();
    expect((await admin().from("class_bookings").select("status").eq("class_id", cls).eq("client_id", cl3).single()).data!.status).toBe("booked");
    const { data: notes } = await admin().from("notifications").select("type_key").eq("user_id", c3.id);
    expect(notes!.map((n) => n.type_key)).toContain("client.class_promoted");
  });

  it("QR-Check-in: Einmal-Token, Ablauf, Buchungspflicht, Standortrechte", async () => {
    // Front-Desk-Mitarbeiter erhält nur das Check-in-Recht und nur Standort Nord
    await admin().from("member_permission_overrides").insert({ member_id: deskMember, organization_id: org, permission_key: "studio.checkin", granted: true });
    await admin().from("location_staff").insert({ location_id: locB, member_id: deskMember, organization_id: org });
    const token = randomBytes(24).toString("base64url");
    expect((await c2.client.rpc("create_checkin_token", { p_org: org, p_hash: hash(token) })).error).toBeNull();
    expect((await c2.client.from("checkin_tokens").select("token_hash")).data).toEqual([]);
    expect((await desk.client.rpc("studio_check_in", { p_hash: hash(token), p_location: locA })).error?.message).toContain("forbidden");
    expect((await outsider.client.rpc("studio_check_in", { p_hash: hash(token), p_location: locA })).error?.message).toContain("forbidden");
    // Stunde liegt 24 h in der Zukunft → nicht heute
    expect((await coach.client.rpc("studio_check_in", { p_hash: hash(token), p_location: locA, p_class: cls })).error?.message).toContain("not_today");
    await admin().from("studio_classes").update({ starts_at: inHours(0.25), ends_at: inHours(1.25) }).eq("id", cls);
    const t2 = randomBytes(24).toString("base64url");
    await c2.client.rpc("create_checkin_token", { p_org: org, p_hash: hash(t2) });
    const ok = await coach.client.rpc("studio_check_in", { p_hash: hash(t2), p_location: locA, p_class: cls });
    expect(ok.error).toBeNull();
    expect(ok.data).toMatchObject({ client_id: cl2, kind: "class" });
    expect((await coach.client.rpc("studio_check_in", { p_hash: hash(t2), p_location: locA, p_class: cls })).error?.message).toContain("token_used");
    expect((await admin().from("class_bookings").select("status").eq("class_id", cls).eq("client_id", cl2).single()).data!.status).toBe("attended");
    // Nicht gebuchter Kunde kann nicht in die Stunde einchecken
    const t3 = randomBytes(24).toString("base64url");
    await c1.client.rpc("create_checkin_token", { p_org: org, p_hash: hash(t3) });
    expect((await coach.client.rpc("studio_check_in", { p_hash: hash(t3), p_location: locA, p_class: cls })).error?.message).toContain("not_booked");
    // Abgelaufenes Token
    const t4 = randomBytes(24).toString("base64url");
    await c1.client.rpc("create_checkin_token", { p_org: org, p_hash: hash(t4) });
    await admin().from("checkin_tokens").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("token_hash", hash(t4));
    expect((await desk.client.rpc("studio_check_in", { p_hash: hash(t4), p_location: locB })).error?.message).toContain("token_expired");
    // Freier Besuch am eigenen Standort
    const t5 = randomBytes(24).toString("base64url");
    await c1.client.rpc("create_checkin_token", { p_org: org, p_hash: hash(t5) });
    expect((await desk.client.rpc("studio_check_in", { p_hash: hash(t5), p_location: locB })).data).toMatchObject({ kind: "visit" });
    // Besuchshistorie: Kunde sieht nur eigene, Front-Desk nur Standort Nord
    expect((await c1.client.from("studio_visits").select("client_id")).data!.every((v) => v.client_id === cl1)).toBe(true);
    expect((await desk.client.from("studio_visits").select("location_id")).data!.every((v) => v.location_id === locB)).toBe(true);
    expect((await desk.client.from("class_bookings").select("id")).data).toEqual([]);
  });

  it("Statistik nur mit Berichtsrecht", async () => {
    const { data } = await coach.client.rpc("studio_stats", { p_org: org, p_days: 30 });
    expect((data as { location_name: string; visits: number }[]).find((r) => r.location_name === "Mitte")!.visits).toBe(1);
    expect((await c1.client.rpc("studio_stats", { p_org: org, p_days: 30 })).data).toEqual([]);
  });
});
