"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadOrgTimezone } from "@/server/messaging";
import { zonedToUtc } from "@/lib/calendar";
import type { ActionState } from "@/lib/action-state";

const schema = z.object({
  body: z.string().trim().min(1).max(4000),
  audience: z.string().regex(/^(all|group:[0-9a-f-]{36})$/),
  when: z.enum(["now", "later"]),
  scheduledAt: z.string().optional(),
});

/** Rundnachricht anlegen: sofort zustellen oder einplanen. Rechte und Empfänger prüft die Datenbank-RPC. */
export async function createBroadcastAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership } = await requirePermission("messages.use");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "broadcasts.errors.validation" };
  const { body, audience, when, scheduledAt } = parsed.data;
  const groupId = audience.startsWith("group:") ? audience.slice(6) : null;

  let at: Date | null = null;
  if (when === "later") {
    const tz = await loadOrgTimezone(membership.organizationId);
    at = scheduledAt ? zonedToUtc(scheduledAt, tz) : null;
    if (!at || at.getTime() < Date.now() + 60_000 || at.getTime() > Date.now() + 90 * 86_400_000) return { error: "broadcasts.errors.schedule" };
  }

  const supabase = await createClient();
  const count = await supabase.rpc("broadcast_recipient_count", {
    p_org: membership.organizationId, p_audience: groupId ? "group" : "all", p_group: groupId as string,
  });
  if (count.error) return { error: "errors.forbidden" };
  if (!count.data) return { error: "broadcasts.errors.noRecipients" };

  const { data: id, error } = await supabase.rpc("create_broadcast", {
    p_org: membership.organizationId, p_body: body, p_audience: groupId ? "group" : "all",
    p_group: groupId as string, p_scheduled_at: (at?.toISOString() ?? null) as string,
  });
  if (error) {
    if (error.message.includes("rate_limited")) return { error: "broadcasts.errors.rateLimited" };
    if (error.message.includes("invalid_schedule")) return { error: "broadcasts.errors.schedule" };
    if (error.message.includes("invalid_")) return { error: "broadcasts.errors.validation" };
    return { error: "errors.forbidden" };
  }
  revalidatePath("/app/nachrichten/rundnachrichten");
  revalidatePath("/app/nachrichten");
  if (at) return { ok: true, message: "broadcasts.scheduled" };
  const { data: sent } = await supabase.from("message_broadcasts").select("recipient_count").eq("id", id as string).maybeSingle();
  return { ok: true, message: "broadcasts.sent", data: { count: String(sent?.recipient_count ?? 0) } };
}

export async function cancelBroadcastAction(form: FormData) {
  await requirePermission("messages.use");
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.rpc("cancel_broadcast", { p_id: id.data });
  revalidatePath("/app/nachrichten/rundnachrichten");
}
