import { beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, type TestUser } from "./helpers";

/** Persönliche Menü-Reihenfolge: nur im eigenen Profil, nur gültige Portal-Pfade. Nur synthetische Daten. */
let a: TestUser, b: TestUser;

beforeAll(async () => {
  [a, b] = await Promise.all(["nav-a", "nav-b"].map(createUser));
});

describe("Menü-Reihenfolge (profiles.nav_order)", () => {
  it("eigene Reihenfolge speichern und zurücksetzen", async () => {
    const order = ["/app/ernaehrung", "/app", "/app/kunden/gruppen"];
    expect((await a.client.from("profiles").update({ nav_order: order }).eq("id", a.id)).error).toBeNull();
    expect((await admin().from("profiles").select("nav_order").eq("id", a.id).single()).data?.nav_order).toEqual(order);
    expect((await a.client.from("profiles").update({ nav_order: null }).eq("id", a.id)).error).toBeNull();
  });

  it("ungültige Pfade werden abgelehnt", async () => {
    for (const bad of [["/admin"], ["javascript:alert(1)"], ["/app/../x"], ["/app/a,/app/b"], ["/app", null as unknown as string], Array.from({ length: 61 }, () => "/app")]) {
      expect((await a.client.from("profiles").update({ nav_order: bad }).eq("id", a.id)).error).not.toBeNull();
    }
  });

  it("fremde Profile bleiben unverändert", async () => {
    await b.client.from("profiles").update({ nav_order: ["/app/kunden"] }).eq("id", a.id);
    expect((await admin().from("profiles").select("nav_order").eq("id", a.id).single()).data?.nav_order).toBeNull();
  });
});
