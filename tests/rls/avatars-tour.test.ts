import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Profilbilder der Kunden (Datei-Zweck avatar, set_client_avatar) und Einführungstour (profiles.tours_seen). Nur synthetische Daten. */
let owner: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser;
let org: string, orgB: string, rowA: string, rowA2: string;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");

async function avatarFile(u: TestUser, client: string, purpose = "avatar", organization = org) {
  const id = randomUUID();
  const path = `${organization}/${client}/${purpose}/${id}.png`;
  const ins = await u.client.from("files").insert({ id, organization_id: organization, client_id: client, uploaded_by: u.id, purpose, path, mime_type: "image/png", size_bytes: PNG.length });
  if (ins.error) return { id, error: ins.error };
  await u.client.storage.from("client-files").upload(path, PNG, { contentType: "image/png" });
  await u.client.from("files").update({ status: "ready" }).eq("id", id);
  return { id, error: null };
}

beforeAll(async () => {
  [owner, ownerB, clientA, clientA2] = await Promise.all(["av-owner", "av-ownerB", "av-clientA", "av-clientA2"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "Avatar A", p_slug: slug("av-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Avatar B", p_slug: slug("av-b") })).data as string;
  for (const [u, label] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: org, first_name: label, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: org, user_id: u.id, role: "client" });
    if (label === "a1") rowA = cid; else rowA2 = cid;
  }
});

describe("Profilbilder", () => {
  it("Kunde setzt eigenes Profilbild; Team sieht es, andere Kunden und fremde Organisationen nicht", async () => {
    const f = await avatarFile(clientA, rowA);
    expect(f.error).toBeNull();
    const set = await clientA.client.rpc("set_client_avatar", { p_client: rowA, p_file: f.id });
    expect(set.error).toBeNull();
    expect(set.data).toBeNull();
    expect((await admin().from("clients").select("avatar_file_id").eq("id", rowA).single()).data?.avatar_file_id).toBe(f.id);

    const path = (await admin().from("files").select("path").eq("id", f.id).single()).data!.path;
    expect((await owner.client.storage.from("client-files").createSignedUrl(path, 60)).error).toBeNull();
    expect((await clientA2.client.from("files").select("id").eq("id", f.id)).data).toEqual([]);
    expect((await clientA2.client.storage.from("client-files").createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await ownerB.client.storage.from("client-files").createSignedUrl(path, 60)).error).not.toBeNull();
  });

  it("nur eigene, fertige Profilbilder desselben Kunden lassen sich verknüpfen", async () => {
    // Datei eines anderen Kunden
    const other = await avatarFile(clientA2, rowA2);
    expect((await clientA.client.rpc("set_client_avatar", { p_client: rowA, p_file: other.id })).error).not.toBeNull();
    // Fremden Kunden ändern
    expect((await clientA.client.rpc("set_client_avatar", { p_client: rowA2, p_file: other.id })).error).not.toBeNull();
    // Fortschrittsfoto statt Profilbild
    const photo = await avatarFile(clientA, rowA, "progress_photo");
    expect((await clientA.client.rpc("set_client_avatar", { p_client: rowA, p_file: photo.id })).error).not.toBeNull();
    // Team darf auch per direktem Update nur passende Dateien setzen
    expect((await owner.client.from("clients").update({ avatar_file_id: photo.id }).eq("id", rowA)).error).not.toBeNull();
    // Fremde Organisation hat keinen Zugriff
    expect((await ownerB.client.rpc("set_client_avatar", { p_client: rowA, p_file: null as unknown as string })).error).not.toBeNull();
  });

  it("Team ersetzt das Bild; das alte (vom Kunden hochgeladene) darf es danach entfernen, das aktive nicht", async () => {
    const before = (await admin().from("clients").select("avatar_file_id").eq("id", rowA).single()).data!.avatar_file_id as string;
    const f = await avatarFile(owner, rowA);
    expect(f.error).toBeNull();
    // Aktives Bild kann (noch) nicht gelöscht werden
    expect((await owner.client.from("files").delete().eq("id", before).select("id")).data).toEqual([]);
    const set = await owner.client.rpc("set_client_avatar", { p_client: rowA, p_file: f.id });
    expect(set.error).toBeNull();
    expect(set.data).toBe(before);
    const path = (await admin().from("files").select("path").eq("id", before).single()).data!.path;
    expect((await owner.client.storage.from("client-files").remove([path])).data?.length).toBe(1);
    expect((await owner.client.from("files").delete().eq("id", before).select("id")).data?.length).toBe(1);
    // Anderer Kunde kann fremde Profilbilder nicht löschen
    expect((await clientA2.client.from("files").delete().eq("id", f.id).select("id")).data).toEqual([]);
  });

  it("Kunde entfernt sein Profilbild", async () => {
    const res = await clientA.client.rpc("set_client_avatar", { p_client: rowA, p_file: null as unknown as string });
    expect(res.error).toBeNull();
    expect(res.data).not.toBeNull();
    expect((await admin().from("clients").select("avatar_file_id").eq("id", rowA).single()).data?.avatar_file_id).toBeNull();
    expect((await clientA.client.from("files").delete().eq("id", res.data as string).select("id")).data?.length).toBe(1);
  });

  it("Profilbild in fremder Organisation anlegen ist nicht möglich", async () => {
    const f = await avatarFile(ownerB, rowA, "avatar", orgB);
    expect(f.error).not.toBeNull();
  });
});

describe("Einführungstour", () => {
  it("neue Konten haben keine Tour gesehen; eigene Einträge nur mit gültigen Werten", async () => {
    expect((await admin().from("profiles").select("tours_seen").eq("id", clientA.id).single()).data?.tours_seen).toEqual([]);
    expect((await clientA.client.from("profiles").update({ tours_seen: ["client"] }).eq("id", clientA.id)).error).toBeNull();
    expect((await clientA.client.from("profiles").update({ tours_seen: ["hack"] }).eq("id", clientA.id)).error).not.toBeNull();
    await clientA2.client.from("profiles").update({ tours_seen: ["coach"] }).eq("id", clientA.id);
    expect((await admin().from("profiles").select("tours_seen").eq("id", clientA.id).single()).data?.tours_seen).toEqual(["client"]);
  });
});
