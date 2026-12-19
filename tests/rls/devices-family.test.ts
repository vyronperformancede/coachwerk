import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Runde 4 Alle: angemeldete Geräte (nur eigene, Abmelden), Hinweis-Mail-Status, Familien-Link (nur eigener Kunde, anonym lesbar). */
const url = () => process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonClient = () => createClient(url(), process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });

let email: string, password: string, uid: string;
let phone: SupabaseClient, laptop: SupabaseClient;
let stranger: TestUser, client: TestUser, coach: TestUser;
let org: string, clientRow: string;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

async function signIn() {
  const c = anonClient();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return c;
}

beforeAll(async () => {
  email = `s4-dev-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
  password = `T3st!${randomUUID()}`;
  uid = (await admin().auth.admin.createUser({ email, password, email_confirm: true })).data.user!.id;
  laptop = await signIn();
  [stranger, client, coach] = await Promise.all(["s4-stranger", "s4-client", "s4-coach"].map(createUser));
  org = (await coach.client.rpc("create_organization", { p_name: "S4", p_slug: slug("s4") })).data as string;
  clientRow = randomUUID();
  await admin().from("clients").insert({ id: clientRow, organization_id: org, first_name: "Fam", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: org, user_id: client.id, role: "client" });
});

describe("Angemeldete Geräte", () => {
  it("erfasst Geräte, markiert neue Anmeldung für die Hinweis-Mail", async () => {
    expect((await laptop.rpc("touch_device", { p_browser: "Chrome", p_os: "Windows", p_kind: "desktop" })).data).toBe(true);
    // erstes Gerät: keine Mail
    expect((await admin().from("user_devices").select("alert_state").eq("user_id", uid)).data?.map((d) => d.alert_state)).toEqual(["none"]);
    phone = await signIn();
    expect((await phone.rpc("touch_device", { p_browser: "Safari", p_os: "iOS", p_kind: "mobile" })).data).toBe(true);
    const states = (await admin().from("user_devices").select("browser, alert_state").eq("user_id", uid)).data ?? [];
    expect(states.find((d) => d.browser === "Safari")?.alert_state).toBe("pending");
    expect((await laptop.rpc("my_devices")).data).toHaveLength(2);
  });
  it("Fremde sehen keine Geräte, nur die Service-Rolle holt Hinweis-Mails", async () => {
    expect((await stranger.client.from("user_devices").select("session_id").eq("user_id", uid)).data ?? []).toHaveLength(0);
    expect((await laptop.rpc("claim_device_alerts", { p_limit: 10 })).error).not.toBeNull();
    const claimed = (await admin().rpc("claim_device_alerts", { p_limit: 200 })).data ?? [];
    expect(claimed.some((d: { user_id: string }) => d.user_id === uid)).toBe(true);
  });
  it("Abmelden: anderes Gerät ja, eigenes nicht, fremdes nicht", async () => {
    const devices = (await laptop.rpc("my_devices")).data ?? [];
    const mine = devices.find((d: { current: boolean }) => d.current)!;
    const other = devices.find((d: { current: boolean }) => !d.current)!;
    expect((await laptop.rpc("revoke_device", { p_session: mine.session_id })).error).not.toBeNull();
    expect((await stranger.client.rpc("revoke_device", { p_session: other.session_id })).data).toBe(false);
    expect((await laptop.rpc("revoke_device", { p_session: other.session_id })).data).toBe(true);
    // Handy-Sitzung ist weg: nächster Kontakt meldet false
    expect((await phone.rpc("touch_device", { p_browser: "Safari", p_os: "iOS", p_kind: "mobile" })).data).toBe(false);
    expect((await laptop.rpc("my_devices")).data).toHaveLength(1);
  });
  it("alle anderen abmelden", async () => {
    const third = await signIn();
    await third.rpc("touch_device", { p_browser: "Firefox", p_os: "Linux", p_kind: "desktop" });
    expect((await laptop.rpc("revoke_other_devices")).data).toBeGreaterThanOrEqual(1);
    expect((await third.rpc("touch_device", { p_browser: "Firefox", p_os: "Linux", p_kind: "desktop" })).data).toBe(false);
    expect((await laptop.rpc("touch_device", { p_browser: "Chrome", p_os: "Windows", p_kind: "desktop" })).data).toBe(true);
  });
});

describe("Fortschritt mit Familie teilen", () => {
  const token = `tok_${randomUUID().replace(/-/g, "")}`;
  it("nur der eigene Kunde legt Links an; Coach und Fremde sehen sie nicht", async () => {
    const args = { p_client: clientRow, p_token_hash: hash(token), p_label: "Mama", p_display_name: "Fam", p_weight: false, p_workouts: true, p_streak: true, p_activities: false, p_days: 30 };
    expect((await stranger.client.rpc("create_progress_share", { ...args, p_token_hash: hash("x".repeat(30)) })).error).not.toBeNull();
    expect((await coach.client.rpc("create_progress_share", { ...args, p_token_hash: hash("y".repeat(30)) })).error).not.toBeNull();
    expect((await client.client.rpc("create_progress_share", { ...args, p_workouts: false, p_streak: false, p_token_hash: hash("z".repeat(30)) })).error).not.toBeNull();
    expect((await client.client.rpc("create_progress_share", { ...args, p_days: 12 })).error).not.toBeNull();
    expect((await client.client.rpc("create_progress_share", args)).error).toBeNull();
    expect((await client.client.from("progress_share_links").select("id").eq("client_id", clientRow)).data).toHaveLength(1);
    expect((await coach.client.from("progress_share_links").select("id").eq("client_id", clientRow)).data ?? []).toHaveLength(0);
    expect((await client.client.from("progress_share_links").update({ show_weight: true }).eq("client_id", clientRow).select()).data ?? []).toHaveLength(0);
  });
  it("anonym lesbar nur mit dem Link, nur freigegebene Werte; nach Widerruf abgelaufen", async () => {
    const view = (await anonClient().rpc("public_progress_share", { p_token: token })).data as Record<string, unknown>;
    expect(view.state).toBe("ok");
    expect(view.name).toBe("Fam");
    expect(view.weightChange ?? null).toBeNull();
    expect(Array.isArray(view.weeks)).toBe(true);
    expect((await anonClient().rpc("public_progress_share", { p_token: `${token}x` })).data).toBeNull();
    expect((await anonClient().from("progress_share_links").select("id")).data ?? []).toHaveLength(0);
    const id = (await client.client.from("progress_share_links").select("id").eq("client_id", clientRow).single()).data!.id;
    expect((await stranger.client.rpc("revoke_progress_share", { p_id: id })).data).toBe(false);
    expect((await client.client.rpc("revoke_progress_share", { p_id: id })).data).toBe(true);
    expect(((await anonClient().rpc("public_progress_share", { p_token: token })).data as { state: string }).state).toBe("expired");
  });
});
