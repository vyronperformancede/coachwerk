import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Dokumentenbibliothek: Rechte, Zielgruppen, Freigabezeitpunkt, Versionen, Lesebestätigung, Dateien. */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, assistA: TestUser, clientA: TestUser, clientA2: TestUser;
let orgA: string, orgB: string, clientRowA: string, clientRowA2: string, groupA: string;

beforeAll(async () => {
  [ownerA, ownerB, coachA, assistA, clientA, clientA2] = await Promise.all(["l-ownerA", "l-ownerB", "l-coachA", "l-assistA", "l-clientA", "l-clientA2"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Bibliothek A", p_slug: slug("lib-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Bibliothek B", p_slug: slug("lib-b") })).data as string;
  for (const [u, n] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: n, last_name: "Test", user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (n === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: assistA.id, role: "assistant_coach" });
  groupA = randomUUID();
  await admin().from("client_groups").insert({ id: groupA, organization_id: orgA, name: "Gruppe 1" });
  await admin().from("client_group_members").insert({ group_id: groupA, client_id: clientRowA2, organization_id: orgA });
});

const newItem = (u: TestUser, extra: Record<string, unknown> = {}, org = orgA) => {
  const id = randomUUID();
  return u.client.from("library_items").insert({ id, organization_id: org, kind: "article", title: "Schlaf-Leitfaden", body: "Text", created_by: u.id, ...extra })
    .then((r) => ({ ...r, id }));
};
const visible = async (u: TestUser, id: string) => ((await u.client.from("library_items").select("id").eq("id", id)).data ?? []).length === 1;

describe("Bibliothek", () => {
  it("nur mit library.manage anlegbar; Entwürfe nur für das Team sichtbar", async () => {
    const r = await newItem(coachA);
    expect(r.error).toBeNull();
    expect((await newItem(assistA)).error).not.toBeNull();
    expect((await newItem(clientA)).error).not.toBeNull();
    expect((await newItem(ownerB)).error).not.toBeNull();
    expect((await newItem(ownerA, { created_by: coachA.id })).error).not.toBeNull();
    expect(await visible(assistA, r.id)).toBe(true);
    expect(await visible(clientA, r.id)).toBe(false);
    expect(await visible(ownerB, r.id)).toBe(false);
    // Assistenz darf lesen, aber nicht bearbeiten
    await assistA.client.from("library_items").update({ title: "X" }).eq("id", r.id);
    expect((await admin().from("library_items").select("title").eq("id", r.id).single()).data!.title).toBe("Schlaf-Leitfaden");
  });

  it("Veröffentlichung verlangt vollständigen Inhalt", async () => {
    expect((await newItem(ownerA, { kind: "link", body: null, status: "published" })).error).not.toBeNull();
    expect((await newItem(ownerA, { kind: "link", body: null, url: "http://unsicher.example" })).error).not.toBeNull();
    expect((await newItem(ownerA, { kind: "link", body: null, url: "https://example.org/artikel", status: "published" })).error).toBeNull();
    expect((await newItem(ownerA, { kind: "file", body: null, status: "published" })).error).not.toBeNull();
  });

  it("Zielgruppen: alle Kunden, ausgewählte Kunden/Gruppen, nur Team", async () => {
    const all = await newItem(ownerA, { status: "published" });
    const team = await newItem(ownerA, { status: "published", audience: "team" });
    const sel = await newItem(ownerA, { status: "published", audience: "selected" });
    expect(await visible(clientA, all.id)).toBe(true);
    expect(await visible(clientA2, all.id)).toBe(true);
    expect(await visible(clientA, team.id)).toBe(false);
    expect(await visible(clientA, sel.id)).toBe(false);
    // Ziel nur mit Recht und innerhalb der Organisation
    expect((await assistA.client.from("library_item_targets").insert({ item_id: sel.id, organization_id: orgA, client_id: clientRowA })).error).not.toBeNull();
    expect((await ownerB.client.from("library_item_targets").insert({ item_id: sel.id, organization_id: orgB, client_id: clientRowA })).error).not.toBeNull();
    expect((await ownerA.client.from("library_item_targets").insert({ item_id: sel.id, organization_id: orgA, client_id: clientRowA })).error).toBeNull();
    expect(await visible(clientA, sel.id)).toBe(true);
    expect(await visible(clientA2, sel.id)).toBe(false);
    expect((await ownerA.client.from("library_item_targets").insert({ item_id: sel.id, organization_id: orgA, group_id: groupA })).error).toBeNull();
    expect(await visible(clientA2, sel.id)).toBe(true);
    // Kunden sehen keine Zielgruppenliste
    expect((await clientA.client.from("library_item_targets").select("id").eq("item_id", sel.id)).data).toEqual([]);
    // Archivierte Kunden sehen nichts mehr
    await admin().from("clients").update({ status: "archived" }).eq("id", clientRowA2);
    expect(await visible(clientA2, all.id)).toBe(false);
    await admin().from("clients").update({ status: "active" }).eq("id", clientRowA2);
  });

  it("zeitgesteuerte Freigabe", async () => {
    const later = await newItem(ownerA, { status: "published", available_from: new Date(Date.now() + 86_400_000).toISOString() });
    expect(await visible(clientA, later.id)).toBe(false);
    expect((await clientA.client.rpc("mark_library_read", { p_item: later.id })).error).not.toBeNull();
    await ownerA.client.from("library_items").update({ available_from: new Date(Date.now() - 1000).toISOString() }).eq("id", later.id);
    expect(await visible(clientA, later.id)).toBe(true);
  });

  it("Versionierung und erneute Lesebestätigung nach Änderung", async () => {
    const it1 = await newItem(ownerA, { status: "published", require_ack: true });
    expect((await clientA.client.rpc("mark_library_read", { p_item: it1.id, p_ack: true })).error).toBeNull();
    const read = await clientA.client.from("library_reads").select("version, acknowledged_version").eq("item_id", it1.id).single();
    expect(read.data).toEqual({ version: 1, acknowledged_version: 1 });
    // Version nicht direkt setzbar
    expect((await ownerA.client.from("library_items").update({ version: 9 }).eq("id", it1.id)).error).not.toBeNull();
    // Kunde kann keine Lesezeile manipulieren
    expect((await clientA.client.from("library_reads").update({ acknowledged_version: 5 }).eq("item_id", it1.id).select("item_id")).data ?? []).toEqual([]);
    expect((await ownerA.client.from("library_items").update({ body: "Neuer Text" }).eq("id", it1.id)).error).toBeNull();
    const item = await admin().from("library_items").select("version").eq("id", it1.id).single();
    expect(item.data!.version).toBe(2);
    const versions = await coachA.client.from("library_item_versions").select("version, body").eq("item_id", it1.id);
    expect(versions.data).toEqual([{ version: 1, body: "Text" }]);
    expect((await clientA.client.from("library_item_versions").select("id").eq("item_id", it1.id)).data).toEqual([]);
    // Metadaten-Änderung (Tags) erzeugt keine neue Version
    await ownerA.client.from("library_items").update({ tags: ["schlaf"] }).eq("id", it1.id);
    expect((await admin().from("library_items").select("version").eq("id", it1.id).single()).data!.version).toBe(2);
    // Lesestatus: Team (mit Kundenzugriff) sieht ihn, fremde Organisation nicht
    expect((await ownerA.client.from("library_reads").select("client_id").eq("item_id", it1.id)).data).toHaveLength(1);
    expect((await ownerB.client.from("library_reads").select("client_id").eq("item_id", it1.id)).data).toEqual([]);
    // Bestätigung ohne Anforderung abgelehnt
    const noAck = await newItem(ownerA, { status: "published" });
    expect((await clientA.client.rpc("mark_library_read", { p_item: noAck.id, p_ack: true })).error).not.toBeNull();
    expect((await clientA.client.rpc("mark_library_read", { p_item: noAck.id })).error).toBeNull();
  });

  it("Dateien: Upload nur mit Recht, Kunde liest nur die aktuelle Datei sichtbarer Einträge", async () => {
    const item = await newItem(coachA, { kind: "file", body: null });
    const upload = async (u: TestUser) => {
      const id = randomUUID();
      const path = `${orgA}/library/${item.id}/${id}.pdf`;
      const meta = await u.client.from("files").insert({ id, organization_id: orgA, library_item_id: item.id, uploaded_by: u.id, purpose: "document", path, mime_type: "application/pdf", size_bytes: 9 });
      if (meta.error) return { error: meta.error, id };
      const up = await u.client.storage.from("client-files").upload(path, new Blob(["%PDF-1.4\n"], { type: "application/pdf" }), { contentType: "application/pdf" });
      await u.client.from("files").update({ status: "ready" }).eq("id", id);
      return { error: up.error, id, path };
    };
    expect((await upload(assistA)).error).not.toBeNull();
    expect((await upload(clientA)).error).not.toBeNull();
    const f1 = await upload(coachA);
    expect(f1.error).toBeNull();
    // Fremde Datei kann nicht verknüpft werden
    const other = await newItem(ownerA, { kind: "file", body: null });
    expect((await ownerA.client.from("library_items").update({ file_id: f1.id }).eq("id", other.id)).error).not.toBeNull();
    expect((await coachA.client.from("library_items").update({ file_id: f1.id, status: "published" }).eq("id", item.id)).error).toBeNull();
    expect((await clientA.client.from("files").select("id").eq("id", f1.id)).data).toHaveLength(1);
    expect((await clientA.client.storage.from("client-files").createSignedUrl(f1.path!, 60)).error).toBeNull();
    expect((await ownerB.client.from("files").select("id").eq("id", f1.id)).data).toEqual([]);
    // Neue Datei → neue Version; alte Datei für Kunden nicht mehr lesbar, für Team schon
    const f2 = await upload(ownerA);
    expect((await ownerA.client.from("library_items").update({ file_id: f2.id }).eq("id", item.id)).error).toBeNull();
    expect((await admin().from("library_items").select("version").eq("id", item.id).single()).data!.version).toBe(2);
    expect((await clientA.client.from("files").select("id").eq("id", f1.id)).data).toEqual([]);
    expect((await clientA.client.from("files").select("id").eq("id", f2.id)).data).toHaveLength(1);
    expect((await coachA.client.from("files").select("id").eq("id", f1.id)).data).toHaveLength(1);
    // Zurückziehen sperrt Kundenzugriff
    await ownerA.client.from("library_items").update({ status: "archived" }).eq("id", item.id);
    expect((await clientA.client.from("files").select("id").eq("id", f2.id)).data).toEqual([]);
    // Löschen durch berechtigtes Teammitglied (auch fremder Upload)
    expect((await ownerA.client.storage.from("client-files").remove([f1.path!])).data).toHaveLength(1);
    expect((await ownerA.client.from("library_items").delete().eq("id", item.id)).error).toBeNull();
    expect((await admin().from("files").select("id").in("id", [f1.id, f2.id])).data).toEqual([]);
  });
});
