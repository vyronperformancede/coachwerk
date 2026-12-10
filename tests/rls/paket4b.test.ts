import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 4b: Umfragen, Sperrfunktion, Challenge-Hinweise und -Erinnerungen. */
let owner: TestUser, staff: TestUser, c1: TestUser, c2: TestUser, other: TestUser;
let org: string, row1: string, row2: string, space: string, post: string;

beforeAll(async () => {
  [owner, staff, c1, c2, other] = await Promise.all(["p4b-owner", "p4b-staff", "p4b-c1", "p4b-c2", "p4b-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P4b", p_slug: slug("p4b") })).data as string;
  await other.client.rpc("create_organization", { p_name: "P4b X", p_slug: slug("p4b-x") });
  row1 = randomUUID(); row2 = randomUUID();
  await admin().from("clients").insert([
    { id: row1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: row2, organization_id: org, first_name: "Zwei", user_id: c2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: c1.id, role: "client" },
    { organization_id: org, user_id: c2.id, role: "client" },
    { organization_id: org, user_id: staff.id, role: "staff" },
  ]);
  space = randomUUID(); post = randomUUID();
  await owner.client.from("community_settings").insert({ organization_id: org, rules: "Regeln" });
  await owner.client.from("community_spaces").insert({ id: space, organization_id: org, name: "Alle" });
  for (const [u, n] of [[c1, "Eins"], [c2, "Zwei"]] as const) await u.client.from("community_profiles").insert({ organization_id: org, user_id: u.id, display_name: n });
  expect((await c1.client.from("community_posts").insert({ id: post, space_id: space, organization_id: org, author_name: "-", body: "Welcher Tag?" })).error).toBeNull();
});

describe("Umfragen", () => {
  let poll: string;
  it("Nur der Autor des Beitrags legt eine Umfrage an", async () => {
    poll = randomUUID();
    expect((await c2.client.from("community_polls").insert({ id: poll, post_id: post, organization_id: org, question: "Tag?", options: ["Mo", "Di"] })).error).not.toBeNull();
    expect((await c1.client.from("community_polls").insert({ post_id: post, organization_id: org, question: "Tag?", options: ["Mo"] })).error).not.toBeNull();
    expect((await c1.client.from("community_polls").insert({ id: poll, post_id: post, organization_id: org, question: "Tag?", options: ["Mo", "Di", "Mi"] })).error).toBeNull();
  });
  it("Einfachauswahl, gültige Optionen, Stimmen bleiben privat, Ergebnis aggregiert", async () => {
    expect((await c2.client.from("community_poll_votes").insert({ poll_id: poll, user_id: c2.id, organization_id: org, option_idx: 1 })).error).toBeNull();
    expect((await c2.client.from("community_poll_votes").insert({ poll_id: poll, user_id: c2.id, organization_id: org, option_idx: 2 })).error).not.toBeNull();
    expect((await c1.client.from("community_poll_votes").insert({ poll_id: poll, user_id: c1.id, organization_id: org, option_idx: 5 })).error).not.toBeNull();
    expect((await c1.client.from("community_poll_votes").insert({ poll_id: poll, user_id: c1.id, organization_id: org, option_idx: 1 })).error).toBeNull();
    expect((await c1.client.from("community_poll_votes").select("user_id")).data).toEqual([{ user_id: c1.id }]);
    expect((await owner.client.from("community_poll_votes").select("user_id")).data).toEqual([]);
    const { data } = await c1.client.rpc("poll_results", { p_poll: poll });
    expect(data).toEqual([{ option_idx: 0, votes: 0, mine: false }, { option_idx: 1, votes: 2, mine: true }, { option_idx: 2, votes: 0, mine: false }]);
    expect((await other.client.rpc("poll_results", { p_poll: poll })).data).toEqual([]);
  });
  it("Beendete Umfragen nehmen keine Stimmen an; Frage/Optionen sind unveränderlich", async () => {
    expect((await c1.client.from("community_polls").update({ options: ["X", "Y"] }).eq("id", poll)).error).not.toBeNull();
    expect((await owner.client.from("community_polls").update({ closes_at: new Date().toISOString() }).eq("id", poll)).error).toBeNull();
    await c2.client.from("community_poll_votes").delete().eq("poll_id", poll).eq("user_id", c2.id);
    expect((await c2.client.from("community_poll_votes").insert({ poll_id: poll, user_id: c2.id, organization_id: org, option_idx: 0 })).error).not.toBeNull();
  });
});

describe("Sperrfunktion", () => {
  it("Nur Moderation sperrt, nur Kunden können gesperrt werden", async () => {
    expect((await c1.client.from("community_bans").insert({ organization_id: org, user_id: c2.id })).error).not.toBeNull();
    expect((await staff.client.from("community_bans").insert({ organization_id: org, user_id: c2.id })).error).not.toBeNull();
    expect((await owner.client.from("community_bans").insert({ organization_id: org, user_id: staff.id })).error).not.toBeNull();
    expect((await owner.client.from("community_bans").insert({ organization_id: org, user_id: c2.id })).error).toBeNull();
    expect((await owner.client.from("community_profiles").select("display_name").eq("user_id", c2.id)).data).toEqual([{ display_name: "Zwei" }]);
  });
  it("Gesperrte lesen und schreiben nichts mehr und sehen die eigene Sperre", async () => {
    expect((await c2.client.from("community_spaces").select("id")).data).toEqual([]);
    expect((await c2.client.from("community_posts").select("id")).data).toEqual([]);
    expect((await c2.client.from("community_posts").insert({ space_id: space, organization_id: org, author_name: "-", body: "trotzdem" })).error).not.toBeNull();
    expect((await c2.client.from("community_comments").insert({ post_id: post, organization_id: org, author_name: "-", body: "x" })).error).not.toBeNull();
    expect((await c2.client.from("community_bans").select("user_id")).data).toEqual([{ user_id: c2.id }]);
    expect((await c1.client.from("community_bans").select("user_id")).data).toEqual([]);
    expect((await c2.client.from("community_bans").delete().eq("user_id", c2.id)).error).toBeNull();
    expect((await admin().from("community_bans").select("user_id").eq("user_id", c2.id)).data).toHaveLength(1);
  });
  it("Entsperren stellt den Zugang wieder her", async () => {
    expect((await owner.client.from("community_bans").delete().eq("user_id", c2.id)).error).toBeNull();
    expect((await c2.client.from("community_spaces").select("id")).data).toEqual([{ id: space }]);
  });
});

describe("Challenge-Hinweise", () => {
  it("Start benachrichtigt berechtigte Kunden; Job beendet abgelaufene und erinnert", async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
    const a = randomUUID(), b = randomUUID();
    await owner.client.from("challenges").insert([
      { id: a, organization_id: org, title: "Bald zu Ende", metric: "workouts", starts_on: day(-5), ends_on: day(2) },
      { id: b, organization_id: org, title: "Abgelaufen", metric: "workouts", starts_on: day(-10), ends_on: day(-1) },
    ]);
    await owner.client.from("challenges").update({ status: "active" }).in("id", [a, b]);
    const { data: started } = await admin().from("notifications").select("user_id").eq("type_key", "client.challenge_started").eq("organization_id", org).eq("link", `/kunde/challenges/${a}`);
    expect(new Set((started ?? []).map((n) => n.user_id))).toEqual(new Set([c1.id, c2.id]));
    await c1.client.from("challenge_participants").insert({ challenge_id: a, client_id: row1, organization_id: org, alias: "Eins" });
    expect((await c1.client.rpc("process_challenges")).error).not.toBeNull();
    const { data: res, error } = await admin().rpc("process_challenges");
    expect(error).toBeNull();
    expect((res as { ended: number }).ended).toBeGreaterThanOrEqual(1);
    expect((await admin().from("challenges").select("status").eq("id", b).single()).data?.status).toBe("ended");
    const { data: rem } = await admin().from("notifications").select("user_id").eq("type_key", "client.challenge_ending").eq("link", `/kunde/challenges/${a}`);
    expect(rem).toEqual([{ user_id: c1.id }]);
    await admin().rpc("process_challenges");
    expect((await admin().from("notifications").select("user_id").eq("type_key", "client.challenge_ending").eq("link", `/kunde/challenges/${a}`)).data).toHaveLength(1);
  });
});
