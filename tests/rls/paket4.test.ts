import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 4: Gruppen-Coaching, Community, Challenges – Sichtbarkeit, Anonymität, Moderation, Mandantentrennung. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, clientA3: TestUser, staffA: TestUser;
let orgA: string, rowA: string, rowA2: string, rowA3: string, group: string;

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, clientA3, staffA] = await Promise.all(["p4-ownerA", "p4-ownerB", "p4-clientA", "p4-clientA2", "p4-clientA3", "p4-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "P4 A", p_slug: slug("p4-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "P4 B", p_slug: slug("p4-b") });
  rowA = randomUUID(); rowA2 = randomUUID(); rowA3 = randomUUID();
  await admin().from("clients").insert([
    { id: rowA, organization_id: orgA, first_name: "Anna", last_name: "Geheim", user_id: clientA.id, status: "active" },
    { id: rowA2, organization_id: orgA, first_name: "Ben", last_name: "Privat", user_id: clientA2.id, status: "active" },
    { id: rowA3, organization_id: orgA, first_name: "Cem", last_name: "Extern", user_id: clientA3.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([
    { organization_id: orgA, user_id: clientA.id, role: "client" },
    { organization_id: orgA, user_id: clientA2.id, role: "client" },
    { organization_id: orgA, user_id: clientA3.id, role: "client" },
    { organization_id: orgA, user_id: staffA.id, role: "staff" },
  ]);
  group = randomUUID();
  expect((await ownerA.client.from("client_groups").insert({ id: group, organization_id: orgA, name: "Laufgruppe" })).error).toBeNull();
  expect((await ownerA.client.from("client_group_members").insert([
    { group_id: group, client_id: rowA, organization_id: orgA },
    { group_id: group, client_id: rowA2, organization_id: orgA },
  ])).error).toBeNull();
});

describe("Gruppen-Coaching", () => {
  it("Interne Gruppen bleiben für Kunden unsichtbar", async () => {
    expect((await clientA.client.from("client_groups").select("id")).data).toEqual([]);
    expect((await clientA.client.rpc("group_member_count", { p_group: group })).data).toBeNull();
  });
  it("Sichtbare Gruppe: Mitglied sieht Gruppe und Anzahl, aber keine anderen Mitglieder", async () => {
    expect((await ownerA.client.from("client_groups").update({ client_visible: true, description: "Dienstags" }).eq("id", group)).error).toBeNull();
    expect((await clientA.client.from("client_groups").select("id, name")).data).toEqual([{ id: group, name: "Laufgruppe" }]);
    expect((await clientA.client.rpc("group_member_count", { p_group: group })).data).toBe(2);
    const { data: members } = await clientA.client.from("client_group_members").select("client_id");
    expect(members).toEqual([{ client_id: rowA }]);
    expect((await clientA.client.from("clients").select("id").eq("id", rowA2)).data).toEqual([]);
    expect((await clientA3.client.from("client_groups").select("id")).data).toEqual([]);
    expect((await clientA3.client.rpc("group_member_count", { p_group: group })).data).toBeNull();
    expect((await ownerB.client.from("client_groups").select("id")).data).toEqual([]);
  });
  it("Gruppentermine: Mitglieder werden benachrichtigt, Nicht-Mitglieder sehen nichts", async () => {
    const starts = new Date(Date.now() + 86_400_000);
    const ev = { organization_id: orgA, group_id: group, title: "Lauftreff", starts_at: starts.toISOString(), ends_at: new Date(starts.getTime() + 3_600_000).toISOString() };
    expect((await clientA.client.from("group_events").insert(ev)).error).not.toBeNull();
    expect((await staffA.client.from("group_events").insert(ev)).error).not.toBeNull();
    expect((await ownerA.client.from("group_events").insert(ev)).error).toBeNull();
    expect((await clientA.client.from("group_events").select("title")).data).toEqual([{ title: "Lauftreff" }]);
    expect((await clientA3.client.from("group_events").select("id")).data).toEqual([]);
    const { data: n } = await admin().from("notifications").select("user_id").eq("type_key", "client.group_event").eq("organization_id", orgA);
    expect(new Set((n ?? []).map((x) => x.user_id))).toEqual(new Set([clientA.id, clientA2.id]));
    expect((await ownerA.client.from("group_events").insert({ ...ev, ends_at: new Date(starts.getTime() + 13 * 3_600_000).toISOString() })).error).not.toBeNull();
  });
});

describe("Community", () => {
  let space: string, staffSpace: string, groupSpace: string, post: string;
  beforeAll(async () => {
    space = randomUUID(); staffSpace = randomUUID(); groupSpace = randomUUID();
    expect((await ownerA.client.from("community_settings").insert({ organization_id: orgA, rules: "Respekt." })).error).toBeNull();
    expect((await ownerA.client.from("community_spaces").insert([
      { id: space, organization_id: orgA, name: "Allgemein", posting: "all", group_id: null },
      { id: staffSpace, organization_id: orgA, name: "News", posting: "staff", group_id: null },
      { id: groupSpace, organization_id: orgA, name: "Laufgruppe", posting: "all", group_id: group },
    ])).error).toBeNull();
  });
  it("Ohne Beitritt (Profil) kein Zugriff, Kunden dürfen keine Bereiche anlegen", async () => {
    expect((await clientA.client.from("community_spaces").select("id")).data).toEqual([]);
    expect((await clientA.client.from("community_posts").insert({ space_id: space, organization_id: orgA, author_name: "x", body: "Hallo" })).error).not.toBeNull();
    expect((await clientA.client.from("community_spaces").insert({ organization_id: orgA, name: "Eigen" })).error).not.toBeNull();
    expect((await clientA.client.from("community_settings").select("rules")).data).toEqual([{ rules: "Respekt." }]);
  });
  it("Beitritt mit Anzeigename; Beiträge zeigen nur den Anzeigenamen", async () => {
    for (const [u, name] of [[clientA, "Läuferin"], [clientA2, "B."], [clientA3, "Cee"]] as const) {
      expect((await u.client.from("community_profiles").insert({ organization_id: orgA, user_id: u.id, display_name: name })).error).toBeNull();
    }
    expect((await ownerB.client.from("community_profiles").insert({ organization_id: orgA, user_id: ownerB.id, display_name: "Fremd" })).error).not.toBeNull();
    post = randomUUID();
    expect((await clientA.client.from("community_posts").insert({ id: post, space_id: space, organization_id: orgA, author_name: "Anna Geheim", body: "Erster Lauf!", pinned: true })).error).toBeNull();
    const { data } = await clientA2.client.from("community_posts").select("author_name, author_is_staff, pinned").eq("id", post).single();
    expect(data).toEqual({ author_name: "Läuferin", author_is_staff: false, pinned: false });
    expect((await clientA.client.from("community_posts").update({ author_name: "Fake" }).eq("id", post)).error).not.toBeNull();
  });
  it("Team-Bereiche: Kunden kommentieren, posten aber nicht", async () => {
    expect((await clientA.client.from("community_posts").insert({ space_id: staffSpace, organization_id: orgA, author_name: "x", body: "Hi" })).error).not.toBeNull();
    const news = randomUUID();
    expect((await ownerA.client.from("community_posts").insert({ id: news, space_id: staffSpace, organization_id: orgA, author_name: "x", body: "Neuigkeiten", pinned: true })).error).toBeNull();
    expect((await clientA.client.from("community_comments").insert({ post_id: news, organization_id: orgA, author_name: "x", body: "Danke" })).error).toBeNull();
    const { data: n } = await admin().from("notifications").select("type_key").eq("user_id", ownerA.id).eq("type_key", "coach.community_comment");
    expect(n).toHaveLength(1);
  });
  it("Gruppenbereich nur für Gruppenmitglieder", async () => {
    expect((await clientA.client.from("community_spaces").select("id").eq("id", groupSpace)).data).toHaveLength(1);
    expect((await clientA3.client.from("community_spaces").select("id").eq("id", groupSpace)).data).toEqual([]);
    expect((await clientA3.client.from("community_posts").insert({ space_id: groupSpace, organization_id: orgA, author_name: "x", body: "rein" })).error).not.toBeNull();
  });
  it("Kommentare benachrichtigen den Autor; Reaktionen nur im Namen der eigenen Person", async () => {
    expect((await clientA2.client.from("community_comments").insert({ post_id: post, organization_id: orgA, author_name: "x", body: "Stark!" })).error).toBeNull();
    const { data: n } = await admin().from("notifications").select("link").eq("user_id", clientA.id).eq("type_key", "client.community_comment");
    expect(n?.[0]?.link).toBe(`/kunde/community/${space}`);
    expect((await clientA2.client.from("community_reactions").insert({ post_id: post, user_id: clientA2.id, organization_id: orgA, kind: "fire" })).error).toBeNull();
    expect((await clientA2.client.from("community_reactions").insert({ post_id: post, user_id: clientA.id, organization_id: orgA, kind: "like" })).error).not.toBeNull();
  });
  it("Moderation: nur das Team blendet aus; Ausgeblendetes sieht nur der Autor", async () => {
    await clientA2.client.from("community_posts").update({ hidden_at: new Date().toISOString() }).eq("id", post);
    expect((await admin().from("community_posts").select("hidden_at").eq("id", post).single()).data?.hidden_at).toBeNull();
    expect((await clientA2.client.from("community_reports").insert({ organization_id: orgA, reporter_id: clientA2.id, post_id: post, reason: "spam" })).error).toBeNull();
    expect((await clientA.client.from("community_reports").select("id")).data).toEqual([]);
    expect((await staffA.client.from("community_reports").select("id")).data).toEqual([]);
    expect((await ownerA.client.from("community_reports").select("reason")).data).toEqual([{ reason: "spam" }]);
    expect((await ownerA.client.from("community_posts").update({ hidden_at: new Date().toISOString() }).eq("id", post)).error).toBeNull();
    expect((await clientA2.client.from("community_posts").select("id").eq("id", post)).data).toEqual([]);
    expect((await clientA.client.from("community_posts").select("id").eq("id", post)).data).toHaveLength(1);
    expect((await clientA2.client.from("community_comments").insert({ post_id: post, organization_id: orgA, author_name: "x", body: "noch da?" })).error).not.toBeNull();
  });
  it("Andere Organisationen sehen nichts", async () => {
    expect((await ownerB.client.from("community_spaces").select("id")).data).toEqual([]);
    expect((await ownerB.client.from("community_posts").select("id")).data).toEqual([]);
    expect((await ownerB.client.from("community_reactions").select("post_id")).data).toEqual([]);
  });
});

describe("Challenges", () => {
  let ch: string, custom: string, groupCh: string;
  const today = new Date().toISOString().slice(0, 10);
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  beforeAll(async () => {
    ch = randomUUID(); custom = randomUUID(); groupCh = randomUUID();
    expect((await ownerA.client.from("challenges").insert([
      { id: ch, organization_id: orgA, title: "Workouts", metric: "workouts", custom_unit: null, starts_on: inDays(-3), ends_on: inDays(10), leaderboard: "anonymous", status: "draft", group_id: null },
      { id: custom, organization_id: orgA, title: "Runden", metric: "custom", custom_unit: "Runden", starts_on: inDays(-3), ends_on: inDays(10), leaderboard: "names", status: "active", group_id: null },
      { id: groupCh, organization_id: orgA, title: "Gruppe", metric: "steps", custom_unit: null, starts_on: today, ends_on: inDays(5), group_id: group, status: "active", leaderboard: "anonymous" },
    ])).error).toBeNull();
  });
  it("Nur freigegebene Kennzahlen; Kunden legen keine Challenges an", async () => {
    expect((await ownerA.client.from("challenges").insert({ organization_id: orgA, title: "Abnehmen", metric: "weight_loss", starts_on: today, ends_on: today })).error).not.toBeNull();
    expect((await ownerA.client.from("challenges").insert({ organization_id: orgA, title: "X", metric: "custom", starts_on: today, ends_on: today })).error).not.toBeNull();
    expect((await clientA.client.from("challenges").insert({ organization_id: orgA, title: "X", metric: "workouts", starts_on: today, ends_on: today })).error).not.toBeNull();
  });
  it("Entwürfe sind für Kunden unsichtbar und nicht beitretbar", async () => {
    expect((await clientA.client.from("challenges").select("id").eq("id", ch)).data).toEqual([]);
    expect((await clientA.client.from("challenge_participants").insert({ challenge_id: ch, client_id: rowA, organization_id: orgA, alias: "Anna" })).error).not.toBeNull();
    expect((await ownerA.client.from("challenges").update({ status: "active" }).eq("id", ch)).error).toBeNull();
  });
  it("Teilnahme nur für sich selbst; Gruppen-Challenges nur für Mitglieder", async () => {
    expect((await clientA.client.from("challenge_participants").insert({ challenge_id: ch, client_id: rowA2, organization_id: orgA, alias: "Fremd" })).error).not.toBeNull();
    for (const [u, row, alias] of [[clientA, rowA, "Flash"], [clientA2, rowA2, "Turbo"], [clientA3, rowA3, "Cee"]] as const) {
      expect((await u.client.from("challenge_participants").insert({ challenge_id: ch, client_id: row, organization_id: orgA, alias })).error).toBeNull();
    }
    expect((await clientA3.client.from("challenges").select("id").eq("id", groupCh)).data).toEqual([]);
    expect((await clientA3.client.from("challenge_participants").insert({ challenge_id: groupCh, client_id: rowA3, organization_id: orgA, alias: "Cee" })).error).not.toBeNull();
  });
  it("Anonyme Rangliste: andere ohne Namen und ohne Kunden-ID", async () => {
    const ws = await admin().from("workout_sessions").insert({ id: randomUUID(), organization_id: orgA, client_id: rowA2, title: "T", status: "completed", started_at: new Date(Date.now() - 3_600_000).toISOString(), finished_at: new Date().toISOString() });
    expect(ws.error).toBeNull();
    const { data } = await clientA.client.rpc("challenge_leaderboard", { p_challenge: ch });
    expect(data).toHaveLength(3);
    expect(data![0]).toMatchObject({ rank: 1, label: null, value: 1, is_me: false, client_id: null });
    expect(data!.find((r: { is_me: boolean }) => r.is_me)).toMatchObject({ label: "Flash", client_id: null });
    const staff = (await ownerA.client.rpc("challenge_leaderboard", { p_challenge: ch })).data!;
    expect(staff.every((r: { client_id: string | null }) => r.client_id)).toBe(true);
    expect((await ownerB.client.rpc("challenge_leaderboard", { p_challenge: ch })).data).toEqual([]);
    expect((await clientA.client.from("challenge_participants").select("client_id")).data).toEqual([{ client_id: rowA }]);
  });
  it("Rangliste aus: Teilnehmende sehen nur den eigenen Wert", async () => {
    expect((await ownerA.client.from("challenges").update({ leaderboard: "off" }).eq("id", ch)).error).toBeNull();
    const { data } = await clientA2.client.rpc("challenge_leaderboard", { p_challenge: ch });
    expect(data).toEqual([{ rank: null, label: null, value: 1, is_me: true, client_id: null, team_id: null, hidden: false }]);
  });
  it("Eigene Kennzahl: manuelle Einträge im Zeitraum; Namen nur mit Zustimmung", async () => {
    expect((await clientA.client.from("challenge_participants").insert({ challenge_id: custom, client_id: rowA, organization_id: orgA, alias: "Flash", show_name: true })).error).toBeNull();
    expect((await clientA2.client.from("challenge_participants").insert({ challenge_id: custom, client_id: rowA2, organization_id: orgA, alias: "Turbo" })).error).toBeNull();
    expect((await clientA.client.from("challenge_entries").insert({ challenge_id: custom, client_id: rowA, organization_id: orgA, entry_date: today, value: 5 })).error).toBeNull();
    expect((await clientA.client.from("challenge_entries").insert({ challenge_id: custom, client_id: rowA, organization_id: orgA, entry_date: inDays(30), value: 5 })).error).not.toBeNull();
    expect((await clientA.client.from("challenge_entries").insert({ challenge_id: ch, client_id: rowA, organization_id: orgA, entry_date: today, value: 5 })).error).not.toBeNull();
    expect((await clientA3.client.from("challenge_entries").insert({ challenge_id: custom, client_id: rowA3, organization_id: orgA, entry_date: today, value: 5 })).error).not.toBeNull();
    const { data } = await clientA2.client.rpc("challenge_leaderboard", { p_challenge: custom });
    expect(data!.map((r: { label: string | null }) => r.label)).toEqual(["Flash", "Turbo"]);
    const other = (await clientA.client.rpc("challenge_leaderboard", { p_challenge: custom })).data!;
    expect(other.find((r: { is_me: boolean }) => !r.is_me)?.label).toBeNull();
    expect((await clientA2.client.from("challenge_entries").select("id")).data).toEqual([]);
  });
});
