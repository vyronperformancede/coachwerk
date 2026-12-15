"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { OWN_CIRCUIT_LIMIT, ownCircuitSchema } from "@/lib/workout/own-circuit";

export type OwnCircuitResult = { ok: true; id: string } | { ok: false; error: string };

/** Eigenen Zirkel anlegen oder ändern. Kunde und Organisation kommen vom Server; RLS erlaubt nur eigene Zirkel. */
export async function saveOwnCircuitAction(payload: unknown): Promise<OwnCircuitResult> {
  const { membership, clientId, user } = await requireClient();
  if (!rateLimit(`own-circuit:${user.id}`, 30, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const parsed = ownCircuitSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "errors.validation" };
  const { id, name, config, exercises } = parsed.data;
  const supabase = await createClient();

  // Nur Übungen, die der Kunde sehen darf (Bibliothek + eigene Organisation)
  const ids = [...new Set(exercises.map((e) => e.exercise_id))];
  const { data: visible } = await supabase.from("exercises").select("id").in("id", ids)
    .or(`organization_id.is.null,organization_id.eq.${membership.organizationId}`);
  if ((visible ?? []).length !== ids.length) return { ok: false, error: "errors.validation" };

  const row = { name, config, exercises };
  if (id) {
    const { data, error } = await supabase.from("client_circuits").update(row).eq("id", id).eq("client_id", clientId).select("id").maybeSingle();
    if (error || !data) return { ok: false, error: "errors.generic" };
  } else {
    const { count } = await supabase.from("client_circuits").select("id", { count: "exact", head: true }).eq("client_id", clientId);
    if ((count ?? 0) >= OWN_CIRCUIT_LIMIT) return { ok: false, error: "circuit.own.limit" };
    const newId = crypto.randomUUID();
    const { error } = await supabase.from("client_circuits").insert({
      id: newId, organization_id: membership.organizationId, client_id: clientId, created_by: user.id, ...row,
    });
    if (error) return { ok: false, error: error.message.includes("own_circuit_limit") ? "circuit.own.limit" : "errors.generic" };
    revalidatePath("/kunde/training");
    return { ok: true, id: newId };
  }
  revalidatePath("/kunde/training");
  return { ok: true, id };
}

export async function deleteOwnCircuitAction(id: string): Promise<{ ok: boolean }> {
  const { clientId } = await requireClient();
  if (!z.string().uuid().safeParse(id).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("client_circuits").delete().eq("id", id).eq("client_id", clientId);
  revalidatePath("/kunde/training");
  return { ok: !error };
}
