import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Türkisch als dritte Sprache: Profil, Organisation, E-Mail-Ausgang, Registrierung. Nur synthetische Daten. */
let a: TestUser;

beforeAll(async () => {
  a = await createUser("locale-tr");
});

describe("Sprache Türkisch (tr)", () => {
  it("Profil kann auf tr gestellt werden, unbekannte Sprachen nicht", async () => {
    expect((await a.client.from("profiles").update({ locale: "tr" }).eq("id", a.id)).error).toBeNull();
    expect((await admin().from("profiles").select("locale").eq("id", a.id).single()).data?.locale).toBe("tr");
    expect((await a.client.from("profiles").update({ locale: "fr" }).eq("id", a.id)).error).not.toBeNull();
  });

  it("Organisation kann mit Sprache tr angelegt werden", async () => {
    const { data, error } = await a.client.rpc("create_organization", { p_name: "TR Test", p_slug: slug("tr"), p_locale: "tr" });
    expect(error).toBeNull();
    expect((await admin().from("organizations").select("locale").eq("id", data as string).single()).data?.locale).toBe("tr");
  });

  it("Registrierung übernimmt tr aus den Metadaten, Unbekanntes wird Deutsch", async () => {
    for (const [meta, expected] of [["tr", "tr"], ["en", "en"], ["xx", "de"]] as const) {
      const { data, error } = await admin().auth.admin.createUser({
        email: `locale-${randomUUID().slice(0, 8)}@test.coachwerk.invalid`, password: randomUUID(), email_confirm: true,
        user_metadata: { full_name: "Test", locale: meta },
      });
      expect(error).toBeNull();
      expect((await admin().from("profiles").select("locale").eq("id", data.user!.id).single()).data?.locale).toBe(expected);
    }
  });
});
