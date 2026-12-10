"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { checkinPayload } from "@/lib/studio";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();

function mapError(message?: string): string {
  const m = message ?? "";
  if (m.includes("class_full")) return "studio.errors.full";
  if (m.includes("class_started")) return "studio.errors.started";
  if (m.includes("cancel_deadline")) return "studio.errors.cancelDeadline";
  if (m.includes("rate_limited")) return "errors.rateLimited";
  if (m.includes("not_found")) return "errors.notFound";
  return "errors.generic";
}

export async function bookClassAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  const id = uuid.safeParse(form.get("class"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("book_class", { p_class: id.data });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/kunde/studio");
  return { ok: true, message: data === "waitlist" ? "studio.onWaitlist" : "studio.booked" };
}

export async function cancelBookingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  const id = uuid.safeParse(form.get("class"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_class_booking", { p_class: id.data });
  if (error) return { error: mapError(error.message) };
  revalidatePath("/kunde/studio");
  return { ok: true, message: "studio.bookingCancelled" };
}

/** Einmal-Token erzeugen: Klartext nur im QR-Code beim Kunden, in der Datenbank nur der Hash. */
export async function createCheckinCodeAction(): Promise<{ ok: true; payload: string; expiresAt: string } | { ok: false; error: string }> {
  const { user, membership } = await requireClient();
  if (!rateLimit(`checkin-code:${user.id}`, 20, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };
  const token = randomBytes(24).toString("base64url");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_checkin_token", { p_org: membership.organizationId, p_hash: createHash("sha256").update(token).digest("hex") });
  if (error || !data) return { ok: false, error: mapError(error?.message) };
  return { ok: true, payload: checkinPayload(token), expiresAt: data as string };
}
