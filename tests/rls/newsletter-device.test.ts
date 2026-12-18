import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** R4: Monats-Newsletter (Abmeldung ohne Login) und Geräte-Wechsel per QR-Code. */
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
const sha = (v: string) => createHash("sha256").update(v).digest("hex");
let owner: TestUser, client: TestUser, other: TestUser;
const TEST_MONTH = "2001-01-01";

beforeAll(async () => {
  [owner, client, other] = await Promise.all(["nl-owner", "nl-client", "nl-other"].map(createUser));
  const org = (await owner.client.rpc("create_organization", { p_name: "Newsletter A", p_slug: slug("nl-a") })).data as string;
  await admin().from("clients").insert({ id: randomUUID(), organization_id: org, first_name: "Kim", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
});

afterAll(async () => {
  await admin().from("newsletter_issues").delete().eq("month", TEST_MONTH);
});

describe("Monats-Newsletter", () => {
  it("Coaches gehören zur Zielgruppe, Kunden eines Coaches nicht", async () => {
    expect((await owner.client.rpc("my_newsletter")).data).toEqual({ eligible: true, optOut: false });
    expect(((await client.client.rpc("my_newsletter")).data as { eligible: boolean }).eligible).toBe(false);
  });

  it("eigene Einstellung umschalten; Tabelle selbst ist nicht lesbar", async () => {
    expect((await owner.client.rpc("set_my_newsletter", { p_opt_out: true })).error).toBeNull();
    expect(((await owner.client.rpc("my_newsletter")).data as { optOut: boolean }).optOut).toBe(true);
    expect((await owner.client.from("newsletter_settings").select("token")).error).not.toBeNull();
    await owner.client.rpc("set_my_newsletter", { p_opt_out: false });
  });

  it("Abmeldung per Token ohne Login, falscher Token ändert nichts", async () => {
    const { data: row } = await admin().from("newsletter_settings").select("token").eq("user_id", owner.id).single();
    expect((await anon().rpc("newsletter_unsubscribe", { p_token: randomUUID() })).data).toBe(false);
    expect((await anon().rpc("newsletter_unsubscribe", { p_token: row!.token })).data).toBe(true);
    expect(((await owner.client.rpc("my_newsletter")).data as { optOut: boolean }).optOut).toBe(true);
    expect((await anon().rpc("newsletter_resubscribe", { p_token: row!.token })).data).toBe(true);
    expect(((await owner.client.rpc("my_newsletter")).data as { optOut: boolean }).optOut).toBe(false);
  });

  it("Ausgabe je Monat nur einmal; nur Service-Rolle darf beanspruchen", async () => {
    expect((await owner.client.rpc("claim_newsletter_issue", { p_month: TEST_MONTH, p_releases: 3 })).error).not.toBeNull();
    expect((await admin().rpc("claim_newsletter_issue", { p_month: TEST_MONTH, p_releases: 3 })).error).toBeNull();
    expect((await admin().from("newsletter_issues").select("releases").eq("month", TEST_MONTH).single()).data?.releases).toBe(3);
    expect((await admin().rpc("claim_newsletter_issue", { p_month: TEST_MONTH, p_releases: 3 })).data).toEqual([]);
    expect((await owner.client.from("newsletter_issues").select("month")).data).toEqual([]);
  });
});

describe("Geräte-Wechsel per QR-Code", () => {
  const code = `T${randomUUID().replace(/[^A-Z2-9]/gi, "").toUpperCase().replace(/[01]/g, "").slice(0, 7)}`.padEnd(8, "Z");
  const secret = "s".repeat(10) + randomUUID();
  let id: string;

  it("Anlegen und Einlösen nur über die Service-Rolle", async () => {
    expect((await anon().rpc("device_login_start", { p_code: code, p_secret_hash: sha(secret), p_agent: "Test" })).error).not.toBeNull();
    const r = await admin().rpc("device_login_start", { p_code: code, p_secret_hash: sha(secret), p_agent: "Safari · iPhone" });
    expect(r.error).toBeNull();
    id = r.data as string;
    expect((await anon().from("device_login_requests").select("id")).error).not.toBeNull();
    expect((await owner.client.from("device_login_requests").select("id")).error).not.toBeNull();
    expect((await anon().rpc("device_login_claim", { p_id: id, p_secret_hash: sha(secret) })).error).not.toBeNull();
  });

  it("vor der Bestätigung gibt es nichts abzuholen", async () => {
    expect((await admin().rpc("device_login_claim", { p_id: id, p_secret_hash: sha(secret) })).data).toEqual({ state: "pending" });
    expect((await anon().rpc("device_login_peek", { p_code: code })).error).not.toBeNull();
    expect(((await owner.client.rpc("device_login_peek", { p_code: code })).data as { agent: string; state: string })).toMatchObject({ agent: "Safari · iPhone", state: "pending" });
  });

  it("Bestätigung bindet das bestätigende Konto; falsches Geheimnis bekommt nichts; nur einmal einlösbar", async () => {
    expect((await owner.client.rpc("device_login_decide", { p_code: code, p_approve: true })).data).toBe("approved");
    expect((await other.client.rpc("device_login_decide", { p_code: code, p_approve: true })).data).toBe("expired");
    expect((await admin().rpc("device_login_claim", { p_id: id, p_secret_hash: sha("falsch") })).data).toEqual({ state: "missing" });
    const ok = (await admin().rpc("device_login_claim", { p_id: id, p_secret_hash: sha(secret) })).data as { state: string; userId: string; email: string };
    expect(ok.state).toBe("approved");
    expect(ok.userId).toBe(owner.id);
    expect((await admin().rpc("device_login_claim", { p_id: id, p_secret_hash: sha(secret) })).data).toEqual({ state: "consumed" });
  });

  it("abgelaufene Anfragen lassen sich nicht bestätigen", async () => {
    const c2 = code.slice(0, 7) + (code[7] === "Z" ? "Y" : "Z");
    const r = await admin().rpc("device_login_start", { p_code: c2, p_secret_hash: sha(secret + "2"), p_agent: "" });
    await admin().from("device_login_requests").update({ expires_at: new Date(Date.now() - 1000).toISOString() }).eq("id", r.data as string);
    expect((await owner.client.rpc("device_login_decide", { p_code: c2, p_approve: true })).data).toBe("expired");
    expect((await admin().rpc("device_login_claim", { p_id: r.data as string, p_secret_hash: sha(secret + "2") })).data).toEqual({ state: "expired" });
  });
});
