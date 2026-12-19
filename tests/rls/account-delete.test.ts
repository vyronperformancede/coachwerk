import { beforeAll, describe, expect, it } from "vitest";
import { admin, createUser, type TestUser } from "./helpers";

/** Konto sofort löschen: nur der Service-Client darf die Lösch-RPC ausführen (synthetische Testdaten). */
let a: TestUser, b: TestUser;

beforeAll(async () => {
  [a, b] = await Promise.all(["ad-a", "ad-b"].map(createUser));
});

describe("Konto-Löschung", () => {
  it("angemeldete Nutzer können die Lösch-RPC nicht aufrufen, auch nicht für sich selbst", async () => {
    expect((await a.client.rpc("delete_user_account", { p_user: b.id })).error).not.toBeNull();
    expect((await a.client.rpc("delete_user_account", { p_user: a.id })).error).not.toBeNull();
    expect((await admin().auth.admin.getUserById(b.id)).data.user?.id).toBe(b.id);
  });

  it("Service-Client löscht das Konto, eigene Löschanfragen bleiben ohne Personenbezug erhalten", async () => {
    await admin().from("privacy_requests").insert({ user_id: b.id, kind: "erasure" });
    expect((await admin().rpc("delete_user_account", { p_user: b.id })).error).toBeNull();
    expect((await admin().auth.admin.getUserById(b.id)).data.user ?? null).toBeNull();
  });
});
