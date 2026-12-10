import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 3: Videoanalyse und Bildschirmaufnahmen – Freigaben, Dateizugriff, Mandantentrennung. */
let ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, staffA: TestUser, ownerA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string;

async function file(uploader: string, clientId: string, purpose: "video_analysis" | "screen_recording", mime = "video/mp4") {
  const id = randomUUID();
  const ext = mime.startsWith("audio") ? "webm" : "mp4";
  const { error } = await admin().from("files").insert({
    id, organization_id: orgA, client_id: clientId, uploaded_by: uploader, purpose, path: `${orgA}/${clientId}/${purpose}/${id}.${ext}`,
    mime_type: mime, size_bytes: 1000, status: "ready",
  });
  if (error) throw error;
  return id;
}

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, staffA] = await Promise.all(["p3-ownerA", "p3-ownerB", "p3-clientA", "p3-clientA2", "p3-coachA", "p3-staffA"].map(createUser));
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "P3 A", p_slug: slug("p3-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "P3 B", p_slug: slug("p3-b") });
  clientRowA = randomUUID(); clientRowA2 = randomUUID();
  await admin().from("clients").insert([
    { id: clientRowA, organization_id: orgA, first_name: "K1", user_id: clientA.id, status: "active" },
    { id: clientRowA2, organization_id: orgA, first_name: "K2", user_id: clientA2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([
    { organization_id: orgA, user_id: clientA.id, role: "client" },
    { organization_id: orgA, user_id: clientA2.id, role: "client" },
    { organization_id: orgA, user_id: staffA.id, role: "staff" },
  ]);
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
});

describe("Videoanalyse durch den Coach", () => {
  let id: string, video: string;
  it("Entwurf und Video sind für den Kunden erst nach Freigabe sichtbar", async () => {
    video = await file(coachA.id, clientRowA, "video_analysis");
    id = randomUUID();
    expect((await coachA.client.from("video_analyses").insert({ id, organization_id: orgA, client_id: clientRowA, title: "Kniebeuge", video_file_id: video, status: "shared" })).error).toBeNull();
    const { data: row } = await coachA.client.from("video_analyses").select("status").eq("id", id).single();
    expect(row?.status).toBe("draft");
    expect((await coachA.client.from("video_annotations").insert({ analysis_id: id, organization_id: orgA, client_id: clientRowA, t_start: 1.2, kind: "angle", points: [[0.1, 0.1], [0.5, 0.5], [0.9, 0.1]] })).error).toBeNull();
    expect((await clientA.client.from("video_analyses").select("id")).data).toEqual([]);
    expect((await clientA.client.from("video_annotations").select("id")).data).toEqual([]);
    expect((await clientA.client.from("files").select("id").eq("id", video)).data).toEqual([]);
    expect((await coachA.client.from("video_analyses").update({ status: "shared" }).eq("id", id)).error).toBeNull();
    expect((await clientA.client.from("video_analyses").select("id")).data).toEqual([{ id }]);
    expect((await clientA.client.from("video_annotations").select("kind")).data).toEqual([{ kind: "angle" }]);
    expect((await clientA.client.from("files").select("id").eq("id", video)).data).toEqual([{ id: video }]);
    const { data: n } = await admin().from("notifications").select("type_key").eq("user_id", clientA.id).eq("type_key", "client.video_analysis");
    expect(n).toHaveLength(1);
  });
  it("Markierungen werden geprüft", async () => {
    const bad = [
      { kind: "angle", points: [[0.1, 0.1], [0.5, 0.5]] },
      { kind: "line", points: [[0.1, 0.1], [1.5, 0.5]] },
      { kind: "comment", points: [] },
      { kind: "audio", points: [] },
    ];
    for (const b of bad) expect((await coachA.client.from("video_annotations").insert({ analysis_id: id, organization_id: orgA, client_id: clientRowA, t_start: 0, ...b })).error).not.toBeNull();
    const audio = await file(coachA.id, clientRowA, "video_analysis", "audio/webm");
    expect((await coachA.client.from("video_annotations").insert({ analysis_id: id, organization_id: orgA, client_id: clientRowA, t_start: 0, kind: "audio", points: [], audio_file_id: audio })).error).toBeNull();
    expect((await clientA.client.from("files").select("id").eq("id", audio)).data).toHaveLength(1);
  });
  it("Kunde liest nur, setzt höchstens den Gesehen-Zeitpunkt", async () => {
    expect((await clientA.client.from("video_annotations").insert({ analysis_id: id, organization_id: orgA, client_id: clientRowA, t_start: 0, kind: "comment", points: [], body: "x" })).error).not.toBeNull();
    expect((await clientA.client.from("video_analyses").update({ summary: "hack" }).eq("id", id)).error).not.toBeNull();
    expect((await clientA.client.from("video_analyses").update({ seen_at: new Date().toISOString() }).eq("id", id)).error).toBeNull();
    expect((await coachA.client.from("video_analyses").update({ video_file_id: randomUUID() }).eq("id", id)).error).not.toBeNull();
  });
  it("Fremde, andere Kunden und Mitarbeitende ohne Trainingsrecht sehen nichts", async () => {
    for (const u of [ownerB, clientA2, staffA]) {
      expect((await u.client.from("video_analyses").select("id")).data).toEqual([]);
      expect((await u.client.from("video_annotations").select("id")).data).toEqual([]);
    }
    expect((await clientA2.client.from("files").select("id").eq("id", video)).data).toEqual([]);
    // Video eines anderen Kunden darf nicht verwendet werden
    expect((await ownerA.client.from("video_analyses").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA2, title: "x", video_file_id: video })).error?.message).toContain("invalid_video");
  });
});

describe("Analyse-Anfrage durch den Kunden", () => {
  it("wird als Anfrage gespeichert, Coach wird benachrichtigt; fremde Videos sind ausgeschlossen", async () => {
    const own = await file(clientA.id, clientRowA, "video_analysis");
    const id = randomUUID();
    expect((await clientA.client.from("video_analyses").insert({ id, organization_id: orgA, client_id: clientRowA, title: "Bitte prüfen", video_file_id: own, status: "shared", summary: "x" })).error).toBeNull();
    const { data } = await coachA.client.from("video_analyses").select("status, summary").eq("id", id).single();
    expect(data).toEqual({ status: "requested", summary: null });
    expect((await admin().from("notifications").select("id").eq("user_id", coachA.id).eq("type_key", "coach.video_request")).data).toHaveLength(1);
    const coachFile = await file(coachA.id, clientRowA, "video_analysis");
    expect((await clientA.client.from("video_analyses").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, title: "x", video_file_id: coachFile })).error).not.toBeNull();
    expect((await clientA2.client.from("video_analyses").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, title: "x", video_file_id: own })).error).not.toBeNull();
    // Rückzug nur der eigenen offenen Anfrage
    expect((await clientA.client.from("video_analyses").delete().eq("id", id).select("id")).data).toEqual([{ id }]);
  });
});

describe("Bildschirmaufnahmen", () => {
  it("Entwurf privat, nach Versand für den Kunden sichtbar, Zuordnung geprüft", async () => {
    const f = await file(coachA.id, clientRowA, "screen_recording", "video/webm");
    const id = randomUUID();
    expect((await coachA.client.from("screen_recordings").insert({ id, organization_id: orgA, client_id: clientRowA, file_id: f, title: "Plan erklärt", context_type: "checkin", context_id: randomUUID() })).error?.message).toContain("invalid_context");
    expect((await coachA.client.from("screen_recordings").insert({ id, organization_id: orgA, client_id: clientRowA, file_id: f, title: "Plan erklärt" })).error).toBeNull();
    expect((await clientA.client.from("screen_recordings").select("id")).data).toEqual([]);
    expect((await clientA.client.from("files").select("id").eq("id", f)).data).toEqual([]);
    expect((await coachA.client.from("screen_recordings").update({ status: "sent" }).eq("id", id)).error).toBeNull();
    expect((await clientA.client.from("screen_recordings").select("id")).data).toEqual([{ id }]);
    expect((await clientA.client.from("files").select("id").eq("id", f)).data).toEqual([{ id: f }]);
    expect((await clientA.client.from("screen_recordings").update({ title: "x" }).eq("id", id)).error).not.toBeNull();
    expect((await clientA.client.from("screen_recordings").update({ seen_at: new Date().toISOString() }).eq("id", id)).error).toBeNull();
    expect((await coachA.client.from("screen_recordings").update({ status: "draft" }).eq("id", id)).error).not.toBeNull();
    expect((await admin().from("notifications").select("id").eq("user_id", clientA.id).eq("type_key", "client.screen_recording")).data).toHaveLength(1);
  });
  it("nur mit eigener Datei; fremde Org und andere Kunden sehen nichts", async () => {
    const other = await file(ownerA.id, clientRowA, "screen_recording", "video/webm");
    expect((await coachA.client.from("screen_recordings").insert({ id: randomUUID(), organization_id: orgA, client_id: clientRowA, file_id: other, title: "x" })).error).not.toBeNull();
    for (const u of [ownerB, clientA2]) expect((await u.client.from("screen_recordings").select("id")).data).toEqual([]);
  });
});
