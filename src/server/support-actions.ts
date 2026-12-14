"use server";

import { demoBlocked } from "@/server/demo";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireStaff, requireSuperAdmin, requireUser } from "@/server/auth";
import { createTranslator } from "@/i18n/translate";
import { messagesFor } from "@/i18n/dictionaries";
import { publicEnv } from "@/lib/env";
import type { ActionState } from "@/lib/action-state";
import { TICKET_CATEGORIES } from "@/lib/support";


const rpcError = (msg: string) =>
  msg.includes("rate_limited") ? "errors.rateLimited" : msg.includes("ticket_closed") ? "support.errors.closed" : "errors.generic";

/** Neues Support-Ticket (Team-Mitglieder; Zuordnung zur aktiven Organisation). */
export async function createTicketAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership } = await requireStaff();
  const parsed = z.object({
    category: z.enum(TICKET_CATEGORIES),
    priority: z.enum(["low", "normal", "high"]),
    subject: z.string().trim().min(3).max(150),
    body: z.string().trim().min(1).max(5000),
    withFiles: z.enum(["0", "1"]).default("0"),
  }).safeParse({ category: form.get("category"), priority: form.get("priority"), subject: form.get("subject"), body: form.get("body"), withFiles: form.get("withFiles") ?? "0" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  // Nachrichten-ID vorab erzeugen: Anhänge werden danach im Browser an genau diese Nachricht gehängt
  const messageId = randomUUID();
  const { data, error } = await supabase.rpc("create_support_ticket", {
    p_org: membership.organizationId, p_category: parsed.data.category, p_priority: parsed.data.priority,
    p_subject: parsed.data.subject, p_body: parsed.data.body, p_message: messageId,
  });
  if (error || !data) return { error: rpcError(error?.message ?? "") };
  revalidatePath("/app/support");
  if (parsed.data.withFiles === "1") return { ok: true, data: { ticketId: data, messageId } };
  redirect(`/app/support/${data}`);
}

const replySchema = z.object({ ticketId: z.uuid(), body: z.string().trim().min(1).max(5000) });
const withFiles = (form: FormData) => form.get("withFiles") === "1";

/** Antwort des Erstellers. */
export async function replyTicketAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  await requireUser();
  const parsed = replySchema.safeParse({ ticketId: form.get("ticketId"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const messageId = randomUUID();
  const { error } = await supabase.rpc("reply_support_ticket", { p_ticket: parsed.data.ticketId, p_body: parsed.data.body, p_message: messageId });
  if (error) return { error: rpcError(error.message) };
  revalidatePath(`/app/support/${parsed.data.ticketId}`);
  return { ok: true, message: "support.replySent", ...(withFiles(form) ? { data: { ticketId: parsed.data.ticketId, messageId } } : {}) };
}

/** Antwort des Plattform-Supports; der Ersteller erhält eine E-Mail mit generischem Betreff und ohne Inhalt. */
export async function adminReplyTicketAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = replySchema.safeParse({ ticketId: form.get("ticketId"), body: form.get("body") });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const messageId = randomUUID();
  const { data: notify, error } = await supabase.rpc("reply_support_ticket", { p_ticket: parsed.data.ticketId, p_body: parsed.data.body, p_message: messageId });
  if (error) return { error: rpcError(error.message) };
  if (notify) {
    const { data: ticket } = await supabase.from("support_tickets").select("created_by, organization_id").eq("id", parsed.data.ticketId).single();
    if (ticket) {
      // Systemprozess nach Rechteprüfung (Super-Admin + RPC): E-Mail-Ausgang ist nur für service_role beschreibbar
      const service = createServiceClient();
      const { data: profile } = await service.from("profiles").select("locale").eq("id", ticket.created_by).maybeSingle();
      const t = createTranslator(messagesFor(profile?.locale));
      const url = `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/app/support/${parsed.data.ticketId}`;
      await service.from("email_outbox").insert({
        organization_id: ticket.organization_id, to_user_id: ticket.created_by, subject_key: "emails.support.subject",
        body: t("emails.support.body", { url }),
      });
    }
  }
  revalidatePath(`/admin/support/${parsed.data.ticketId}`);
  return { ok: true, message: "support.replySent", ...(withFiles(form) ? { data: { ticketId: parsed.data.ticketId, messageId } } : {}) };
}

export async function adminUpdateTicketAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireSuperAdmin();
  const parsed = z.object({
    ticketId: z.uuid(),
    status: z.enum(["open", "in_progress", "waiting", "resolved", "closed"]),
    priority: z.enum(["low", "normal", "high", "urgent"]),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("support_tickets").update({ status: parsed.data.status, priority: parsed.data.priority }).eq("id", parsed.data.ticketId);
  if (error) return { error: "errors.generic" };
  revalidatePath(`/admin/support/${parsed.data.ticketId}`);
  revalidatePath("/admin/support");
  return { ok: true, message: "common.savedSuccess" };
}
