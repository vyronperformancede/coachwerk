"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { Json } from "@/lib/supabase/database.types";

const answerValue = z.union([z.number().finite(), z.string().max(4000), z.boolean(), z.array(z.string().max(80)).max(20), z.null()]);
const payloadSchema = z.object({
  checkinId: z.string().uuid(),
  answers: z.record(z.string().regex(/^[a-z0-9_]{1,40}$/), answerValue),
  note: z.string().max(4000),
  callRequested: z.boolean(),
  final: z.boolean(),
});

export type SaveResult = { ok: true } | { ok: false; error: string; field?: string };

/** Entwurf speichern oder einreichen; Validierung gegen den Fragen-Snapshot erfolgt in der Datenbank. */
export async function saveCheckinAction(payload: unknown): Promise<SaveResult> {
  await requireClient();
  const parsed = payloadSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const p = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_checkin", {
    p_checkin: p.checkinId, p_answers: p.answers as unknown as Json, p_note: p.note, p_call_requested: p.callRequested, p_final: p.final,
  });
  if (error) {
    const m = /answer_(required|range|invalid):([a-z0-9_]+)/.exec(error.message);
    if (m) return { ok: false, error: m[1] === "required" ? "checkinClient.missing" : m[1] === "range" ? "checkinClient.errorRange" : "errors.validation", field: m[2] };
    if (error.message.includes("checkin_locked")) return { ok: false, error: "checkinClient.locked" };
    if (error.message.includes("file_not_allowed")) return { ok: false, error: "files.errorType" };
    return { ok: false, error: "errors.generic" };
  }
  revalidatePath("/kunde/check-ins");
  revalidatePath(`/kunde/check-ins/${p.checkinId}`);
  revalidatePath("/kunde");
  return { ok: true };
}
