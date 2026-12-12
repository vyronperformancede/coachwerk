import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, createUser } from "./helpers";

/** Passkey-Schalter: standardmäßig aus, anonym (Anmeldeseite) und angemeldet lesbar, nicht änderbar. */
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
let before = false;

async function setFlag(enabled: boolean) {
  const { error } = await admin().from("feature_flags").update({ enabled }).eq("key", "auth.passkey");
  if (error) throw error;
}

beforeAll(async () => {
  const { data } = await admin().from("feature_flags").select("enabled").eq("key", "auth.passkey").single();
  before = Boolean(data?.enabled);
});
afterAll(() => setFlag(before));

describe("Schalter auth.passkey", () => {
  it("ist angelegt und lesbar für anon und angemeldete Nutzer", async () => {
    await setFlag(false);
    expect((await anon().rpc("passkey_login_enabled")).data).toBe(false);
    await setFlag(true);
    expect((await anon().rpc("passkey_login_enabled")).data).toBe(true);
    const u = await createUser("passkey-flag");
    expect((await u.client.rpc("passkey_login_enabled")).data).toBe(true);
  });

  it("kann von normalen Nutzern nicht umgeschaltet werden", async () => {
    await setFlag(false);
    const u = await createUser("passkey-flag-write");
    await u.client.from("feature_flags").update({ enabled: true }).eq("key", "auth.passkey");
    expect((await anon().rpc("passkey_login_enabled")).data).toBe(false);
  });
});
