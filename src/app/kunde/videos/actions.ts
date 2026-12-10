"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { deleteOwnFile } from "@/server/files";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();

/** Kunde reicht ein eigenes Video zur Technikanalyse ein (Coach wird benachrichtigt). */
export async function requestAnalysisAction(input: { title: string; note: string; videoFileId: string }): Promise<ActionState> {
  const { membership, clientId } = await requireClient();
  const parsed = z.object({ title: z.string().trim().min(1).max(160), note: z.string().trim().max(2000), videoFileId: uuid }).safeParse(input);
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("video_analyses").insert({
    id: crypto.randomUUID(), organization_id: membership.organizationId, client_id: clientId, title: parsed.data.title,
    client_note: parsed.data.note || null, video_file_id: parsed.data.videoFileId, status: "requested",
  });
  if (error) {
    await deleteOwnFile(supabase, parsed.data.videoFileId);
    return { error: "errors.forbidden" };
  }
  revalidatePath("/kunde/videos");
  return { ok: true };
}

export async function withdrawRequestAction(form: FormData) {
  await requireClient();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  const { data } = await supabase.from("video_analyses").delete().eq("id", id).eq("status", "requested").select("video_file_id");
  if (data?.[0]) await deleteOwnFile(supabase, data[0].video_file_id);
  revalidatePath("/kunde/videos");
}
