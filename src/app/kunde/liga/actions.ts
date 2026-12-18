"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";

type Result = { ok: true } | { ok: false; error: string };
const KNOWN = ["nickname_taken", "nickname_invalid"];

/** Wochen-Liga beitreten oder Spitznamen ändern (Pool ergibt sich aus dem aktuellen Bereich). */
export async function joinLeagueAction(nickname: unknown): Promise<Result> {
  const { membership, user } = await requireClient();
  if (!rateLimit(`league:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const p = z.string().trim().min(2).max(24).regex(/^[^<>]+$/).safeParse(nickname);
  if (!p.success) return { ok: false, error: "together.league.errors.nickname_invalid" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("league_join", { p_org: membership.organizationId, p_nickname: p.data });
  if (error) {
    const known = KNOWN.find((k) => error.message.includes(k));
    return { ok: false, error: known ? `together.league.errors.${known}` : "errors.generic" };
  }
  revalidatePath("/kunde/liga");
  return { ok: true };
}

export async function leaveLeagueAction(): Promise<Result> {
  const { user } = await requireClient();
  if (!rateLimit(`league:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("league_leave");
  if (error) return { ok: false, error: "errors.generic" };
  revalidatePath("/kunde/liga");
  return { ok: true };
}
