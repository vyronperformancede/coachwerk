"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth";
import { deleteOwnFile } from "@/server/files";
import { TOUR_KINDS } from "@/lib/tour";

/** Profilbild entfernen (Kunde selbst oder Team mit clients.manage – geprüft in set_client_avatar). */
export async function removeClientAvatarAction(clientId: string): Promise<{ ok: boolean; error?: string }> {
  await requireUser();
  const id = z.string().uuid().safeParse(clientId);
  if (!id.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data: old, error } = await supabase.rpc("set_client_avatar", { p_client: id.data, p_file: null as unknown as string });
  if (error) return { ok: false, error: "errors.forbidden" };
  if (old) await deleteOwnFile(supabase, old);
  revalidatePath("/app/kunden");
  revalidatePath("/kunde", "layout");
  return { ok: true };
}

/** Einführungstour als gesehen merken (abgeschlossen oder übersprungen). */
export async function markTourSeenAction(kind: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  const parsed = z.enum(TOUR_KINDS).safeParse(kind);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("tours_seen").eq("id", user.id).maybeSingle();
  const seen = data?.tours_seen ?? [];
  if (seen.includes(parsed.data)) return { ok: true };
  const { error } = await supabase.from("profiles").update({ tours_seen: [...seen, parsed.data] }).eq("id", user.id);
  return { ok: !error };
}
