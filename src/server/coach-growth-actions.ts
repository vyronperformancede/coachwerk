"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { demoBlocked } from "@/server/demo";
import type { ActionState } from "@/lib/action-state";

type Result = { ok: true } | { ok: false; error: string };

/** Warteliste: Platz anbieten (→ „kontaktiert“) oder Eintrag entfernen (→ „abgelehnt“). RLS prüft leads.manage. */
export async function updateWaitlistEntryAction(payload: unknown): Promise<Result> {
  const { membership } = await requirePermission("leads.manage");
  const p = z.object({ id: z.string().uuid(), to: z.enum(["contacted", "rejected"]) }).safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({ status: p.data.to }).eq("id", p.data.id)
    .eq("organization_id", membership.organizationId).eq("status", "waitlist");
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/app/warteliste");
  return { ok: true };
}

/** Kunden werben Kunden: Programm ein-/ausschalten und Belohnung festlegen. */
export async function saveClientReferralProgramAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return { error: demo.error };
  const { membership } = await requirePermission("leads.manage");
  if (membership.kind === "personal") return { error: "errors.forbidden" };
  const enabled = form.get("enabled") === "on";
  const p = z.string().trim().max(200).refine((v) => !/[<>]/.test(v)).safeParse(form.get("reward") ?? "");
  if (!p.success) return { error: "errors.validation" };
  const reward = p.data.length >= 3 ? p.data : null;
  if (enabled && !reward) return { error: "coachGrowth.referrals.rewardRequired" };
  const supabase = await createClient();
  const { error } = await supabase.from("client_referral_programs").upsert({ organization_id: membership.organizationId, enabled, reward }, { onConflict: "organization_id" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/kunden-werben");
  return { ok: true, message: enabled ? "coachGrowth.referrals.savedOn" : "coachGrowth.referrals.savedOff" };
}

/** Kunden werben Kunden: Belohnung als ausgegeben markieren (oder zurücknehmen). */
export async function toggleReferralRewardAction(payload: unknown): Promise<Result> {
  const { membership } = await requirePermission("leads.manage");
  const p = z.object({ id: z.string().uuid(), given: z.boolean() }).safeParse(payload);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.from("leads").update({ reward_given_at: p.data.given ? new Date().toISOString() : null })
    .eq("id", p.data.id).eq("organization_id", membership.organizationId).not("referral_code_id", "is", null);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/app/kunden-werben");
  return { ok: true };
}
