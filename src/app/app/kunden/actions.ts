"use server";

import { demoBlocked } from "@/server/demo";

import { createHash, randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { emailInvitation } from "@/server/invitation-email";
import { parseCsv } from "@/lib/csv";
import { CLIENT_STATUSES, clientSchema } from "@/lib/validation/clients";
import { requirePermission, requireStaff } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import { planLimitError } from "@/lib/plan-limits";

const CLIENT_FIELDS = ["first_name", "last_name", "email", "phone", "coaching_start", "coaching_end", "follow_up_at", "birth_date", "goals", "training_experience", "tags"] as const;

function readClientForm(form: FormData) {
  return Object.fromEntries(CLIENT_FIELDS.map((k) => [k, (form.get(k) as string | null) ?? undefined]));
}

function zodToFieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const f = String(i.path[0]);
    out[f] = f === "email" ? "errors.invalidEmail" : f === "first_name" ? "errors.nameRequired" : "errors.validation";
  }
  return out;
}

export async function createClientAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("clients.manage");
  const raw = readClientForm(form);
  const parsed = clientSchema.safeParse(raw);
  if (!parsed.success) return { error: "errors.validation", fieldErrors: zodToFieldErrors(parsed.error), data: raw as Record<string, string> };

  const supabase = await createClient();
  // ID clientseitig erzeugen: Ein Coach mit "view_assigned" sieht den Datensatz
  // erst nach der Zuweisung, daher kein INSERT ... RETURNING.
  const id = randomUUID();
  const { error } = await supabase
    .from("clients")
    .insert({ ...parsed.data, id, organization_id: membership.organizationId, created_by: user.id, status: "invited" });
  if (error) {
    if (error.code === "23505") return { error: "errors.validation", fieldErrors: { email: "errors.validation" }, data: raw as Record<string, string> };
    if (planLimitError(error.message)) return { error: planLimitError(error.message)!, data: raw as Record<string, string> };
    return { error: "errors.generic", data: raw as Record<string, string> };
  }
  // Anlegender Coach wird primär zugewiesen
  await supabase.from("coach_client_assignments").insert({
    organization_id: membership.organizationId, client_id: id, member_id: membership.memberId, is_primary: true,
  });
  revalidatePath("/app/kunden");
  redirect(`/app/kunden/${id}?created=1`);
}

export async function updateClientAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("clients.manage");
  const id = z.string().uuid().parse(form.get("id"));
  const raw = readClientForm(form);
  const parsed = clientSchema.safeParse(raw);
  if (!parsed.success) return { error: "errors.validation", fieldErrors: zodToFieldErrors(parsed.error) };
  const supabase = await createClient();
  const { data, error } = await supabase.from("clients").update(parsed.data).eq("id", id).select("id");
  if (error || !data?.length) return { error: planLimitError(error?.message) ?? (error?.code === "23505" ? "errors.validation" : "errors.forbidden") };
  revalidatePath(`/app/kunden/${id}`);
  return { ok: true, message: "common.savedSuccess" };
}

export async function setClientStatusAction(form: FormData) {
  await requirePermission("clients.manage");
  const id = z.string().uuid().parse(form.get("id"));
  const status = z.enum(CLIENT_STATUSES).parse(form.get("status"));
  const supabase = await createClient();
  const { error } = await supabase
    .from("clients")
    .update({ status, archived_at: status === "archived" ? new Date().toISOString() : null })
    .eq("id", id);
  revalidatePath(`/app/kunden/${id}`);
  revalidatePath("/app/kunden");
  // Tariflimit (z. B. Reaktivierung über dem Kundenlimit) sichtbar machen
  if (error && planLimitError(error.message)) redirect(`/app/kunden/${id}?limit=1`);
}

export async function addNoteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requireStaff();
  const clientId = z.string().uuid().parse(form.get("clientId"));
  const body = z.string().trim().min(1).max(10_000).safeParse(form.get("body"));
  if (!body.success) return { error: "errors.validation" };
  const visibility = form.get("visibility") === "shared" ? "shared" : "internal";
  const supabase = await createClient();
  const { error } = await supabase.from("client_notes").insert({
    organization_id: membership.organizationId, client_id: clientId, author_id: user.id, visibility, body: body.data,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath(`/app/kunden/${clientId}`);
  return { ok: true };
}

export async function deleteNoteAction(form: FormData) {
  await requireStaff();
  const id = z.string().uuid().parse(form.get("id"));
  const clientId = z.string().uuid().parse(form.get("clientId"));
  const supabase = await createClient();
  await supabase.from("client_notes").delete().eq("id", id);
  revalidatePath(`/app/kunden/${clientId}`);
}

/** Erzeugt einen Einladungslink (Token wird nur gehasht gespeichert). */
export async function inviteClientAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership, user } = await requirePermission("clients.manage");
  const clientId = z.string().uuid().parse(form.get("clientId"));
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, email, user_id").eq("id", clientId).single();
  if (!client) return { error: "errors.forbidden" };
  if (!client.email) return { error: "clients.noEmail" };

  // Offene Einladungen für diesen Kunden widerrufen
  await supabase.from("invitations").update({ revoked_at: new Date().toISOString() })
    .eq("client_id", clientId).is("accepted_at", null).is("revoked_at", null);

  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 7 * 86_400_000);
  const { error } = await supabase.from("invitations").insert({
    organization_id: membership.organizationId,
    email: client.email,
    role: "client",
    client_id: clientId,
    token_hash: createHash("sha256").update(token).digest("hex"),
    invited_by: user.id,
    expires_at: expiresAt.toISOString(),
  });
  if (error) return { error: "errors.generic" };
  const link = `${publicEnv.NEXT_PUBLIC_SITE_URL}/einladung/${token}`;
  const emailed = await emailInvitation({
    organizationId: membership.organizationId, organizationName: membership.organizationName,
    email: client.email, link, expiresAt, kind: "client",
  });
  revalidatePath(`/app/kunden/${clientId}`);
  return { ok: true, data: { link, emailedTo: emailed ? client.email : "" } };
}

const csvRow = z.object({
  first_name: z.string().trim().min(1).max(80),
  last_name: z.string().trim().max(80).default(""),
  email: z.string().trim().toLowerCase().email().max(254).optional().or(z.literal("").transform(() => undefined)),
  phone: z.string().trim().max(40).optional(),
  coaching_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
  coaching_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
  tags: z.string().optional(),
});

/** CSV-Import mit Validierung. Mode "preview" prüft nur, "import" schreibt. */
export async function importClientsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("clients.manage");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "errors.validation" };
  if (file.size > 1_000_000) return { error: "clients.csv.tooMany" };
  const rows = parseCsv(await file.text());
  if (rows.length < 2) return { error: "errors.validation" };
  if (rows.length > 501) return { error: "clients.csv.tooMany" };

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const valid: z.infer<typeof csvRow>[] = [];
  const errors: string[] = [];
  rows.slice(1).forEach((cells, idx) => {
    const obj = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
    const parsed = csvRow.safeParse(obj);
    if (parsed.success) valid.push(parsed.data);
    else errors.push(`${idx + 2}: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  });

  if (form.get("mode") !== "import") {
    return { ok: true, data: { valid: String(valid.length), invalid: String(errors.length), errors: errors.slice(0, 20).join("\n") } };
  }
  if (valid.length === 0) return { error: "errors.validation" };
  const supabase = await createClient();
  let imported = 0;
  for (const r of valid) {
    const id = randomUUID();
    const { error } = await supabase.from("clients").insert({
      id,
      organization_id: membership.organizationId,
      created_by: user.id,
      status: "invited",
      first_name: r.first_name,
      last_name: r.last_name,
      email: r.email ?? null,
      phone: r.phone || null,
      coaching_start: r.coaching_start ?? null,
      coaching_end: r.coaching_end ?? null,
      tags: (r.tags ?? "").split(/[,|]/).map((s) => s.trim()).filter(Boolean).slice(0, 20),
    });
    if (error && planLimitError(error.message)) break;
    if (!error) {
      imported++;
      await supabase.from("coach_client_assignments").insert({ organization_id: membership.organizationId, client_id: id, member_id: membership.memberId, is_primary: true });
    }
  }
  revalidatePath("/app/kunden");
  return { ok: true, message: "clients.csv.done", data: { count: String(imported), imported: "1" } };
}

/** Kunde endgültig löschen (Recht clients.delete): Datenbank per RPC (Kaskade + Audit), danach Dateien im privaten Speicher. */
export async function deleteClientAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("clients.delete");
  const parsed = z.object({ id: z.uuid(), confirm: z.string().trim() }).safeParse({ id: form.get("id"), confirm: form.get("confirm") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("first_name, last_name").eq("id", parsed.data.id).eq("organization_id", membership.organizationId).maybeSingle();
  if (!client) return { error: "errors.forbidden" };
  const fullName = `${client.first_name} ${client.last_name ?? ""}`.trim();
  if (parsed.data.confirm.toLowerCase() !== fullName.toLowerCase()) return { error: "clients.delete.confirmMismatch" };
  const { data: paths, error } = await supabase.rpc("delete_client", { p_client: parsed.data.id });
  if (error) return { error: error.message.includes("invoices_retained") ? "clients.delete.invoicesRetained" : "errors.forbidden" };
  // Speicherobjekte entfernen (nach erfolgreicher Rechteprüfung in der DB; Service-Role nur für den Speicher)
  const byBucket = new Map<string, string[]>();
  for (const p of paths ?? []) byBucket.set(p.bucket, [...(byBucket.get(p.bucket) ?? []), p.path]);
  const service = createServiceClient();
  for (const [bucket, list] of byBucket) {
    for (let i = 0; i < list.length; i += 100) await service.storage.from(bucket).remove(list.slice(i, i + 100));
  }
  revalidatePath("/app/kunden");
  redirect("/app/kunden?geloescht=1");
}

/** Kundenübergabe (clients.reassign): Coach wechseln, Co-Coach hinzufügen oder entfernen. Rechteprüfung zusätzlich in der DB. */
export async function reassignClientAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("clients.reassign");
  const parsed = z.object({ clientId: z.uuid(), memberId: z.uuid(), mode: z.enum(["transfer", "add", "remove"]) })
    .safeParse({ clientId: form.get("clientId"), memberId: form.get("memberId"), mode: form.get("mode") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("reassign_client", { p_client: parsed.data.clientId, p_member: parsed.data.memberId, p_mode: parsed.data.mode });
  if (error) return { error: error.message.includes("inactive_member") || error.message.includes("invalid_member") ? "clients.handover.invalidMember" : "errors.forbidden" };
  revalidatePath(`/app/kunden/${parsed.data.clientId}`);
  return { ok: true };
}
