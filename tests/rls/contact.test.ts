import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createSuperAdmin, createUser } from "./helpers";

const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const req = (email: string, extra: Record<string, unknown> = {}) => ({ p_name: "Synthetische Person", p_email: email, p_topic: "general", p_message: "Synthetische Testnachricht", p_consent: true, ...extra });

describe("Kontaktformular", () => {
  it("anonym einreichbar (validiert, gedrosselt), aber nicht lesbar; nur Super-Admin liest und bearbeitet", async () => {
    const email = `kontakt-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`;
    const a = anon();
    expect((await a.rpc("submit_contact_request", req(email))).error).toBeNull();
    expect((await a.rpc("submit_contact_request", req(email, { p_consent: false }))).error).not.toBeNull();
    expect((await a.rpc("submit_contact_request", req(email, { p_topic: "spam" }))).error).not.toBeNull();
    expect((await a.rpc("submit_contact_request", req("keine-adresse"))).error).not.toBeNull();
    expect((await a.from("contact_requests").select("id")).data ?? []).toEqual([]);
    expect((await a.from("contact_requests").insert({ name: "X", email, topic: "general", message: "direkt eingefügt", consent_at: new Date().toISOString() })).error).not.toBeNull();
    await a.rpc("submit_contact_request", req(email));
    await a.rpc("submit_contact_request", req(email));
    expect((await a.rpc("submit_contact_request", req(email))).error?.message).toContain("rate_limited");

    const user = await createUser("kontakt-user");
    expect((await user.client.from("contact_requests").select("id").eq("email", email)).data).toEqual([]);
    const sa = await createSuperAdmin("kontakt-admin");
    const rows = await sa.client.from("contact_requests").select("id, status").eq("email", email);
    expect(rows.data).toHaveLength(3);
    expect((await user.client.from("contact_requests").update({ status: "done" }).eq("id", rows.data![0].id).select("id")).data ?? []).toEqual([]);
    expect((await sa.client.from("contact_requests").update({ status: "done" }).eq("id", rows.data![0].id).select("status")).data).toEqual([{ status: "done" }]);
    expect((await sa.client.from("contact_requests").update({ message: "geändert" }).eq("id", rows.data![0].id)).error).not.toBeNull();
  });
});
