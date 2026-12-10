import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 7c: Kurse und On-Demand-Programme (Zugang, Freischaltung, Quiz, Kauf über Zahlungen). */
let owner: TestUser, coach: TestUser, c1: TestUser, c2: TestUser, outsider: TestUser;
let org: string, cl1: string, cl2: string;
let free: string, paid: string, m1: string, m2: string, l1: string, l2: string, lq: string, lLate: string, item: string;

beforeAll(async () => {
  [owner, coach, c1, c2, outsider] = await Promise.all(["p7c-owner", "p7c-coach", "p7c-c1", "p7c-c2", "p7c-out"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P7c", p_slug: slug("p7c") })).data as string;
  await outsider.client.rpc("create_organization", { p_name: "P7c X", p_slug: slug("p7cx") });
  cl1 = randomUUID(); cl2 = randomUUID();
  await admin().from("clients").insert([
    { id: cl1, organization_id: org, first_name: "Eins", user_id: c1.id, status: "active" },
    { id: cl2, organization_id: org, first_name: "Zwei", user_id: c2.id, status: "active" },
  ]);
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: c1.id, role: "client" }, { organization_id: org, user_id: c2.id, role: "client" },
    { organization_id: org, user_id: coach.id, role: "coach" },
  ]);
  item = randomUUID();
  await admin().from("library_items").insert({ id: item, organization_id: org, kind: "link", title: "Video", url: "https://example.com/v", status: "published", audience: "selected" });
});

describe("Kurse", () => {
  it("Team legt Kurs mit Kapiteln, Lektionen und Quiz an; Kunden/Fremde dürfen nicht schreiben", async () => {
    free = randomUUID(); paid = randomUUID(); m1 = randomUUID(); m2 = randomUUID();
    expect((await c1.client.from("courses").insert({ id: randomUUID(), organization_id: org, title: "x" })).error).not.toBeNull();
    expect((await outsider.client.from("courses").insert({ id: randomUUID(), organization_id: org, title: "x" })).error).not.toBeNull();
    expect((await owner.client.from("courses").insert([
      { id: free, organization_id: org, title: "Grundlagen", access: "free", price_cents: null },
      { id: paid, organization_id: org, title: "Premium", access: "paid", price_cents: 4900 },
    ])).error).toBeNull();
    // Leerer Kurs kann nicht veröffentlicht werden
    expect((await owner.client.from("courses").update({ status: "published" }).eq("id", free)).error?.message).toContain("course_empty");
    expect((await owner.client.from("course_modules").insert([
      { id: m1, course_id: free, organization_id: org, title: "Start", position: 0, unlock_after_days: 0 },
      { id: m2, course_id: free, organization_id: org, title: "Woche 2", position: 1, unlock_after_days: 7 },
    ])).error).toBeNull();
    l1 = randomUUID(); l2 = randomUUID(); lq = randomUUID(); lLate = randomUUID();
    expect((await owner.client.from("course_lessons").insert([
      { id: l1, course_id: free, module_id: m1, organization_id: org, title: "Willkommen", body: "Hallo", position: 0, library_item_id: item, quiz: null, pass_percent: 70 },
      { id: lq, course_id: free, module_id: m1, organization_id: org, title: "Quiz", body: null, library_item_id: null, position: 2, quiz: [{ question: "2+2?", options: ["3", "4"] }, { question: "Farbe Gold?", options: ["ja", "nein"] }], pass_percent: 100 },
      { id: lLate, course_id: free, module_id: m2, organization_id: org, title: "Später", body: "Woche 2", position: 0, library_item_id: null, quiz: null, pass_percent: 70 },
    ])).error).toBeNull();
    expect((await owner.client.from("course_lessons").insert({ id: l2, course_id: free, module_id: m1, organization_id: org, title: "Teil 2", body: "Inhalt", position: 1, prerequisite_lesson_id: l1 })).error).toBeNull();
    expect((await owner.client.from("course_quiz_keys").insert({ lesson_id: lq, organization_id: org, answers: [[5]] })).error).not.toBeNull();
    expect((await owner.client.from("course_quiz_keys").insert({ lesson_id: lq, organization_id: org, answers: [[1], [0]] })).error).toBeNull();
    expect((await owner.client.from("courses").update({ status: "published" }).eq("id", free)).error).toBeNull();
    await owner.client.from("course_modules").insert({ id: randomUUID(), course_id: paid, organization_id: org, title: "M" }).then(async () => {
      const mod = (await admin().from("course_modules").select("id").eq("course_id", paid).single()).data!.id;
      await owner.client.from("course_lessons").insert({ course_id: paid, module_id: mod, organization_id: org, title: "Bezahlt", body: "Geheim" });
    });
    expect((await owner.client.from("courses").update({ status: "published" }).eq("id", paid)).error).toBeNull();
  });

  it("Kunde sieht Gliederung, aber Inhalte erst nach Einschreibung und Freischaltung", async () => {
    expect((await c1.client.from("courses").select("id").order("title")).data!.map((c) => c.id)).toEqual([free, paid]);
    expect((await c1.client.from("course_lessons").select("id")).data).toEqual([]);
    expect((await c1.client.rpc("course_outline", { p_course: free })).data).toHaveLength(4);
    expect((await outsider.client.rpc("course_outline", { p_course: free })).data).toEqual([]);
    expect((await c1.client.rpc("enroll_free_course", { p_course: paid })).error?.message).toContain("not_found");
    expect((await c1.client.rpc("enroll_free_course", { p_course: free })).error).toBeNull();
    const visible = (await c1.client.from("course_lessons").select("id")).data!.map((l) => l.id).sort();
    expect(visible).toEqual([l1, lq].sort()); // l2 wartet auf Voraussetzung, lLate auf 7 Tage
    // Medien der Lektion werden gezielt freigegeben, nicht für andere Kunden
    expect((await c1.client.from("library_items").select("id").eq("id", item)).data).toHaveLength(1);
    expect((await c2.client.from("library_items").select("id").eq("id", item)).data).toEqual([]);
    // Lösungen bleiben verborgen
    expect((await c1.client.from("course_quiz_keys").select("answers")).data).toEqual([]);
  });

  it("Lektion abschließen, Voraussetzung, Quiz serverseitig auswerten, Kursabschluss", async () => {
    expect((await c1.client.rpc("complete_course_lesson", { p_lesson: l2 })).error?.message).toContain("locked");
    expect((await c1.client.rpc("complete_course_lesson", { p_lesson: lq })).error?.message).toContain("quiz_required");
    expect((await c1.client.rpc("complete_course_lesson", { p_lesson: l1 })).error).toBeNull();
    expect((await c1.client.rpc("complete_course_lesson", { p_lesson: l2 })).error).toBeNull();
    const wrong = (await c1.client.rpc("submit_course_quiz", { p_lesson: lq, p_answers: [[0], [0]] })).data as { score: number; passed: boolean; results: boolean[] };
    expect(wrong).toEqual({ score: 50, passed: false, results: [false, true] });
    const right = (await c1.client.rpc("submit_course_quiz", { p_lesson: lq, p_answers: [[1], [0]] })).data as { passed: boolean };
    expect(right.passed).toBe(true);
    // Fortschritt ist nicht direkt manipulierbar
    expect((await c1.client.from("course_progress").insert({ enrollment_id: randomUUID(), lesson_id: lLate, organization_id: org, client_id: cl1, completed_at: new Date().toISOString() })).error).not.toBeNull();
    const e = (await admin().from("course_enrollments").select("id, completed_at").eq("client_id", cl1).eq("course_id", free).single()).data!;
    expect(e.completed_at).toBeNull();
    // Kapitel 2 freischalten (Startdatum zurücksetzen) und letzte Lektion abschließen
    await admin().from("course_enrollments").update({ started_at: new Date(Date.now() - 8 * 86_400_000).toISOString() }).eq("id", e.id);
    expect((await c1.client.rpc("complete_course_lesson", { p_lesson: lLate })).error).toBeNull();
    expect((await admin().from("course_enrollments").select("completed_at").eq("id", e.id).single()).data!.completed_at).not.toBeNull();
    expect((await c2.client.from("course_progress").select("lesson_id")).data).toEqual([]);
  });

  it("kostenpflichtiger Kurs: Kaufanfrage als offene Zahlung, Freischaltung erst nach Zahlungseingang", async () => {
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["payments"] });
    const { data: pay, error } = await c2.client.rpc("request_course_purchase", { p_course: paid });
    expect(error).toBeNull();
    expect((await c2.client.rpc("request_course_purchase", { p_course: paid })).data).toBe(pay);
    const p = (await admin().from("coaching_payments").select("status, amount_cents, course_id").eq("id", pay as string).single()).data!;
    expect(p).toEqual({ status: "open", amount_cents: 4900, course_id: paid });
    expect((await c2.client.from("course_lessons").select("id").eq("course_id", paid)).data).toEqual([]);
    expect((await coach.client.from("course_enrollments").insert({ course_id: paid, organization_id: org, client_id: cl2, source: "purchase", granted_by: coach.id })).error).not.toBeNull();
    expect((await owner.client.rpc("record_payment", { p_payment: pay as string, p_method: "bank_transfer" })).error).toBeNull();
    expect((await c2.client.from("course_lessons").select("title").eq("course_id", paid)).data).toEqual([{ title: "Bezahlt" }]);
  });

  it("Team kann Zugang manuell gewähren und beenden", async () => {
    const id = randomUUID();
    expect((await owner.client.from("course_enrollments").insert({ id, course_id: paid, organization_id: org, client_id: cl1, source: "manual", granted_by: owner.id })).error).toBeNull();
    expect((await c1.client.from("course_lessons").select("id").eq("course_id", paid)).data).toHaveLength(1);
    expect((await owner.client.from("course_enrollments").update({ status: "ended" }).eq("id", id)).error).toBeNull();
    expect((await c1.client.from("course_lessons").select("id").eq("course_id", paid)).data).toEqual([]);
    expect((await c1.client.from("course_enrollments").update({ status: "active" }).eq("id", id).select()).data).toEqual([]);
  });
});
