import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Coach-Werkzeuge: Fragen-Kiste (Kunde fragt, Team antwortet), Klienten-Gedächtnis (nur Team), Antwortzeit-Versprechen. */
let owner: TestUser, coach: TestUser, client: TestUser, otherClient: TestUser, foreignOwner: TestUser;
let org: string, clientRow: string, otherRow: string, foreignOrg: string;

beforeAll(async () => {
  [owner, coach, client, otherClient, foreignOwner] = await Promise.all(["ct-owner", "ct-coach", "ct-client", "ct-client2", "ct-foreign"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Werkzeug A", p_slug: slug("ct-a") })).data as string;
  foreignOrg = (await foreignOwner.client.rpc("create_organization", { p_name: "Werkzeug B", p_slug: slug("ct-b") })).data as string;
  for (const [u, label] of [[client, "c1"], [otherClient, "c2"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "c1") clientRow = id; else otherRow = id;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: org, user_id: coach.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: org, client_id: clientRow, member_id: cm.data!.id });
});

describe("Fragen-Kiste", () => {
  let qid: string;
  it("Kunde stellt Frage nur für sich; Antwort kann er nicht selbst setzen", async () => {
    qid = randomUUID();
    expect((await client.client.from("client_questions").insert({ id: qid, organization_id: org, client_id: clientRow, body: "Darf ich vor dem Training Kaffee trinken?", topic: "nutrition", status: "answered", answer: "ja" })).error).toBeNull();
    const row = (await admin().from("client_questions").select("status, answer").eq("id", qid).single()).data!;
    expect(row).toEqual({ status: "open", answer: null });
    expect((await client.client.from("client_questions").insert({ id: randomUUID(), organization_id: org, client_id: otherRow, body: "fremd" })).error).not.toBeNull();
    await client.client.from("client_questions").update({ status: "answered", answer: "selbst" }).eq("id", qid);
    expect((await admin().from("client_questions").select("status").eq("id", qid).single()).data!.status).toBe("open");
  });

  it("zuständiger Coach wird benachrichtigt, sieht und beantwortet", async () => {
    const n = await admin().from("notifications").select("type_key, params").eq("user_id", coach.id).eq("type_key", "questions.new");
    expect(n.data?.length).toBe(1);
    expect(JSON.stringify(n.data![0].params)).not.toContain("Kaffee");
    expect((await coach.client.from("client_questions").update({ status: "answered", answer: "Ja, ein Espresso passt.", body: "geändert" }).eq("id", qid)).error).toBeNull();
    const row = (await client.client.from("client_questions").select("status, answer, body, answered_by").eq("id", qid).single()).data!;
    expect(row).toMatchObject({ status: "answered", answer: "Ja, ein Espresso passt.", body: "Darf ich vor dem Training Kaffee trinken?", answered_by: coach.id });
  });

  it("beantwortete Fragen sind für den Kunden fest; andere sehen nichts", async () => {
    expect((await client.client.from("client_questions").update({ body: "neu" }).eq("id", qid)).error?.message).toContain("question_closed");
    expect((await client.client.from("client_questions").delete().eq("id", qid).select("id")).data ?? []).toHaveLength(0);
    expect((await otherClient.client.from("client_questions").select("id").eq("id", qid)).data ?? []).toHaveLength(0);
    expect((await foreignOwner.client.from("client_questions").select("id").eq("id", qid)).data ?? []).toHaveLength(0);
  });

  it("höchstens 30 offene Fragen", async () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ organization_id: org, client_id: otherRow, body: `Frage ${i}` }));
    for (const r of rows) await admin().from("client_questions").insert(r);
    expect((await otherClient.client.from("client_questions").insert({ id: randomUUID(), organization_id: org, client_id: otherRow, body: "zu viel" })).error?.message).toContain("question_limit");
  });
});

describe("Klienten-Gedächtnis", () => {
  it("nur das Team sieht und pflegt Einträge, der Kunde nicht", async () => {
    const id = randomUUID();
    expect((await coach.client.from("client_memories").insert({ id, organization_id: org, client_id: clientRow, body: "Hochzeit der Schwester", remind_on: "2027-03-01", created_by: coach.id })).error).toBeNull();
    expect((await coach.client.from("client_memories").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, body: "fremd", created_by: owner.id })).error).not.toBeNull();
    expect((await owner.client.from("client_memories").select("id").eq("id", id)).data).toHaveLength(1);
    expect((await client.client.from("client_memories").select("id").eq("id", id)).data ?? []).toHaveLength(0);
    expect((await foreignOwner.client.from("client_memories").select("id").eq("id", id)).data ?? []).toHaveLength(0);
    expect((await client.client.from("client_memories").insert({ id: randomUUID(), organization_id: org, client_id: clientRow, body: "selbst", created_by: client.id })).error).not.toBeNull();
    expect((await foreignOwner.client.from("client_memories").insert({ id: randomUUID(), organization_id: foreignOrg, client_id: clientRow, body: "quer", created_by: foreignOwner.id })).error).not.toBeNull();
  });
});

describe("Antwortzeit-Versprechen", () => {
  it("Owner setzt, Kunde liest per RPC, Fremde nicht", async () => {
    expect((await owner.client.from("messaging_settings").upsert({ organization_id: org, reply_promise_hours: 12 }, { onConflict: "organization_id" })).error).toBeNull();
    expect((await owner.client.from("messaging_settings").upsert({ organization_id: org, reply_promise_hours: 5 }, { onConflict: "organization_id" })).error).not.toBeNull();
    expect((await client.client.rpc("reply_promise", { p_org: org })).data).toBe(12);
    expect((await foreignOwner.client.rpc("reply_promise", { p_org: org })).data ?? null).toBeNull();
  });
});

describe("Kalender-Abo", () => {
  it("Link liefert nur eigene Termine, alter Link wird ungültig, nur Hash gespeichert", async () => {
    const now = Date.now();
    const mk = (host: string, cid: string | null, title: string) => ({ id: randomUUID(), organization_id: org, title, host_user_id: host, client_id: cid,
      starts_at: new Date(now + 86_400_000).toISOString(), ends_at: new Date(now + 90_000_000).toISOString() });
    const a1 = mk(coach.id, clientRow, "Coach mit Kunde"), a2 = mk(owner.id, otherRow, "Owner mit Kunde 2");
    expect((await admin().from("appointments").insert([a1, a2])).error).toBeNull();
    const t1 = (await coach.client.rpc("calendar_feed_create")).data as string;
    expect(t1).toMatch(/^[0-9a-f]{64}$/);
    expect(((await coach.client.from("calendar_feeds").select("token_hash").single()).data!.token_hash)).not.toBe(t1);
    const anonClient = (await import("@supabase/supabase-js")).createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    const ev = (await anonClient.rpc("calendar_feed_events", { p_token: t1 })).data as { title: string; description?: string }[];
    expect(ev.map((e) => e.title)).toEqual(["Coach mit Kunde"]);
    expect(ev[0].description).toBeUndefined();
    const tc = (await client.client.rpc("calendar_feed_create")).data as string;
    expect(((await anonClient.rpc("calendar_feed_events", { p_token: tc })).data as { title: string }[]).map((e) => e.title)).toEqual(["Coach mit Kunde"]);
    const t2 = (await coach.client.rpc("calendar_feed_create")).data as string;
    expect((await anonClient.rpc("calendar_feed_events", { p_token: t1 })).data).toBeNull();
    expect((await anonClient.rpc("calendar_feed_events", { p_token: t2 })).data).not.toBeNull();
    expect((await anonClient.rpc("calendar_feed_create")).error).not.toBeNull();
    expect((await otherClient.client.from("calendar_feeds").select("user_id")).data ?? []).toHaveLength(0);
    await coach.client.rpc("calendar_feed_delete");
    expect((await anonClient.rpc("calendar_feed_events", { p_token: t2 })).data).toBeNull();
  });
});
