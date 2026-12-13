import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Geburtstag und Coaching-Jubiläum als Auslöser, Aktion „Um Erfolgsgeschichte bitten“, Geburtsdatum selbst eintragen. */
let owner: TestUser, clientUser: TestUser, otherUser: TestUser;
let org: string, clientId: string, otherId: string, tz: string;

// Zeitzone wählen, in der es gerade zwischen 8 und 24 Uhr ist (Glückwünsche erst ab 8 Uhr Ortszeit)
function pickTz() {
  for (const zone of ["Europe/Berlin", "America/Los_Angeles", "Pacific/Kiritimati", "Asia/Tokyo"]) {
    const h = Number(new Date().toLocaleString("en-GB", { timeZone: zone, hour: "2-digit", hour12: false }));
    if (h >= 8 && h <= 23) return zone;
  }
  return "Europe/Berlin";
}
const localDay = (zone: string) => new Date().toLocaleDateString("en-CA", { timeZone: zone });
const yearsAgo = (day: string, n: number) => `${Number(day.slice(0, 4)) - n}${day.slice(4)}`;

async function run() {
  await admin().rpc("enqueue_automation_runs");
  return (await admin().rpc("process_automation_runs", { p_limit: 500 })).data as { done: number; failed: number };
}

beforeAll(async () => {
  [owner, clientUser, otherUser] = await Promise.all(["bd-owner", "bd-client", "bd-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Geburtstag Org", p_slug: slug("bd") })).data as string;
  tz = pickTz();
  await admin().from("organizations").update({ timezone: tz }).eq("id", org);
  await admin().from("automation_settings").update({ quiet_hours_enabled: false }).eq("organization_id", org);
  clientId = randomUUID(); otherId = randomUUID();
  const day = localDay(tz);
  const ins = await admin().from("clients").insert([
    { id: clientId, organization_id: org, first_name: "Ida", last_name: "Test", user_id: clientUser.id, status: "active", birth_date: yearsAgo(day, 30), coaching_start: yearsAgo(day, 2) },
    { id: otherId, organization_id: org, first_name: "Ole", last_name: "Test", birth_date: null, coaching_start: null, user_id: otherUser.id, status: "active" },
  ]);
  expect(ins.error).toBeNull();
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: clientUser.id, role: "client" }, { organization_id: org, user_id: otherUser.id, role: "client" },
  ]);
});

describe("Geburtstag und Jubiläum", () => {
  it("neue Vorlagen sind angelegt, aber ausgeschaltet", async () => {
    const { data } = await owner.client.from("automations").select("trigger, enabled, actions").eq("organization_id", org).in("trigger", ["client_birthday", "coaching_anniversary"]).order("trigger");
    expect(data!.map((a) => [a.trigger, a.enabled])).toEqual([["client_birthday", false], ["coaching_anniversary", false]]);
    expect(JSON.stringify(data![1].actions)).toContain("request_testimonial");
  });

  it("Geburtstagsgruß einmal pro Jahr; Jubiläum mit Jahreszahl und Bitte um Erfolgsgeschichte", async () => {
    await owner.client.from("automations").update({ enabled: true }).eq("organization_id", org).in("trigger", ["client_birthday", "coaching_anniversary"]);
    const r = await run();
    expect(r.failed).toBe(0);
    await run();
    const { data: runs } = await admin().from("automation_runs").select("trigger, client_id, status").eq("organization_id", org);
    expect(runs!.filter((x) => x.trigger === "client_birthday")).toEqual([{ trigger: "client_birthday", client_id: clientId, status: "done" }]);
    expect(runs!.filter((x) => x.trigger === "coaching_anniversary")).toEqual([{ trigger: "coaching_anniversary", client_id: clientId, status: "done" }]);
    const { data: msgs } = await clientUser.client.from("messages").select("body").eq("organization_id", org).eq("system_key", "automation");
    expect(msgs!.some((m) => m.body.startsWith("Alles Gute zum Geburtstag, Ida!"))).toBe(true);
    expect(msgs!.some((m) => m.body.includes("heute vor 2 Jahr(en)"))).toBe(true);
    const { data: t } = await clientUser.client.from("client_testimonials").select("status").eq("client_id", clientId).single();
    expect(t).toEqual({ status: "requested" });
  });

  it("Aktion wird validiert und ist auch in eigenen Abläufen erlaubt", async () => {
    const a = (await admin().from("automations").select("id").eq("organization_id", org).eq("trigger", "client_birthday").single()).data!;
    expect((await owner.client.from("automations").update({ actions: [{ type: "notify_coach" }, { type: "request_testimonial" }] }).eq("id", a.id)).error).toBeNull();
    expect((await owner.client.from("automations").update({ actions: [{ type: "request_testimonials" }] }).eq("id", a.id)).error).not.toBeNull();
  });

  it("Kunde trägt nur seinen eigenen Geburtstag ein; Zukunft ist ungültig", async () => {
    expect((await otherUser.client.rpc("set_own_birth_date", { p_client: otherId, p_date: "1990-02-29" })).error).not.toBeNull();
    expect((await otherUser.client.rpc("set_own_birth_date", { p_client: otherId, p_date: "1992-02-29" })).error).toBeNull();
    expect((await otherUser.client.rpc("set_own_birth_date", { p_client: clientId, p_date: "1992-02-29" })).error?.message).toContain("forbidden");
    expect((await otherUser.client.rpc("set_own_birth_date", { p_client: otherId, p_date: "2999-01-01" })).error?.message).toContain("invalid_birth_date");
    expect((await admin().from("clients").select("birth_date").eq("id", otherId).single()).data).toEqual({ birth_date: "1992-02-29" });
  });
});
