import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Mahlzeitenfotos im Ernährungstagebuch: Sichtbarkeit, Kommentare, Schutz von Datei und Spalten. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, assistantA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string, photoId: string;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==", "base64");
const today = new Date().toISOString().slice(0, 10);

async function file(u: TestUser, client: string, purpose = "meal_photo") {
  const id = randomUUID();
  const path = `${orgA}/${client}/${purpose}/${id}.png`;
  await u.client.from("files").insert({ id, organization_id: orgA, client_id: client, uploaded_by: u.id, purpose, path, mime_type: "image/png", size_bytes: PNG.length });
  await u.client.storage.from("client-files").upload(path, PNG, { contentType: "image/png" });
  await u.client.from("files").update({ status: "ready" }).eq("id", id);
  return id;
}

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, assistantA] = await Promise.all(["mp-ownerA", "mp-ownerB", "mp-clientA", "mp-clientA2", "mp-coachA", "mp-asstA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Mahlzeit A", p_slug: slug("mp-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Mahlzeit B", p_slug: slug("mp-b") });
  for (const [u, key] of [[clientA, "a1"], [clientA2, "a2"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: key, user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (key === "a1") clientRowA = cid; else clientRowA2 = cid;
  }
  for (const [u, role] of [[coachA, "coach"], [assistantA, "assistant_coach"]] as const) {
    const m = await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role }).select("id").single();
    await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: m.data!.id });
  }
});

describe("Mahlzeitenfotos", () => {
  it("Kunde legt Foto nur mit eigener Mahlzeitenfoto-Datei an", async () => {
    const fileId = await file(clientA, clientRowA);
    photoId = randomUUID();
    const ok = await clientA.client.from("meal_photos").insert({ id: photoId, organization_id: orgA, client_id: clientRowA, file_id: fileId, log_date: today, slot: "lunch", note: "Mittag" });
    expect(ok.error).toBeNull();
    // Fortschrittsbild als Mahlzeitenfoto, fremde Datei oder Foto für andere Kunden: abgelehnt
    const progress = await file(clientA, clientRowA, "progress_photo");
    expect((await clientA.client.from("meal_photos").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, file_id: progress, log_date: today })).error).not.toBeNull();
    const foreign = await file(clientA2, clientRowA2);
    expect((await clientA.client.from("meal_photos").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA2, file_id: foreign, log_date: today })).error).not.toBeNull();
    expect((await coachA.client.from("meal_photos").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, file_id: fileId, log_date: today })).error).not.toBeNull();
  });

  it("nur Kunde und betreuendes Team sehen das Foto", async () => {
    for (const u of [clientA, coachA, assistantA]) expect((await u.client.from("meal_photos").select("id").eq("id", photoId)).data).toHaveLength(1);
    for (const u of [clientA2, ownerB]) expect((await u.client.from("meal_photos").select("id").eq("id", photoId)).data).toEqual([]);
  });

  it("Kunde ändert Notiz, aber nicht den Kommentar-Zeitpunkt", async () => {
    expect((await clientA.client.from("meal_photos").update({ note: "neu", slot: "dinner" }).eq("id", photoId)).error).toBeNull();
    expect((await clientA.client.from("meal_photos").update({ coach_commented_at: new Date().toISOString() }).eq("id", photoId)).error).not.toBeNull();
    const coachEdit = await coachA.client.from("meal_photos").update({ note: "x" }).eq("id", photoId).select("id");
    expect(coachEdit.data ?? []).toEqual([]);
  });

  it("Coach mit Ernährungsrecht kommentiert, Kunde antwortet; Assistenz ohne Recht und Fremde nicht", async () => {
    const base = { photo_id: photoId, organization_id: orgA, client_id: clientRowA };
    expect((await coachA.client.from("meal_photo_comments").insert({ ...base, body: "Sieht gut aus" })).error).toBeNull();
    expect((await clientA.client.from("meal_photo_comments").insert({ ...base, body: "Danke" })).error).toBeNull();
    expect((await assistantA.client.from("meal_photo_comments").insert({ ...base, body: "nein" })).error).not.toBeNull();
    expect((await clientA2.client.from("meal_photo_comments").insert({ ...base, body: "nein" })).error).not.toBeNull();
    const rows = (await clientA.client.from("meal_photo_comments").select("is_staff, body").eq("photo_id", photoId).order("created_at")).data;
    expect(rows).toEqual([{ is_staff: true, body: "Sieht gut aus" }, { is_staff: false, body: "Danke" }]);
    const photo = (await clientA.client.from("meal_photos").select("coach_commented_at").eq("id", photoId).single()).data;
    expect(photo?.coach_commented_at).not.toBeNull();
    // Benachrichtigungen ohne Inhalte
    const n = (await clientA.client.from("notifications").select("type_key, params").eq("type_key", "client.meal_photo_comment")).data;
    expect(n?.[0]?.params).toEqual({});
    expect((await coachA.client.from("notifications").select("type_key").eq("type_key", "coach.meal_photo")).data).toHaveLength(1);
  });

  it("Coach kann das Foto nicht löschen; Kunde löscht es samt Kommentaren", async () => {
    expect((await coachA.client.from("meal_photos").delete().eq("id", photoId).select("id")).data ?? []).toEqual([]);
    const { data } = await clientA.client.from("meal_photos").select("file_id").eq("id", photoId).single();
    const f = (await clientA.client.from("files").select("path").eq("id", data!.file_id).single()).data!;
    await clientA.client.storage.from("client-files").remove([f.path]);
    expect((await clientA.client.from("files").delete().eq("id", data!.file_id)).error).toBeNull();
    expect((await clientA.client.from("meal_photos").select("id").eq("id", photoId)).data).toEqual([]);
    expect((await clientA.client.from("meal_photo_comments").select("id").eq("photo_id", photoId)).data).toEqual([]);
  });
});
