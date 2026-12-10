import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** Paket 5a: Importaufträge – nur berechtigte Teammitglieder der eigenen Organisation. */
let owner: TestUser, staff: TestUser, client: TestUser, other: TestUser, org: string;

beforeAll(async () => {
  [owner, staff, client, other] = await Promise.all(["p5-owner", "p5-staff", "p5-client", "p5-other"].map(createUser));
  org = (await owner.client.rpc("create_organization", { p_name: "P5", p_slug: slug("p5") })).data as string;
  await other.client.rpc("create_organization", { p_name: "P5 X", p_slug: slug("p5-x") });
  const cid = randomUUID();
  await admin().from("clients").insert({ id: cid, organization_id: org, first_name: "K", user_id: client.id, status: "active" });
  await admin().from("organization_members").insert([{ organization_id: org, user_id: client.id, role: "client" }, { organization_id: org, user_id: staff.id, role: "staff" }]);
});

const job = (id: string, by: string, entity = "clients") => ({
  id, organization_id: org, created_by: by, entity, file_name: "a.csv", format: "csv", headers: ["Vorname"], rows: [["Anna"]], row_count: 1,
});

describe("Importierte Messwerte", () => {
  it("Quelle „import“ nur durch berechtigtes Team, Kunden nicht", async () => {
    const { data: c } = await admin().from("clients").select("id").eq("organization_id", org).single();
    const m = (by: string) => ({ id: randomUUID(), organization_id: org, client_id: c!.id, metric_key: "weight", measured_on: "2026-01-01", value: 70, source: "import", created_by: by });
    expect((await client.client.from("body_measurements").insert(m(client.id))).error).not.toBeNull();
    expect((await staff.client.from("body_measurements").insert(m(staff.id))).error).not.toBeNull();
    const ok = m(owner.id);
    expect((await owner.client.from("body_measurements").insert(ok)).error).toBeNull();
    await client.client.from("body_measurements").delete().eq("id", ok.id);
    expect((await admin().from("body_measurements").select("id").eq("id", ok.id)).data).toHaveLength(1);
    expect((await owner.client.from("body_measurements").delete({ count: "exact" }).eq("id", ok.id)).count).toBe(1);
  });
});

describe("Importaufträge", () => {
  let id: string;
  it("Owner legt an; Kunde, fremde Organisation und Mitarbeitende ohne Recht nicht", async () => {
    id = randomUUID();
    expect((await client.client.from("import_jobs").insert(job(randomUUID(), client.id))).error).not.toBeNull();
    expect((await staff.client.from("import_jobs").insert(job(randomUUID(), staff.id))).error).not.toBeNull();
    expect((await other.client.from("import_jobs").insert(job(randomUUID(), other.id))).error).not.toBeNull();
    expect((await owner.client.from("import_jobs").insert(job(randomUUID(), staff.id))).error).not.toBeNull();
    expect((await owner.client.from("import_jobs").insert(job(id, owner.id))).error).toBeNull();
  });
  it("Rohdaten sind nur für Berechtigte lesbar", async () => {
    for (const u of [client, staff, other]) expect((await u.client.from("import_jobs").select("id")).data).toEqual([]);
    expect((await owner.client.from("import_jobs").select("rows").eq("id", id).single()).data?.rows).toEqual([["Anna"]]);
  });
  it("Kopfdaten sind geschützt; Positionen nur zum eigenen Auftrag", async () => {
    expect((await owner.client.from("import_jobs").update({ entity: "exercises" }).eq("id", id)).error).not.toBeNull();
    expect((await owner.client.from("import_jobs").update({ status: "imported" }).eq("id", id)).error).toBeNull();
    expect((await owner.client.from("import_job_items").insert({ job_id: id, organization_id: org, record_table: "clients", record_id: randomUUID() })).error).toBeNull();
    expect((await other.client.from("import_job_items").select("record_id")).data).toEqual([]);
  });
  it("Bereinigung nach 30 Tagen nur durch das System", async () => {
    await admin().from("import_jobs").update({ created_at: new Date(Date.now() - 31 * 86_400_000).toISOString() } as never).eq("id", id);
    expect((await owner.client.rpc("purge_import_jobs")).error).not.toBeNull();
    expect((await admin().rpc("purge_import_jobs")).error).toBeNull();
    const { data } = await admin().from("import_jobs").select("rows, purged_at").eq("id", id).single();
    expect(data?.rows).toEqual([]);
    expect(data?.purged_at).not.toBeNull();
  });
});
