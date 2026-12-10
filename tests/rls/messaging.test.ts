import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Synthetische Testdaten für Nachrichten. */
let ownerA: TestUser, ownerB: TestUser, clientA: TestUser, clientA2: TestUser, coachA: TestUser, coachA2: TestUser, staffA: TestUser;
let orgA: string, clientRowA: string, clientRowA2: string, direct: string, group: string, coach2Member: string;

beforeAll(async () => {
  [ownerA, ownerB, clientA, clientA2, coachA, coachA2, staffA] = await Promise.all(
    ["m-ownerA", "m-ownerB", "m-clientA", "m-clientA2", "m-coachA", "m-coachA2", "m-staffA"].map(createUser),
  );
  orgA = (await ownerA.client.rpc("create_organization", { p_name: "Messages A", p_slug: slug("msg-a") })).data as string;
  await ownerB.client.rpc("create_organization", { p_name: "Messages B", p_slug: slug("msg-b") });
  for (const [u, id] of [[clientA, "Anna"], [clientA2, "Ben"]] as const) {
    const cid = randomUUID();
    await admin().from("clients").insert({ id: cid, organization_id: orgA, first_name: id, last_name: "Test", user_id: u.id, status: "active" });
    await admin().from("organization_members").insert({ organization_id: orgA, user_id: u.id, role: "client" });
    if (id === "Anna") clientRowA = cid; else clientRowA2 = cid;
  }
  const cm = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA.id, role: "coach" }).select("id").single();
  await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: cm.data!.id });
  const cm2 = await admin().from("organization_members").insert({ organization_id: orgA, user_id: coachA2.id, role: "coach" }).select("id").single();
  coach2Member = cm2.data!.id;
  await admin().from("organization_members").insert({ organization_id: orgA, user_id: staffA.id, role: "staff" });
  await admin().from("messaging_settings").insert({ organization_id: orgA, welcome_enabled: true, welcome_text: "Willkommen!", away_mode: "always", away_text: "Wir melden uns bald." });
});

const send = (u: TestUser, conversation: string, body: string, extra: Record<string, unknown> = {}) =>
  u.client.from("messages").insert({ id: randomUUID(), conversation_id: conversation, organization_id: orgA, sender_id: u.id, body, ...extra });

describe("Direktchat", () => {
  it("Kunde öffnet eigenen Chat; zugewiesener Coach wird Mitglied, Willkommensnachricht", async () => {
    const res = await clientA.client.rpc("ensure_direct_conversation", { p_client: clientRowA });
    expect(res.error).toBeNull();
    direct = res.data as string;
    // idempotent, auch für den Coach
    expect((await coachA.client.rpc("ensure_direct_conversation", { p_client: clientRowA })).data).toBe(direct);
    const members = await clientA.client.from("conversation_members").select("user_id, display_name, role").eq("conversation_id", direct);
    expect(members.data?.map((m) => m.user_id).sort()).toEqual([clientA.id, coachA.id].sort());
    expect(members.data?.find((m) => m.user_id === clientA.id)?.display_name).toBe("Anna T.");
    const msgs = await clientA.client.from("messages").select("kind, system_key").eq("conversation_id", direct);
    expect(msgs.data).toEqual([{ kind: "system", system_key: "welcome" }]);
  });

  it("Fremde können den Chat weder öffnen noch lesen", async () => {
    for (const u of [clientA2, coachA2, staffA, ownerB]) {
      expect((await u.client.rpc("ensure_direct_conversation", { p_client: clientRowA })).error).not.toBeNull();
      expect((await u.client.from("messages").select("id").eq("conversation_id", direct)).data).toEqual([]);
      expect((await send(u, direct, "hallo")).error).not.toBeNull();
    }
  });

  it("Nachricht senden, Abwesenheitsnotiz höchstens einmal, ungelesen zählen", async () => {
    expect((await send(clientA, direct, "Hallo Coach")).error).toBeNull();
    expect((await send(clientA, direct, "Noch eine Frage")).error).toBeNull();
    const away = await coachA.client.from("messages").select("id").eq("conversation_id", direct).eq("system_key", "away");
    expect(away.data).toHaveLength(1);
    const unread = await coachA.client.rpc("my_unread_counts");
    expect(unread.data?.find((r: { conversation_id: string; unread: number }) => r.conversation_id === direct)?.unread).toBe(4);
    await coachA.client.rpc("mark_conversation_read", { p_conv: direct });
    expect((await coachA.client.rpc("my_unread_counts")).data?.find((r: { conversation_id: string }) => r.conversation_id === direct)).toBeUndefined();
    // Lesebestätigung sichtbar für den Kunden
    expect((await clientA.client.from("conversation_reads").select("user_id").eq("conversation_id", direct).eq("user_id", coachA.id)).data).toHaveLength(1);
  });

  it("Systemnachrichten und fremde Absender sind gesperrt", async () => {
    expect((await clientA.client.from("messages").insert({ id: randomUUID(), conversation_id: direct, organization_id: orgA, sender_id: null, kind: "system", system_key: "away", body: "x" })).error).not.toBeNull();
    expect((await clientA.client.from("messages").insert({ id: randomUUID(), conversation_id: direct, organization_id: orgA, sender_id: coachA.id, body: "x" })).error).not.toBeNull();
  });

  it("Bearbeiten nur durch Absender, Löschen weich, Inhaber moderiert", async () => {
    const id = randomUUID();
    expect((await send(coachA, direct, "Tippfehlr", { id })).error).toBeNull();
    expect((await clientA.client.rpc("edit_message", { p_message: id, p_body: "Hack" })).error).not.toBeNull();
    expect((await coachA.client.rpc("edit_message", { p_message: id, p_body: "Tippfehler" })).error).toBeNull();
    const edited = await clientA.client.from("messages").select("body, edited_at").eq("id", id).single();
    expect(edited.data?.body).toBe("Tippfehler");
    expect(edited.data?.edited_at).not.toBeNull();
    // direkte Updates sind nicht möglich
    const upd = await coachA.client.from("messages").update({ body: "x" }).eq("id", id).select("id");
    expect(upd.data ?? []).toEqual([]);
    expect((await clientA.client.rpc("delete_message", { p_message: id })).error).not.toBeNull();
    expect((await coachA.client.rpc("delete_message", { p_message: id })).error).toBeNull();
    const del = await clientA.client.from("messages").select("body, deleted_at").eq("id", id).single();
    expect(del.data?.body).toBeNull();
    expect(del.data?.deleted_at).not.toBeNull();
    // Bearbeitungsfenster abgelaufen
    const old = randomUUID();
    await send(clientA, direct, "alt", { id: old });
    await admin().from("messages").update({ created_at: new Date(Date.now() - 25 * 3600_000).toISOString() }).eq("id", old);
    expect((await clientA.client.rpc("edit_message", { p_message: old, p_body: "neu" })).error?.message).toContain("edit_window_closed");
    expect((await clientA.client.rpc("delete_message", { p_message: old })).error).not.toBeNull();
    // Inhaber ist kein Mitglied → darf auch nicht moderieren, bis er beitritt
    expect((await ownerA.client.rpc("delete_message", { p_message: old })).error).not.toBeNull();
    expect((await ownerA.client.rpc("ensure_direct_conversation", { p_client: clientRowA })).error).toBeNull();
    expect((await ownerA.client.rpc("delete_message", { p_message: old })).error).toBeNull();
  });

  it("Coach-Wechsel beendet Zugriff", async () => {
    await admin().from("coach_client_assignments").delete().eq("client_id", clientRowA);
    expect((await coachA.client.from("messages").select("id").eq("conversation_id", direct)).data).toEqual([]);
    expect((await send(coachA, direct, "noch da?")).error).not.toBeNull();
    await admin().from("coach_client_assignments").insert({ organization_id: orgA, client_id: clientRowA, member_id: coach2Member });
    expect((await coachA2.client.rpc("ensure_direct_conversation", { p_client: clientRowA })).data).toBe(direct);
    expect((await coachA2.client.from("messages").select("id").eq("conversation_id", direct)).data!.length).toBeGreaterThan(0);
  });

  it("Verknüpfung nur auf erlaubte Objekte", async () => {
    expect((await send(clientA, direct, "Siehe Plan", { link_type: "workout_program", link_id: randomUUID() })).error).not.toBeNull();
  });
});

describe("Gruppen und Ankündigungen", () => {
  it("nur Team mit Rechten legt Gruppen an; Kunden ohne Zugriff sind ausgeschlossen", async () => {
    const res = await coachA2.client.rpc("create_group_conversation", { p_org: orgA, p_kind: "group", p_title: "Laufgruppe", p_client_ids: [clientRowA], p_staff_ids: [staffA.id] });
    expect(res.error).toBeNull();
    group = res.data as string;
    // coachA2 hat keinen Zugriff auf clientRowA2
    expect((await coachA2.client.rpc("create_group_conversation", { p_org: orgA, p_kind: "group", p_title: "x", p_client_ids: [clientRowA2], p_staff_ids: [] })).error).not.toBeNull();
    expect((await clientA.client.rpc("create_group_conversation", { p_org: orgA, p_kind: "group", p_title: "x", p_client_ids: [], p_staff_ids: [coachA.id] })).error).not.toBeNull();
    expect((await ownerB.client.rpc("create_group_conversation", { p_org: orgA, p_kind: "group", p_title: "x", p_client_ids: [], p_staff_ids: [] })).error).not.toBeNull();
  });

  it("Mitglieder schreiben, Nichtmitglieder sehen nichts; Verlassen beendet Zugriff", async () => {
    expect((await send(clientA, group, "Hi zusammen")).error).toBeNull();
    expect((await send(staffA, group, "Hallo")).error).toBeNull();
    for (const u of [clientA2, coachA, ownerB]) expect((await u.client.from("messages").select("id").eq("conversation_id", group)).data).toEqual([]);
    expect((await clientA.client.rpc("remove_conversation_member", { p_conv: group, p_user: staffA.id })).error).not.toBeNull();
    expect((await staffA.client.rpc("remove_conversation_member", { p_conv: group, p_user: staffA.id })).error).toBeNull();
    expect((await staffA.client.from("messages").select("id").eq("conversation_id", group)).data).toEqual([]);
  });

  it("Ankündigungen: nur Admins posten; Archiv sperrt Schreiben", async () => {
    const ann = (await coachA2.client.rpc("create_group_conversation", { p_org: orgA, p_kind: "announcement", p_title: "News", p_client_ids: [clientRowA], p_staff_ids: [] })).data as string;
    expect((await send(coachA2, ann, "Neuer Kurs")).error).toBeNull();
    expect((await send(clientA, ann, "Antwort")).error).not.toBeNull();
    expect((await clientA.client.from("messages").select("id").eq("conversation_id", ann)).data).toHaveLength(1);
    expect((await clientA.client.rpc("update_conversation", { p_conv: ann, p_title: null as unknown as string, p_archived: true, p_read_receipts: null as unknown as boolean })).error).not.toBeNull();
    expect((await coachA2.client.rpc("update_conversation", { p_conv: ann, p_title: null as unknown as string, p_archived: true, p_read_receipts: null as unknown as boolean })).error).toBeNull();
    expect((await send(coachA2, ann, "noch was")).error).not.toBeNull();
  });

  it("Lesebestätigungen abschaltbar", async () => {
    await clientA.client.rpc("mark_conversation_read", { p_conv: group });
    expect((await coachA2.client.from("conversation_reads").select("user_id").eq("conversation_id", group).eq("user_id", clientA.id)).data).toHaveLength(1);
    await coachA2.client.rpc("update_conversation", { p_conv: group, p_title: null as unknown as string, p_archived: null as unknown as boolean, p_read_receipts: false });
    expect((await coachA2.client.from("conversation_reads").select("user_id").eq("conversation_id", group).eq("user_id", clientA.id)).data).toEqual([]);
  });
});

describe("Anhänge und Bausteine", () => {
  it("Dateizeile nur für Mitglieder mit passendem Pfad; Nachricht nur mit eigenem, fertigem Anhang", async () => {
    const fid = randomUUID();
    const row = { id: fid, organization_id: orgA, conversation_id: direct, uploaded_by: clientA.id, purpose: "message" as const, path: `${orgA}/conversations/${direct}/${fid}.jpg`, mime_type: "image/jpeg", size_bytes: 100 };
    expect((await clientA2.client.from("files").insert({ ...row, uploaded_by: clientA2.id })).error).not.toBeNull();
    expect((await clientA.client.from("files").insert({ ...row, path: `${orgA}/conversations/${group}/${fid}.jpg` })).error).not.toBeNull();
    expect((await clientA.client.from("files").insert(row)).error).toBeNull();
    // noch pending → Nachricht abgelehnt
    expect((await send(clientA, direct, "", { kind: "image", file_id: fid })).error).not.toBeNull();
    await clientA.client.from("files").update({ status: "ready" }).eq("id", fid);
    expect((await send(clientA, direct, "", { kind: "voice", file_id: fid })).error?.message).toContain("file_kind_mismatch");
    expect((await send(clientA, direct, "", { kind: "image", file_id: fid })).error).toBeNull();
    expect((await coachA2.client.from("files").select("id").eq("id", fid)).data).toHaveLength(1);
    expect((await clientA2.client.from("files").select("id").eq("id", fid)).data).toEqual([]);
  });

  it("Bausteine: eigene privat, Team-Bausteine nur mit Organisationsrecht", async () => {
    expect((await coachA.client.from("message_snippets").insert({ organization_id: orgA, owner_id: coachA.id, title: "Gruß", body: "Hallo!" })).error).toBeNull();
    expect((await coachA.client.from("message_snippets").insert({ organization_id: orgA, owner_id: null, title: "Team", body: "x" })).error).not.toBeNull();
    expect((await ownerA.client.from("message_snippets").insert({ organization_id: orgA, owner_id: null, title: "Team", body: "Für alle" })).error).toBeNull();
    expect((await coachA.client.from("message_snippets").select("title")).data?.map((s) => s.title).sort()).toEqual(["Gruß", "Team"]);
    expect((await coachA2.client.from("message_snippets").select("title")).data?.map((s) => s.title)).toEqual(["Team"]);
    expect((await clientA.client.from("message_snippets").select("title")).data).toEqual([]);
  });
});
