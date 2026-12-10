"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { analyzeImport, type ImportJob } from "@/server/imports";
import { guessMapping, IMPORT_ENTITIES, IMPORT_FIELDS, MAX_IMPORT_BYTES, MEASURE_METRICS, parseImportFile, type ImportEntity } from "@/lib/import";
import { planLimitError } from "@/lib/plan-limits";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";

const uuid = z.string().uuid();
const UNDO_DAYS = 7;

async function requireImport(entity: ImportEntity) {
  const ctx = await requireStaff();
  const perm = entity === "exercises" ? "exercises.manage" : "clients.manage";
  if (!ctx.permissions.has(perm)) redirect("/app?denied=1");
  return ctx;
}

async function loadJob(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("import_jobs").select("id, organization_id, entity, headers, rows, mapping, skip_duplicates, status, imported_at, stats").eq("id", id).maybeSingle();
  return data ? { ...data, rows: data.rows as unknown as string[][], mapping: data.mapping as Record<string, number | null>, entity: data.entity as ImportEntity } : null;
}

export async function createImportJobAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const entity = z.enum(IMPORT_ENTITIES).safeParse(form.get("entity"));
  if (!entity.success) return { error: "errors.validation" };
  const { membership, user } = await requireImport(entity.data);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "import.errors.empty" };
  if (file.size > MAX_IMPORT_BYTES) return { error: "import.errors.tooLarge" };
  const parsed = parseImportFile(file.name, new Uint8Array(await file.arrayBuffer()));
  if ("error" in parsed) return { error: parsed.error };
  const id = randomUUID();
  const supabase = await createClient();
  const { error } = await supabase.from("import_jobs").insert({
    id, organization_id: membership.organizationId, created_by: user.id, entity: entity.data, file_name: file.name.slice(0, 200) || "import",
    format: parsed.format, headers: parsed.headers.map((h) => h.slice(0, 120)), rows: parsed.rows as unknown as NonNullable<Json>, row_count: parsed.rows.length,
    mapping: guessMapping(entity.data, parsed.headers) as unknown as NonNullable<Json>,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/import");
  redirect(`/app/import/${id}`);
}

export async function saveMappingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const job = await loadJob(id.data);
  if (!job || job.status !== "draft") return { error: "errors.forbidden" };
  await requireImport(job.entity);
  const mapping: Record<string, number | null> = {};
  const used = new Set<number>();
  for (const f of IMPORT_FIELDS[job.entity]) {
    const raw = form.get(`map_${f.key}`);
    const idx = raw === null || raw === "" ? null : Number(raw);
    if (idx !== null && (!Number.isInteger(idx) || idx < 0 || idx >= job.headers.length)) return { error: "errors.validation" };
    if (idx !== null && used.has(idx)) return { error: "import.errors.columnTwice" };
    if (idx !== null) used.add(idx);
    mapping[f.key] = idx;
  }
  const supabase = await createClient();
  const { error } = await supabase.from("import_jobs").update({ mapping: mapping as unknown as NonNullable<Json>, skip_duplicates: form.get("skip_duplicates") === "on" }).eq("id", job.id);
  if (error) return { error: "errors.forbidden" };
  revalidatePath(`/app/import/${job.id}`);
  return { ok: true, message: "import.mappingSaved" };
}

export async function executeImportAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const job = await loadJob(id.data);
  if (!job || job.status !== "draft") return { error: "import.errors.notDraft" };
  const { membership, user } = await requireImport(job.entity);
  const supabase = await createClient();
  const analysis = await analyzeImport(supabase, job as ImportJob);
  const todo = analysis.results.filter((r) => r.values && !(job.skip_duplicates && analysis.duplicates.has(r.row)));
  const items: { record_table: "clients" | "exercises" | "body_measurements"; record_id: string }[] = [];
  const failed: { row: number; errors: string[] }[] = analysis.results.filter((r) => !r.values).map((r) => ({ row: r.row, errors: r.errors }));
  let limitReached = false;

  for (const r of todo) {
    const v = r.values!;
    if (job.entity === "clients") {
      const cid = randomUUID();
      const { error } = await supabase.from("clients").insert({
        id: cid, organization_id: membership.organizationId, created_by: user.id, status: "invited",
        first_name: String(v.first_name), last_name: String(v.last_name ?? ""), email: (v.email as string) ?? null, phone: (v.phone as string) ?? null,
        coaching_start: (v.coaching_start as string) ?? null, coaching_end: (v.coaching_end as string) ?? null, tags: (v.tags as string[]) ?? [],
      });
      if (error) {
        if (planLimitError(error.message)) { limitReached = true; break; }
        failed.push({ row: r.row, errors: ["db:rejected"] });
        continue;
      }
      await supabase.from("coach_client_assignments").insert({ organization_id: membership.organizationId, client_id: cid, member_id: membership.memberId, is_primary: true });
      items.push({ record_table: "clients", record_id: cid });
    } else if (job.entity === "exercises") {
      const eid = randomUUID();
      const { error } = await supabase.from("exercises").insert({
        id: eid, organization_id: membership.organizationId, created_by: user.id, source: "custom", name_de: String(v.name),
        primary_muscle: v.primary_muscle as never, equipment: v.equipment as never, description: (v.description as string) ?? null,
        instructions: (v.instructions as string[]) ?? [], tags: (v.tags as string[]) ?? [],
      });
      if (error) { failed.push({ row: r.row, errors: ["db:rejected"] }); continue; }
      items.push({ record_table: "exercises", record_id: eid });
    } else {
      const clientId = analysis.clientOf.get(r.row)!;
      const rows = MEASURE_METRICS.filter((m) => v[m] !== undefined).map((m) => ({
        id: randomUUID(), organization_id: membership.organizationId, client_id: clientId, metric_key: m, measured_on: String(v.date),
        value: Number(v[m]), source: "import", source_note: m === "body_fat" ? "Import" : null, created_by: user.id,
      }));
      const { error } = await supabase.from("body_measurements").insert(rows);
      if (error) { failed.push({ row: r.row, errors: ["db:rejected"] }); continue; }
      for (const x of rows) items.push({ record_table: "body_measurements", record_id: x.id });
    }
  }
  for (let i = 0; i < items.length; i += 500) {
    await supabase.from("import_job_items").insert(items.slice(i, i + 500).map((x) => ({ ...x, job_id: job.id, organization_id: membership.organizationId })));
  }
  const imported = job.entity === "measurements" ? todo.length - failed.filter((f) => f.errors[0] === "db:rejected").length : items.length;
  const stats = { imported, rows: analysis.results.length, invalid: analysis.invalid, duplicates: analysis.duplicates.size, skipped: job.skip_duplicates ? analysis.duplicates.size : 0, records: items.length, limitReached };
  await supabase.from("import_jobs").update({
    status: "imported", imported_at: new Date().toISOString(), stats: stats as unknown as NonNullable<Json>, error_report: failed.sort((a, b) => a.row - b.row).slice(0, 2000) as unknown as NonNullable<Json>,
  }).eq("id", job.id);
  revalidatePath(`/app/import/${job.id}`);
  revalidatePath("/app/import");
  return { ok: true, message: limitReached ? "import.doneLimit" : "import.done", data: { count: String(imported) } };
}

/** Rückgängig: angelegte Datensätze löschen. Kunden mit bereits aktiviertem App-Zugang bleiben erhalten. */
export async function undoImportAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const job = await loadJob(id.data);
  if (!job || job.status !== "imported") return { error: "errors.forbidden" };
  await requireImport(job.entity);
  if (!job.imported_at || Date.parse(job.imported_at) < new Date().getTime() - UNDO_DAYS * 86_400_000) return { error: "import.errors.undoExpired" };
  const supabase = await createClient();
  const { data: items } = await supabase.from("import_job_items").select("record_table, record_id").eq("job_id", job.id).limit(10000);
  let removed = 0, kept = 0;
  const ids = (t: string) => (items ?? []).filter((i) => i.record_table === t).map((i) => i.record_id);
  for (let i = 0; i < ids("body_measurements").length; i += 200) {
    const { count } = await supabase.from("body_measurements").delete({ count: "exact" }).in("id", ids("body_measurements").slice(i, i + 200));
    removed += count ?? 0;
  }
  for (let i = 0; i < ids("exercises").length; i += 200) {
    const chunk = ids("exercises").slice(i, i + 200);
    const { count, error } = await supabase.from("exercises").delete({ count: "exact" }).in("id", chunk);
    if (error) {
      // Bereits in Trainingsplänen verwendete Übungen werden archiviert statt gelöscht
      for (const e of chunk) {
        const r = await supabase.from("exercises").delete({ count: "exact" }).eq("id", e);
        if (r.error) { await supabase.from("exercises").update({ archived_at: new Date().toISOString() }).eq("id", e); kept++; } else removed += r.count ?? 0;
      }
    } else removed += count ?? 0;
  }
  for (const c of ids("clients")) {
    const { data: cl } = await supabase.from("clients").select("user_id").eq("id", c).maybeSingle();
    if (!cl) continue;
    if (cl.user_id) { kept++; continue; }
    const { error } = await supabase.rpc("delete_client", { p_client: c });
    if (error) kept++; else removed++;
  }
  const stats = { ...(job.stats as Record<string, unknown>), removed, kept };
  await supabase.from("import_jobs").update({ status: "undone", undone_at: new Date().toISOString(), stats: stats as unknown as NonNullable<Json> }).eq("id", job.id);
  revalidatePath(`/app/import/${job.id}`);
  revalidatePath("/app/import");
  return { ok: true, message: "import.undone", data: { removed: String(removed), kept: String(kept) } };
}

export async function deleteImportJobAction(form: FormData) {
  const id = uuid.parse(form.get("id"));
  const job = await loadJob(id);
  if (!job || job.status !== "draft") return;
  await requireImport(job.entity);
  const supabase = await createClient();
  await supabase.from("import_jobs").delete().eq("id", id);
  revalidatePath("/app/import");
  redirect("/app/import");
}
