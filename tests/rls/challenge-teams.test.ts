import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Team-Challenges: Teams, neue Kennzahlen, Opt-out aus der Rangliste, Team-Rangliste, Rechte. */
let owner: TestUser, staff: TestUser, ownerB: TestUser, a: TestUser, b: TestUser, c: TestUser, outsider: TestUser;
let org: string, orgB: string, rowA: string, rowB: string, rowC: string, rowOut: string;
const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
type Row = { rank: number | null; label: string | null; value: number; is_me: boolean; client_id: string | null; team_id: string | null; hidden: boolean };
type TeamRow = { rank: number; team_id: string; name: string; color: string; members: number; value: number; is_mine: boolean };

beforeAll(async () => {
  [owner, staff, ownerB, a, b, c, outsider] = await Promise.all(["ct-owner", "ct-staff", "ct-ownerB", "ct-a", "ct-b", "ct-c", "ct-out"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "CT A", p_slug: slug("ct-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "CT B", p_slug: slug("ct-b") })).data as string;
  rowA = randomUUID(); rowB = randomUUID(); rowC = randomUUID(); rowOut = randomUUID();
  expect((await admin().from("clients").insert([
    { id: rowA, organization_id: org, first_name: "Anna", last_name: "A", user_id: a.id, status: "active" },
    { id: rowB, organization_id: org, first_name: "Ben", last_name: "B", user_id: b.id, status: "active" },
    { id: rowC, organization_id: org, first_name: "Cem", last_name: "C", user_id: c.id, status: "active" },
    { id: rowOut, organization_id: orgB, first_name: "Out", last_name: "X", user_id: outsider.id, status: "active" },
  ])).error).toBeNull();
  expect((await admin().from("organization_members").insert([
    { organization_id: org, user_id: a.id, role: "client" }, { organization_id: org, user_id: b.id, role: "client" },
    { organization_id: org, user_id: c.id, role: "client" }, { organization_id: org, user_id: staff.id, role: "staff" },
    { organization_id: orgB, user_id: outsider.id, role: "client" },
  ])).error).toBeNull();
  // Aktivitätsdaten: A läuft 5 + 7,5 km an zwei Tagen hintereinander, B fährt 20 km Rad, C trainiert an 3 Tagen am Stück
  const act = (client: string, type: string, km: number, on: string) => ({
    id: randomUUID(), organization_id: org, client_id: client, activity_type: type, status: "completed", performed_on: on, duration_min: 30, distance_km: km,
  });
  expect((await admin().from("activities").insert([
    act(rowA, "running", 5, day(-2)), act(rowA, "treadmill", 7.5, day(-1)), act(rowB, "cycling", 20, day(-1)),
    act(rowC, "walking", 1, day(-3)), act(rowC, "walking", 1, day(-2)), act(rowC, "walking", 1, day(-1)), act(rowC, "walking", 1, day(-6)),
  ])).error).toBeNull();
});

describe("Team-Challenges", () => {
  let ch: string, coachCh: string, teamGold: string, teamBlue: string, foreignTeam: string;

  it("Neue Kennzahlen werden angenommen und automatisch berechnet", async () => {
    const ids = { distance_km: randomUUID(), running_km: randomUUID(), active_days: randomUUID(), streak_days: randomUUID() };
    expect((await owner.client.from("challenges").insert(Object.entries(ids).map(([metric, id]) => ({
      id, organization_id: org, title: metric, metric, starts_on: day(-10), ends_on: day(10), status: "active", leaderboard: "anonymous",
    })))).error).toBeNull();
    for (const id of Object.values(ids)) {
      for (const [u, row] of [[a, rowA], [b, rowB], [c, rowC]] as const) {
        expect((await u.client.from("challenge_participants").insert({ challenge_id: id, client_id: row, organization_id: org, alias: `P${row.slice(0, 4)}` })).error).toBeNull();
      }
    }
    const val = async (id: string) => {
      const rows = (await owner.client.rpc("challenge_leaderboard", { p_challenge: id })).data as Row[];
      return Object.fromEntries(rows.map((r) => [r.client_id, Number(r.value)]));
    };
    expect(await val(ids.distance_km)).toEqual({ [rowA]: 12.5, [rowB]: 20, [rowC]: 4 });
    expect(await val(ids.running_km)).toEqual({ [rowA]: 12.5, [rowB]: 0, [rowC]: 0 });
    expect(await val(ids.active_days)).toEqual({ [rowA]: 2, [rowB]: 1, [rowC]: 4 });
    expect(await val(ids.streak_days)).toEqual({ [rowA]: 2, [rowB]: 1, [rowC]: 3 });
  });

  it("Nur das Team legt Teams an; höchstens 12; fremde Organisationen sehen nichts", async () => {
    ch = randomUUID(); coachCh = randomUUID();
    expect((await owner.client.from("challenges").insert([
      { id: ch, organization_id: org, title: "Team-Schritte", metric: "distance_km", starts_on: day(-10), ends_on: day(10), status: "active", leaderboard: "anonymous", team_mode: "choose", team_scoring: "sum" },
      { id: coachCh, organization_id: org, title: "Zuteilung", metric: "workouts", starts_on: day(-10), ends_on: day(10), status: "active", leaderboard: "names", team_mode: "coach", team_scoring: "avg" },
    ])).error).toBeNull();
    teamGold = randomUUID(); teamBlue = randomUUID(); foreignTeam = randomUUID();
    expect((await a.client.from("challenge_teams").insert({ challenge_id: ch, organization_id: org, name: "Hack" })).error).not.toBeNull();
    expect((await owner.client.from("challenge_teams").insert([
      { id: teamGold, challenge_id: ch, organization_id: org, name: "Gold", color: "gold" },
      { id: teamBlue, challenge_id: ch, organization_id: org, name: "Blau", color: "blue" },
      { id: foreignTeam, challenge_id: coachCh, organization_id: org, name: "Rot", color: "red" },
    ])).error).toBeNull();
    expect((await owner.client.from("challenge_teams").insert({ challenge_id: ch, organization_id: org, name: "Gold" })).error).not.toBeNull();
    expect((await owner.client.from("challenge_teams").insert({ challenge_id: ch, organization_id: org, name: "X", color: "neon" })).error).not.toBeNull();
    // organization_id wird aus der Challenge übernommen, nicht aus der Eingabe
    const spoof = randomUUID();
    expect((await owner.client.from("challenge_teams").insert({ id: spoof, challenge_id: coachCh, organization_id: orgB, name: "Spoof" })).error).toBeNull();
    expect((await admin().from("challenge_teams").select("organization_id").eq("id", spoof).single()).data?.organization_id).toBe(org);
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ challenge_id: coachCh, organization_id: org, name: `T${n}-${i}` }));
    expect((await owner.client.from("challenge_teams").insert(many(11))).error).not.toBeNull(); // 2 + 11 > 12 in einer Anweisung
    expect((await owner.client.from("challenge_teams").insert(many(10))).error).toBeNull();
    expect((await owner.client.from("challenge_teams").insert({ challenge_id: coachCh, organization_id: org, name: "T13" })).error).not.toBeNull();
    expect((await a.client.from("challenge_teams").select("name").eq("challenge_id", ch).order("name")).data).toEqual([{ name: "Blau" }, { name: "Gold" }]);
    expect((await outsider.client.from("challenge_teams").select("id")).data).toEqual([]);
    expect((await ownerB.client.from("challenge_teams").select("id")).data).toEqual([]);
  });

  it("Team wählen: nur Teams dieser Challenge; bei Zuteilung wählt der Kunde nicht selbst", async () => {
    expect((await a.client.from("challenge_participants").insert({ challenge_id: ch, client_id: rowA, organization_id: org, alias: "Anna", team_id: foreignTeam })).error).not.toBeNull();
    expect((await a.client.from("challenge_participants").insert({ challenge_id: ch, client_id: rowA, organization_id: org, alias: "Anna", team_id: teamGold })).error).toBeNull();
    expect((await b.client.from("challenge_participants").insert({ challenge_id: ch, client_id: rowB, organization_id: org, alias: "Ben", team_id: teamBlue })).error).toBeNull();
    expect((await c.client.from("challenge_participants").insert({ challenge_id: ch, client_id: rowC, organization_id: org, alias: "Cem", team_id: teamBlue, hidden: true })).error).toBeNull();
    // Wechsel des eigenen Teams erlaubt
    expect((await a.client.from("challenge_participants").update({ team_id: teamBlue }).eq("challenge_id", ch).eq("client_id", rowA)).error).toBeNull();
    expect((await a.client.from("challenge_participants").update({ team_id: teamGold }).eq("challenge_id", ch).eq("client_id", rowA)).error).toBeNull();

    expect((await a.client.from("challenge_participants").insert({ challenge_id: coachCh, client_id: rowA, organization_id: org, alias: "Anna", team_id: foreignTeam })).error).not.toBeNull();
    expect((await a.client.from("challenge_participants").insert({ challenge_id: coachCh, client_id: rowA, organization_id: org, alias: "Anna" })).error).toBeNull();
    expect((await a.client.from("challenge_participants").update({ team_id: foreignTeam }).eq("challenge_id", coachCh).eq("client_id", rowA)).error).not.toBeNull();
  });

  it("Team teilt zu, darf aber nichts anderes an der Teilnahme ändern", async () => {
    // Mitarbeitende ohne clients.manage ändern nichts
    expect((await staff.client.from("challenge_participants").update({ team_id: foreignTeam }).eq("challenge_id", coachCh).eq("client_id", rowA).select("client_id")).data ?? []).toEqual([]);
    const upd = await owner.client.from("challenge_participants").update({ team_id: foreignTeam }).eq("challenge_id", coachCh).eq("client_id", rowA).select("team_id");
    expect(upd.error).toBeNull();
    expect(upd.data).toEqual([{ team_id: foreignTeam }]);
    expect((await owner.client.from("challenge_participants").update({ alias: "Umbenannt" }).eq("challenge_id", coachCh).eq("client_id", rowA)).error).not.toBeNull();
    expect((await owner.client.from("challenge_participants").update({ hidden: true }).eq("challenge_id", coachCh).eq("client_id", rowA)).error).not.toBeNull();
    expect((await owner.client.from("challenge_participants").update({ team_id: teamGold }).eq("challenge_id", coachCh).eq("client_id", rowA)).error).not.toBeNull();
    // Kunde kann Alias weiter selbst ändern, ohne das Team zu verlieren
    expect((await a.client.from("challenge_participants").update({ alias: "Anni" }).eq("challenge_id", coachCh).eq("client_id", rowA)).error).toBeNull();
    expect((await admin().from("challenge_participants").select("team_id, alias").eq("challenge_id", coachCh).eq("client_id", rowA).single()).data)
      .toEqual({ team_id: foreignTeam, alias: "Anni" });
    expect((await ownerB.client.from("challenge_participants").update({ team_id: null }).eq("challenge_id", coachCh).select("client_id")).data).toEqual([]);
  });

  it("Ausgeblendete Teilnehmende erscheinen für andere nicht; das Team sieht sie markiert", async () => {
    const forA = (await a.client.rpc("challenge_leaderboard", { p_challenge: ch })).data as Row[];
    expect(forA).toHaveLength(2);
    expect(forA.map((r) => [r.rank, Number(r.value), r.is_me])).toEqual([[1, 20, false], [2, 12.5, true]]);
    expect(forA.every((r) => r.client_id === null)).toBe(true);
    const forC = (await c.client.rpc("challenge_leaderboard", { p_challenge: ch })).data as Row[];
    expect(forC).toHaveLength(3);
    expect(forC.find((r) => r.is_me)).toMatchObject({ rank: 3, hidden: true, label: "Cem" });
    const forStaff = (await owner.client.rpc("challenge_leaderboard", { p_challenge: ch })).data as Row[];
    expect(forStaff.find((r) => r.client_id === rowC)).toMatchObject({ hidden: true, team_id: teamBlue });
  });

  it("Team-Rangliste: Summe oder Durchschnitt; nur für Teilnehmende und das Team", async () => {
    let board = (await a.client.rpc("challenge_team_board", { p_challenge: ch })).data as TeamRow[];
    expect(board.map((r) => [r.rank, r.name, r.members, Number(r.value), r.is_mine])).toEqual([[1, "Blau", 2, 24, false], [2, "Gold", 1, 12.5, true]]);
    expect((await owner.client.from("challenges").update({ team_scoring: "avg" }).eq("id", ch)).error).toBeNull();
    board = (await owner.client.rpc("challenge_team_board", { p_challenge: ch })).data as TeamRow[];
    expect(board.map((r) => [r.name, Number(r.value)])).toEqual([["Gold", 12.5], ["Blau", 12]]);
    expect((await outsider.client.rpc("challenge_team_board", { p_challenge: ch })).data).toEqual([]);
    expect((await ownerB.client.rpc("challenge_team_board", { p_challenge: ch })).data).toEqual([]);
    // Rangliste aus: Kunden sehen keine Team-Rangliste, das Team schon
    expect((await owner.client.from("challenges").update({ leaderboard: "off" }).eq("id", ch)).error).toBeNull();
    expect((await a.client.rpc("challenge_team_board", { p_challenge: ch })).data).toEqual([]);
    expect(((await owner.client.rpc("challenge_team_board", { p_challenge: ch })).data as TeamRow[]).length).toBe(2);
  });

  it("Teams aus: Team-Rangliste leer, neue Zuordnungen werden ignoriert; gelöschtes Team setzt Mitglieder zurück", async () => {
    expect((await owner.client.from("challenge_teams").delete().eq("id", teamBlue)).error).toBeNull();
    expect((await admin().from("challenge_participants").select("team_id").eq("challenge_id", ch).eq("client_id", rowB).single()).data?.team_id).toBeNull();
    expect((await owner.client.from("challenges").update({ team_mode: "off" }).eq("id", ch)).error).toBeNull();
    expect((await owner.client.rpc("challenge_team_board", { p_challenge: ch })).data).toEqual([]);
    expect((await a.client.from("challenge_participants").update({ team_id: teamGold, alias: "Anna2" }).eq("challenge_id", ch).eq("client_id", rowA)).error).toBeNull();
    expect((await admin().from("challenge_participants").select("team_id").eq("challenge_id", ch).eq("client_id", rowA).single()).data?.team_id).toBeNull();
  });
});
