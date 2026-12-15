import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Rundnachrichten und Community-Medien (synthetische Testdaten). */
let ownerA: TestUser, ownerB: TestUser, coachA: TestUser, coachA2: TestUser, clientA: TestUser, clientA2: TestUser, clientA3: TestUser;
let orgA: string, orgB: string, rowA: string, rowA2: string, group: string, coachMember: string;

beforeAll(async () => {
  [ownerA, ownerB, coachA, coachA2, clientA, clientA2, clientA3] = await Promise.all(
    ["bc-ownerA", "bc-ownerB", "bc-coachA", "bc-coachA2", "bc-clientA", "bc-clientA2", "bc-clientA3"].map(createUser),
  );
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Broadcast A", p_slug: slug("bc-a") })).data as string;
  orgB = (await ownerB.client.rpc("create_organization", { p_name: "Broadcast B", p_slug: slug("bc-b") })).data as string;
  const rows: string[] = [];
  for (const [u, name] of [[clientA, "Anna"], [clientA2, "Ben"], [clientA3, "Cem"]] as const) {
    const id = randomUUID();
    await admin().from("clients").insert({ id, organization_id: orgA, first_name: name, last_name: "Test", user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    rows.push(id);
  }
  [rowA, rowA2] = rows;
  // Kunde ohne Konto wird übersprungen
  await admin().from("clients").insert({ organization_id: orgA, first_name: "Ohne", last_name: "Konto", status: "active" });
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  coachMember = cm.data!.id;
  await admin().from("coach_client_assignments").insert([
    { organization_id: orgA, client_id: rowA, member_id: coachMember },
    { organization_id: orgA, client_id: rowA2, member_id: coachMember },
  ]);
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA2.id, role: "coach" });
  group = randomUUID();
  await admin().from("client_groups").insert({ id: group, organization_id: orgA, name: "Laufgruppe" });
  await admin().from("client_group_members").insert({ group_id: group, client_id: rowA2, organization_id: orgA });
});

const inbox = async (u: TestUser) =>
  (await u.client.from("messages").select("body, sender_id, kind").eq("organization_id", orgA).eq("kind", "text")).data ?? [];

describe("Rundnachrichten", () => {
  it("Empfängerzahl berücksichtigt nur eigene Kunden mit Konto", async () => {
    expect((await coachA.client.rpc("broadcast_recipient_count", { p_org: orgA, p_audience: "all", p_group: null as unknown as string })).data).toBe(2);
    expect((await ownerA.client.rpc("broadcast_recipient_count", { p_org: orgA, p_audience: "all", p_group: null as unknown as string })).data).toBe(3);
    expect((await coachA.client.rpc("broadcast_recipient_count", { p_org: orgA, p_audience: "group", p_group: group })).data).toBe(1);
    expect((await clientA.client.rpc("broadcast_recipient_count", { p_org: orgA, p_audience: "all", p_group: null as unknown as string })).error).not.toBeNull();
    expect((await ownerB.client.rpc("broadcast_recipient_count", { p_org: orgA, p_audience: "all", p_group: null as unknown as string })).error).not.toBeNull();
  });

  it("Sofortversand an alle eigenen Kunden als Einzelnachricht mit Vornamen", async () => {
    const res = await coachA.client.rpc("create_broadcast", { p_org: orgA, p_body: "Hallo {name}, neue Woche!", p_audience: "all", p_group: null as unknown as string, p_scheduled_at: null as unknown as string });
    expect(res.error).toBeNull();
    const { data: b } = await coachA.client.from("message_broadcasts").select("status, recipient_count").eq("id", res.data as string).single();
    expect(b).toEqual({ status: "sent", recipient_count: 2 });
    expect(await inbox(clientA)).toEqual([{ body: "Hallo Anna, neue Woche!", sender_id: coachA.id, kind: "text" }]);
    expect(await inbox(clientA2)).toEqual([{ body: "Hallo Ben, neue Woche!", sender_id: coachA.id, kind: "text" }]);
    // nicht zugewiesener Kunde bekommt nichts
    expect(await inbox(clientA3)).toEqual([]);
    // Benachrichtigung ohne Inhalt
    const { data: n } = await admin().from("notifications").select("type_key").eq("user_id", clientA.id).eq("type_key", "message.new");
    expect(n?.length).toBeGreaterThan(0);
  });

  it("Kunden, fremde Organisationen und direkte Schreibzugriffe sind gesperrt", async () => {
    expect((await clientA.client.rpc("create_broadcast", { p_org: orgA, p_body: "x", p_audience: "all", p_group: null as unknown as string, p_scheduled_at: null as unknown as string })).error).not.toBeNull();
    expect((await ownerB.client.rpc("create_broadcast", { p_org: orgA, p_body: "x", p_audience: "all", p_group: null as unknown as string, p_scheduled_at: null as unknown as string })).error).not.toBeNull();
    expect((await coachA.client.from("message_broadcasts").insert({ organization_id: orgA, created_by: coachA.id, body: "x", audience: "all" })).error).not.toBeNull();
    // Gruppe einer fremden Organisation
    expect((await ownerB.client.rpc("create_broadcast", { p_org: orgB, p_body: "x", p_audience: "group", p_group: group, p_scheduled_at: null as unknown as string })).error).not.toBeNull();
    // Kunden sehen keine Rundnachrichten-Liste
    expect((await clientA.client.from("message_broadcasts").select("id")).data).toEqual([]);
    // Kollege sieht fremde Rundnachrichten nicht, Inhaber schon
    expect((await coachA2.client.from("message_broadcasts").select("id")).data).toEqual([]);
    expect((await ownerA.client.from("message_broadcasts").select("id")).data?.length).toBe(1);
    // Systemjob nur für service_role
    expect((await coachA.client.rpc("process_due_broadcasts", { p_limit: 5 })).error).not.toBeNull();
  });

  it("Zeitgesteuert: Abbrechen möglich, Systemjob stellt mit den Rechten des Erstellers zu", async () => {
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const cancelled = (await coachA.client.rpc("create_broadcast", { p_org: orgA, p_body: "Abgesagt", p_audience: "all", p_group: null as unknown as string, p_scheduled_at: later })).data as string;
    expect((await coachA2.client.rpc("cancel_broadcast", { p_id: cancelled })).error).not.toBeNull();
    expect((await coachA.client.rpc("cancel_broadcast", { p_id: cancelled })).error).toBeNull();

    const id = (await coachA.client.rpc("create_broadcast", { p_org: orgA, p_body: "Lauftreff morgen", p_audience: "group", p_group: group, p_scheduled_at: later })).data as string;
    expect((await coachA.client.from("message_broadcasts").select("status").eq("id", id).single()).data?.status).toBe("scheduled");
    // Fälligkeit simulieren
    await admin().from("message_broadcasts").update({ scheduled_at: new Date(Date.now() - 1000).toISOString() }).eq("id", id);
    expect((await admin().rpc("process_due_broadcasts", { p_limit: 20 })).error).toBeNull();
    expect((await coachA.client.from("message_broadcasts").select("status, recipient_count").eq("id", id).single()).data).toEqual({ status: "sent", recipient_count: 1 });
    expect((await inbox(clientA2)).map((m) => m.body)).toContain("Lauftreff morgen");
    expect((await inbox(clientA)).map((m) => m.body)).not.toContain("Lauftreff morgen");
    expect((await admin().from("message_broadcasts").select("status").eq("id", cancelled).single()).data?.status).toBe("cancelled");
  });

  it("Zugriff beim Versand entzogen: Kunde wird übersprungen", async () => {
    const later = new Date(Date.now() + 3_600_000).toISOString();
    const id = (await coachA.client.rpc("create_broadcast", { p_org: orgA, p_body: "Nach Wechsel", p_audience: "all", p_group: null as unknown as string, p_scheduled_at: later })).data as string;
    await admin().from("coach_client_assignments").delete().eq("client_id", rowA2).eq("member_id", coachMember);
    await admin().from("message_broadcasts").update({ scheduled_at: new Date(Date.now() - 1000).toISOString() }).eq("id", id);
    await admin().rpc("process_due_broadcasts", { p_limit: 20 });
    expect((await admin().from("message_broadcasts").select("recipient_count").eq("id", id).single()).data?.recipient_count).toBe(1);
    expect((await inbox(clientA2)).map((m) => m.body)).not.toContain("Nach Wechsel");
  });
});

describe("Community-Medien", () => {
  let space: string, staffSpace: string, post: string, mediaA: string;
  const media = (u: TestUser, spaceId: string, extra: Record<string, unknown> = {}) => {
    const id = randomUUID();
    return { id, q: u.client.from("community_media").insert({ id, organization_id: orgA, space_id: spaceId, uploaded_by: u.id, kind: "image", path: `${orgA}/${spaceId}/${id}.jpg`, mime_type: "image/jpeg", size_bytes: 1000, ...extra }) };
  };

  beforeAll(async () => {
    space = randomUUID(); staffSpace = randomUUID();
    await admin().from("community_spaces").insert([
      { id: space, organization_id: orgA, name: "Alle", posting: "all" },
      { id: staffSpace, organization_id: orgA, name: "News", posting: "staff" },
    ]);
    for (const [u, n] of [[clientA, "Anna"], [clientA2, "Ben"]] as const) {
      await u.client.from("community_profiles").insert({ organization_id: orgA, user_id: u.id, display_name: n });
    }
  });

  it("Hochladen nur in lesbare Bereiche und mit eigenem Pfad", async () => {
    const m = media(clientA, space);
    expect((await m.q).error).toBeNull();
    mediaA = m.id;
    // fremder Uploader, falscher Pfad, Kunde ohne Profil, Team-Bereich
    expect((await clientA.client.from("community_media").insert({ id: randomUUID(), organization_id: orgA, space_id: space, uploaded_by: clientA2.id, kind: "image", path: `${orgA}/${space}/x.jpg`, mime_type: "image/jpeg", size_bytes: 1 })).error).not.toBeNull();
    const badId = randomUUID();
    expect((await clientA.client.from("community_media").insert({ id: badId, organization_id: orgA, space_id: space, uploaded_by: clientA.id, kind: "image", path: `${orgB}/${space}/${badId}.jpg`, mime_type: "image/jpeg", size_bytes: 1 })).error).not.toBeNull();
    expect((await media(clientA3, space).q).error).not.toBeNull();
    expect((await media(clientA, staffSpace).q).error).not.toBeNull();
    expect((await media(ownerA, staffSpace).q).error).toBeNull();
    // vor dem Veröffentlichen sieht nur der Uploader das Medium
    expect((await clientA2.client.from("community_media").select("id").eq("id", mediaA)).data).toEqual([]);
  });

  it("Anhängen nur an eigenen Beitrag, erst nach Prüfung (ready), dann für Mitglieder sichtbar", async () => {
    post = randomUUID();
    expect((await clientA.client.from("community_posts").insert({ id: post, space_id: space, organization_id: orgA, author_name: "x", body: "" })).error).toBeNull();
    // noch pending
    expect((await clientA.client.from("community_media").update({ post_id: post }).eq("id", mediaA)).error).not.toBeNull();
    expect((await clientA.client.from("community_media").update({ status: "ready" }).eq("id", mediaA)).error).toBeNull();
    // fremder Nutzer kann nicht anhängen
    const other = randomUUID();
    await clientA2.client.from("community_posts").insert({ id: other, space_id: space, organization_id: orgA, author_name: "x", body: "Ben" });
    expect((await clientA.client.from("community_media").update({ post_id: other }).eq("id", mediaA)).error).not.toBeNull();
    expect((await clientA.client.from("community_media").update({ post_id: post }).eq("id", mediaA)).error).toBeNull();
    expect((await clientA2.client.from("community_media").select("id").eq("id", mediaA)).data).toHaveLength(1);
    expect((await clientA3.client.from("community_media").select("id").eq("id", mediaA)).data).toEqual([]);
    expect((await ownerB.client.from("community_media").select("id").eq("id", mediaA)).data).toEqual([]);
    // geschützte Felder
    expect((await clientA.client.from("community_media").update({ path: `${orgA}/${space}/neu.jpg` }).eq("id", mediaA)).error).not.toBeNull();
    // höchstens 4 Medien je Beitrag
    for (let i = 0; i < 4; i++) {
      const m = media(clientA, space);
      await m.q;
      await clientA.client.from("community_media").update({ status: "ready" }).eq("id", m.id);
      const r = await clientA.client.from("community_media").update({ post_id: post }).eq("id", m.id);
      if (i < 3) expect(r.error).toBeNull(); else expect(r.error).not.toBeNull();
    }
  });

  it("Ausgeblendeter Beitrag: Medien für andere Mitglieder unsichtbar", async () => {
    await ownerA.client.from("community_posts").update({ hidden_at: new Date().toISOString() }).eq("id", post);
    expect((await clientA2.client.from("community_media").select("id").eq("id", mediaA)).data).toEqual([]);
    expect((await clientA.client.from("community_media").select("id").eq("id", mediaA)).data).toHaveLength(1);
    expect((await ownerA.client.from("community_media").select("id").eq("id", mediaA)).data).toHaveLength(1);
  });

  it("Beitrag gelöscht: Medien werden abgehängt und vom Systemjob entfernt", async () => {
    expect((await ownerA.client.from("community_posts").delete().eq("id", post)).error).toBeNull();
    const { data } = await admin().from("community_media").select("post_id, detached_at").eq("id", mediaA).single();
    expect(data?.post_id).toBeNull();
    expect(data?.detached_at).not.toBeNull();
    expect((await clientA.client.from("community_media").select("id").eq("id", mediaA)).data).toEqual([]);
    // nicht erneut anhängbar
    const again = randomUUID();
    await clientA.client.from("community_posts").insert({ id: again, space_id: space, organization_id: orgA, author_name: "x", body: "neu" });
    await clientA.client.from("community_media").update({ post_id: again }).eq("id", mediaA);
    expect((await admin().from("community_media").select("post_id").eq("id", mediaA).single()).data?.post_id).toBeNull();
    expect((await clientA.client.rpc("claim_stale_community_media", { p_limit: 10 })).error).not.toBeNull();
    const claimed = await admin().rpc("claim_stale_community_media", { p_limit: 100 });
    expect((claimed.data ?? []).map((r: { path: string }) => r.path)).toContain(`${orgA}/${space}/${mediaA}.jpg`);
  });

  it("Speicher: Hochladen nur für eigene offene Medien, Lesen nur sichtbare", async () => {
    const m = media(clientA, space);
    await m.q;
    const path = `${orgA}/${space}/${m.id}.jpg`;
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
    expect((await clientA2.client.storage.from("community-media").upload(path, jpg, { contentType: "image/jpeg" })).error).not.toBeNull();
    expect((await clientA.client.storage.from("community-media").upload(path, jpg, { contentType: "image/jpeg" })).error).toBeNull();
    expect((await clientA2.client.storage.from("community-media").createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await clientA.client.storage.from("community-media").createSignedUrl(path, 60)).error).toBeNull();
  });
});
