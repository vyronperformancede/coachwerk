"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  due_at: z.string().optional().transform((v) => (v ? new Date(`${v}T12:00:00`).toISOString() : null)),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  audience: z.enum(["team", "client"]).default("team"),
  client_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
});

export async function createTaskAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requireStaff();
  const parsed = taskSchema.safeParse({
    title: form.get("title"), due_at: form.get("due_at") || undefined, priority: form.get("priority") || undefined,
    audience: form.get("audience") || undefined, client_id: form.get("client_id") || undefined,
  });
  if (!parsed.success) return { error: "errors.validation" };
  if (parsed.data.audience === "client" && !parsed.data.client_id) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("tasks").insert({
    ...parsed.data, organization_id: membership.organizationId, created_by: user.id,
    assignee_user_id: parsed.data.audience === "team" ? user.id : null,
  });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/aufgaben");
  if (parsed.data.client_id) revalidatePath(`/app/kunden/${parsed.data.client_id}`);
  revalidatePath("/app");
  return { ok: true };
}

export async function toggleTaskAction(form: FormData) {
  await requireStaff();
  const id = z.string().uuid().parse(form.get("id"));
  const done = form.get("done") === "1";
  const supabase = await createClient();
  const { data } = await supabase.from("tasks")
    .update({ status: done ? "done" : "open", completed_at: done ? new Date().toISOString() : null })
    .eq("id", id).select("client_id").maybeSingle();
  revalidatePath("/app/aufgaben");
  revalidatePath("/app");
  if (data?.client_id) revalidatePath(`/app/kunden/${data.client_id}`);
}
