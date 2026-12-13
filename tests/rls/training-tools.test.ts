import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Eigene Übungsvideos (privater Bucket) und Übungsalternativen je Organisation. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, assistantA: TestUser;
let orgA: string, orgB: string, libA: string, libB: string, customB: string, mediaId: string, path: string;
// Minimaler MP4-Kopf ("ftyp"), reicht für Speicher und Typprüfung
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(52)]);

beforeAll(async () => {
  [ownerA, ownerB, clientA, assistantA] = await Promise.all(["tt-ownerA", "tt-ownerB", "tt-clientA", "tt-asstA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Tools A", p_slug: slug("tt-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Tools B", p_slug: slug("tt-b") })).data as string;
  await admin().from("clients").insert({ id: randomUUID(), organization_id: orgA, first_name: "K", user_id: clientA.id, status: "active" });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: clientA.id, role: "client" });
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: assistantA.id, role: "assistant_coach" });
  // Videospeicher großzügig, damit nur die Rechte geprüft werden
  for (const org of [orgA, orgB]) await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, video_storage_mb: 100 });
  const lib = (await admin().from("exercises").select("id").is("organization_id", null).limit(2)).data!;
  [libA, libB] = [lib[0].id, lib[1].id];
  customB = randomUUID();
  await admin().from("exercises").insert({ id: customB, organization_id: orgB, source: "custom", name_de: "Geheimübung B", primary_muscle: "chest", equipment: "barbell" });
});

describe("Eigene Übungsvideos", () => {
  it("Coach lädt ein Video zu einer Bibliotheksübung hoch (pending → ready)", async () => {
    mediaId = randomUUID();
    path = `${orgA}/${libA}/${mediaId}.mp4`;
    const ins = await ownerA.client.from("exercise_media").insert({
      id: mediaId, exercise_id: libA, organization_id: orgA, kind: "video", storage_path: path, mime_type: "video/mp4", size_bytes: MP4.length,
    });
    expect(ins.error).toBeNull();
    expect((await ownerA.client.storage.from("exercise-videos").upload(path, MP4, { contentType: "video/mp4" })).error).toBeNull();
    // Kunde sieht den noch nicht geprüften Upload nicht
    expect((await clientA.client.from("exercise_media").select("id").eq("id", mediaId)).data).toEqual([]);
    expect((await ownerA.client.from("exercise_media").update({ status: "ready" }).eq("id", mediaId)).error).toBeNull();
  });

  it("Kunden der Organisation sehen und laden es, fremde Organisationen nicht", async () => {
    expect((await clientA.client.from("exercise_media").select("id").eq("id", mediaId)).data).toHaveLength(1);
    expect((await clientA.client.storage.from("exercise-videos").createSignedUrl(path, 60)).error).toBeNull();
    expect((await ownerB.client.from("exercise_media").select("id").eq("id", mediaId)).data).toEqual([]);
    expect((await ownerB.client.storage.from("exercise-videos").createSignedUrl(path, 60)).error).not.toBeNull();
  });

  it("Kunden, Assistenz ohne Recht und fremde Übungen: kein Upload", async () => {
    const mk = (exercise: string, org: string) => {
      const id = randomUUID();
      return { id, exercise_id: exercise, organization_id: org, kind: "video", storage_path: `${org}/${exercise}/${id}.mp4`, mime_type: "video/mp4", size_bytes: 100 };
    };
    expect((await clientA.client.from("exercise_media").insert(mk(libA, orgA))).error).not.toBeNull();
    expect((await assistantA.client.from("exercise_media").insert(mk(libA, orgA))).error).not.toBeNull();
    expect((await ownerA.client.from("exercise_media").insert(mk(customB, orgA))).error).not.toBeNull();
    // Pfad muss zur Übung passen
    const wrong = { ...mk(libA, orgA), storage_path: `${orgA}/${libB}/${randomUUID()}.mp4` };
    expect((await ownerA.client.from("exercise_media").insert(wrong)).error).not.toBeNull();
    // Direkt in den Bucket ohne passende Zeile: abgelehnt
    expect((await ownerA.client.storage.from("exercise-videos").upload(`${orgA}/${libA}/${randomUUID()}.mp4`, MP4, { contentType: "video/mp4" })).error).not.toBeNull();
  });

  it("Pfad und Größe sind nach dem Anlegen geschützt, ready bleibt ready", async () => {
    expect((await ownerA.client.from("exercise_media").update({ size_bytes: 1 }).eq("id", mediaId)).error).not.toBeNull();
    expect((await ownerA.client.from("exercise_media").update({ storage_path: `${orgA}/${libA}/x.mp4` }).eq("id", mediaId)).error).not.toBeNull();
    expect((await ownerA.client.from("exercise_media").update({ status: "pending" }).eq("id", mediaId)).error).not.toBeNull();
  });

  it("Videospeicher des Tarifs wird eingehalten (inkl. Übungsvideos)", async () => {
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: orgB, video_storage_mb: 0 });
    const id = randomUUID();
    const res = await ownerB.client.from("exercise_media").insert({
      id, exercise_id: libA, organization_id: orgB, kind: "video", storage_path: `${orgB}/${libA}/${id}.mp4`, mime_type: "video/mp4", size_bytes: 1000,
    });
    expect(res.error?.message).toContain("plan_limit_video");
    // Gesamtspeicher gilt zusätzlich
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: orgB, video_storage_mb: 100, storage_mb: 0 });
    const res2 = await ownerB.client.from("exercise_media").insert({
      id, exercise_id: libA, organization_id: orgB, kind: "video", storage_path: `${orgB}/${libA}/${id}.mp4`, mime_type: "video/mp4", size_bytes: 1000,
    });
    expect(res2.error?.message).toContain("plan_limit_storage");
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: orgB, video_storage_mb: 100, storage_mb: null });
  });

  it("Systemjob räumt nur alte, nie fertiggestellte Uploads auf", async () => {
    const id = randomUUID();
    const p = `${orgA}/${libB}/${id}.mp4`;
    await ownerA.client.from("exercise_media").insert({ id, exercise_id: libB, organization_id: orgA, kind: "video", storage_path: p, mime_type: "video/mp4", size_bytes: 10 });
    expect((await ownerA.client.rpc("claim_stale_exercise_videos", { p_limit: 10 })).error).not.toBeNull();
    await admin().from("exercise_media").update({ created_at: new Date(Date.now() - 2 * 86400_000).toISOString() }).eq("id", id);
    const { data } = await admin().rpc("claim_stale_exercise_videos", { p_limit: 100 });
    const paths = (data ?? []).map((r: { path: string }) => r.path);
    expect(paths).toContain(p);
    expect(paths).not.toContain(path);
  });

  it("Coach löscht Video samt Speicherobjekt", async () => {
    expect((await ownerA.client.storage.from("exercise-videos").remove([path])).error).toBeNull();
    expect((await ownerA.client.from("exercise_media").delete().eq("id", mediaId).select("id")).data).toHaveLength(1);
  });
});

describe("Übungsalternativen", () => {
  it("jede Organisation pflegt eigene Paare, auch für dieselben Bibliotheksübungen", async () => {
    expect((await ownerA.client.from("exercise_alternatives").insert({ exercise_id: libA, alternative_id: libB, organization_id: orgA })).error).toBeNull();
    expect((await ownerB.client.from("exercise_alternatives").insert({ exercise_id: libA, alternative_id: libB, organization_id: orgB })).error).toBeNull();
    // Doppelt in derselben Organisation: abgelehnt
    expect((await ownerA.client.from("exercise_alternatives").insert({ exercise_id: libA, alternative_id: libB, organization_id: orgA })).error?.code).toBe("23505");
  });

  it("Kunden sehen nur Paare ihrer Organisation und dürfen keine anlegen", async () => {
    const rows = (await clientA.client.from("exercise_alternatives").select("organization_id").eq("exercise_id", libA)).data;
    expect(rows).toEqual([{ organization_id: orgA }]);
    expect((await clientA.client.from("exercise_alternatives").insert({ exercise_id: libB, alternative_id: libA, organization_id: orgA })).error).not.toBeNull();
  });

  it("fremde eigene Übungen lassen sich nicht verknüpfen", async () => {
    expect((await ownerA.client.from("exercise_alternatives").insert({ exercise_id: libA, alternative_id: customB, organization_id: orgA })).error).not.toBeNull();
    expect((await ownerB.client.from("exercise_alternatives").insert({ exercise_id: libA, alternative_id: customB, organization_id: orgB })).error).toBeNull();
  });
});
