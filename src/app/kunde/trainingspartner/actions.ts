"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
const KNOWN = ["personal_only", "invalid_code", "own_code", "already_partners", "partner_limit"];

function mapError(message: string): string {
  const known = KNOWN.find((k) => message.includes(k));
  return known ? `together.partner.errors.${known}` : "errors.generic";
}

async function requirePersonal() {
  const ctx = await requireClient();
  if (ctx.membership.kind !== "personal") throw new Error("forbidden");
  return ctx;
}

/** Einladungscode holen oder neu erzeugen. */
export async function partnerCodeAction(renew: unknown): Promise<Result<string>> {
  const { user } = await requirePersonal();
  if (!rateLimit(`partner-code:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.boolean().safeParse(renew);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("partner_my_code", { p_new: p.data });
  if (error || !data) return { ok: false, error: mapError(error?.message ?? "") };
  revalidatePath("/kunde/trainingspartner");
  return { ok: true, data };
}

/** Code eines anderen Selbst-Trackers einlösen (streng begrenzt gegen Durchprobieren). */
export async function acceptPartnerAction(code: unknown): Promise<Result> {
  const { user } = await requirePersonal();
  if (!rateLimit(`partner-accept:${user.id}`, 5, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.string().trim().toUpperCase().regex(/^[A-HJ-NP-Z2-9]{8}$/).safeParse(code);
  if (!p.success) return { ok: false, error: "together.partner.errors.invalid_code" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("partner_accept", { p_code: p.data });
  if (error) return { ok: false, error: mapError(error.message) };
  revalidatePath("/kunde/trainingspartner");
  return { ok: true };
}

export async function removePartnerAction(partner: unknown): Promise<Result> {
  const { user } = await requirePersonal();
  const p = z.string().uuid().safeParse(partner);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const [a, b] = [user.id, p.data].sort();
  const supabase = await createClient();
  const { error } = await supabase.from("training_partners").delete().eq("user_a", a).eq("user_b", b);
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/trainingspartner");
  return { ok: true };
}

export async function cheerPartnerAction(partner: unknown): Promise<Result> {
  const { user } = await requirePersonal();
  if (!rateLimit(`partner-cheer:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.string().uuid().safeParse(partner);
  if (!p.success) return { ok: false, error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("partner_cheer", { p_partner: p.data });
  if (error) return { ok: false, error: "errors.generic" };
  return { ok: true };
}
