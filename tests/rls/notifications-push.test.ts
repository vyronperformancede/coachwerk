import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten: Benachrichtigungseinstellungen, Push-Abonnements und Nachrichten-Hinweise. */
let a: TestUser, b: TestUser, coach: TestUser, client: TestUser;
let org: string, clientRow: string;
const sub = (n = randomUUID()) => ({ p_endpoint: `https://push.example.invalid/${n}`, p_p256dh: "B".repeat(87), p_auth: "a".repeat(22) });
const notify = (user: string, category = "checkin", link: string | null = null) =>
  admin().from("notifications").insert({ id: randomUUID(), user_id: user, organization_id: null, category, type_key: "client.checkin_due", link }).select("id").single();

beforeAll(async () => {
  [a, b, coach, client] = await Promise.all(["np-a", "np-b", "np-coach", "np-client"].map(createUser));
  org = (await coach.client.rpc("create_organization", { p_name: "Push Org", p_slug: slug("push") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "Paula", last_name: "Test", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
  const owner = await admin().from("organization_members").select("id").eq("organization_id", org).eq("user_id", coach.id).single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: owner.data!.id });
});

describe("Benachrichtigungseinstellungen", () => {
  it("nur eigene Einstellungen lesbar/änderbar, Werte werden validiert", async () => {
    expect((await a.client.from("notification_preferences").insert({ user_id: a.id, channels: { checkin: { email: false, push: true } } })).error).toBeNull();
    expect((await b.client.from("notification_preferences").select("user_id").eq("user_id", a.id)).data).toEqual([]);
    expect((await b.client.from("notification_preferences").insert({ user_id: a.id })).error).not.toBeNull();
    await b.client.from("notification_preferences").update({ quiet_enabled: true }).eq("user_id", a.id);
    expect((await admin().from("notification_preferences").select("quiet_enabled").eq("user_id", a.id).single()).data!.quiet_enabled).toBe(false);
    expect((await a.client.from("notification_preferences").update({ channels: { unknown: { email: true } } }).eq("user_id", a.id)).error).not.toBeNull();
    expect((await a.client.from("notification_preferences").update({ channels: { checkin: { sms: true } } }).eq("user_id", a.id)).error).not.toBeNull();
    expect((await a.client.from("notification_preferences").update({ timezone: "Mars/Olympus" }).eq("user_id", a.id)).error).not.toBeNull();
  });
});

describe("Push-Abonnements und Warteschlange", () => {
  it("Registrierung nur für sich selbst; fremde Abos unsichtbar; Gerätewechsel übernimmt den Endpunkt", async () => {
    const s = sub();
    expect((await a.client.rpc("register_push_subscription", s)).error).toBeNull();
    expect((await a.client.from("push_subscriptions").select("endpoint")).data).toEqual([{ endpoint: s.p_endpoint }]);
    expect((await b.client.from("push_subscriptions").select("id").eq("endpoint", s.p_endpoint)).data).toEqual([]);
    expect((await b.client.from("push_subscriptions").insert({ user_id: b.id, endpoint: sub().p_endpoint, p256dh: "B".repeat(87), auth_secret: "a".repeat(22) })).error).not.toBeNull();
    // Derselbe Browser, anderes Konto → Zuordnung wechselt
    expect((await b.client.rpc("register_push_subscription", s)).error).toBeNull();
    expect((await a.client.from("push_subscriptions").select("id")).data).toEqual([]);
    expect((await b.client.from("push_subscriptions").select("endpoint")).data).toEqual([{ endpoint: s.p_endpoint }]);
    expect((await a.client.rpc("register_push_subscription", { ...sub(), p_endpoint: "http://unsicher.invalid/x" })).error).not.toBeNull();
    expect((await a.client.rpc("register_push_subscription", sub())).error).toBeNull();
  });

  it("Benachrichtigung → Push-Warteschlange je nach Kategorie-Einstellung; kein Zugriff für Nutzer", async () => {
    const n1 = await notify(a.id, "checkin"); // Push für Check-ins an (nur E-Mail aus)
    const n2 = await notify(a.id, "message");
    await a.client.from("notification_preferences").update({ channels: { checkin: { email: false, push: true }, message: { push: false } } }).eq("user_id", a.id);
    const n3 = await notify(a.id, "message");
    const q = await admin().from("push_outbox").select("notification_id").in("notification_id", [n1.data!.id, n2.data!.id, n3.data!.id]);
    expect(q.data!.map((r) => r.notification_id).sort()).toEqual([n1.data!.id, n2.data!.id].sort());
    expect((await a.client.from("push_outbox").select("id")).data ?? []).toEqual([]);
    expect((await a.client.rpc("claim_push_outbox", { p_limit: 10 })).error).not.toBeNull();
    // Ohne Abo keine Warteschlange
    const nb = await notify(coach.id, "checkin");
    expect((await admin().from("push_outbox").select("id").eq("notification_id", nb.data!.id)).data).toEqual([]);
  });

  it("Ruhezeit verschiebt den Versand; Systemjob holt ab und entfernt abgelaufene Abos", async () => {
    await a.client.from("notification_preferences").update({ quiet_enabled: true, quiet_start: "00:00", quiet_end: "23:59", timezone: "UTC" }).eq("user_id", a.id);
    const n = await notify(a.id, "checkin");
    const row = await admin().from("push_outbox").select("next_attempt_at").eq("notification_id", n.data!.id).single();
    expect(new Date(row.data!.next_attempt_at).getTime()).toBeGreaterThan(Date.now());
    await a.client.from("notification_preferences").update({ quiet_enabled: false }).eq("user_id", a.id);

    const claimed = await admin().rpc("claim_push_outbox", { p_limit: 500 });
    expect(claimed.error).toBeNull();
    const mine = (claimed.data as { id: string; user_id: string; category: string; subscriptions: { id: string }[] }[]).filter((r) => r.user_id === a.id);
    expect(mine.length).toBeGreaterThan(0);
    expect(Object.keys(mine[0]).sort()).toEqual(["category", "id", "link", "locale", "subscriptions", "user_id"]);
    const subId = mine[0].subscriptions[0].id;
    for (const m of mine) expect((await admin().rpc("complete_push", { p_id: m.id, p_ok: true, p_gone: [subId], p_delivered: [] })).error).toBeNull();
    expect((await a.client.from("push_subscriptions").select("id").eq("id", subId)).data).toEqual([]);
  });

  it("E-Mail-Einstellung storniert Automatisierungs-E-Mails der Kategorie", async () => {
    await client.client.from("notification_preferences").insert({ user_id: client.id, channels: { client: { email: false } } });
    const e = await admin().from("email_outbox").insert({ organization_id: org, to_user_id: client.id, subject_key: "emails.automation.subject", body: "Synthetisch" }).select("status").single();
    expect(e.data!.status).toBe("cancelled");
    const e2 = await admin().from("email_outbox").insert({ organization_id: org, to_user_id: coach.id, subject_key: "emails.automation.subject", body: "Synthetisch" }).select("status").single();
    expect(e2.data!.status).toBe("pending");
    await admin().from("email_outbox").update({ status: "cancelled" }).eq("to_user_id", coach.id);
  });
});

describe("Nachrichten-Benachrichtigungen", () => {
  it("höchstens eine ungelesene je Unterhaltung, ohne Inhalt; Lesen der Unterhaltung erledigt sie", async () => {
    const conv = (await client.client.rpc("ensure_direct_conversation", { p_client: clientRow })).data as string;
    expect(conv).toBeTruthy();
    // Zugewiesener Coach ist Mitglied der Unterhaltung
    const members = (await admin().from("conversation_members").select("user_id").eq("conversation_id", conv)).data!.map((m) => m.user_id);
    const staff = members.find((u) => u !== client.id);
    expect(staff).toBeTruthy();
    for (const body of ["Erste", "Zweite"]) {
      expect((await client.client.from("messages").insert({ id: randomUUID(), conversation_id: conv, organization_id: org, sender_id: client.id, body })).error).toBeNull();
    }
    const n = await admin().from("notifications").select("type_key, params, link, read_at").eq("user_id", staff!).eq("category", "message");
    expect(n.data).toEqual([{ type_key: "message.new", params: {}, link: `/app/nachrichten/${conv}`, read_at: null }]);
    expect((await admin().from("notifications").select("id").eq("user_id", client.id).eq("category", "message")).data).toEqual([]);
    await admin().from("conversation_reads").upsert({ conversation_id: conv, user_id: staff!, last_read_at: new Date().toISOString() });
    const after = await admin().from("notifications").select("read_at").eq("user_id", staff!).eq("category", "message");
    expect(after.data![0].read_at).not.toBeNull();
  });
});
