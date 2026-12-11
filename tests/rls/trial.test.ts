import { describe, expect, it } from "vitest";
import { admin, createUser, slug } from "./helpers";

/** Testphase für neue Organisationen: 7 Tage im Tarif Business (Stand 11.12.2026). */
describe("Testphase bei Registrierung", () => {
  it("neue Organisation startet mit 7 Tagen Business-Testphase", async () => {
    const owner = await createUser("trial-owner");
    const org = (await owner.client.rpc("create_organization", { p_name: "Testphase", p_slug: slug("trial") })).data as string;
    const { data } = await admin().from("subscriptions").select("status, trial_end, subscription_plans(key)").eq("organization_id", org).single();
    expect(data?.status).toBe("trialing");
    expect((data?.subscription_plans as unknown as { key: string }).key).toBe("business");
    const days = (new Date(data!.trial_end!).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
  });

  it("Neuregistrierungen willigen in die aktuelle AGB-Fassung ein", async () => {
    const { data } = await admin().from("consent_documents").select("version").is("organization_id", null).eq("kind", "terms").order("version", { ascending: false }).limit(1).single();
    expect(data?.version).toBe(3);
  });
});
