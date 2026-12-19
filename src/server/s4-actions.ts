"use server";

import { randomBytes, createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient, requireUser } from "@/server/auth";
import { demoBlocked } from "@/server/demo";
import { rateLimit } from "@/lib/rate-limit";
import { publicEnv } from "@/lib/env";

type Result = { ok: true; count?: number; url?: string } | { ok: false; error: string };
const uuid = z.string().uuid();

function revalidateSettings() {
  revalidatePath("/kunde/einstellungen");
  revalidatePath("/app/einstellungen");
  revalidatePath("/sicherheit");
}

/* ---------- Angemeldete Geräte ---------- */

/** Ein anderes Gerät abmelden (Sitzung wird gelöscht; der Browser dort ist spätestens nach 15 Minuten abgemeldet). */
export async function revokeDeviceAction(sessionId: unknown): Promise<Result> {
  const id = uuid.safeParse(sessionId);
  if (!id.success) return { ok: false, error: "errors.validation" };
  const user = await requireUser();
  const blocked = await demoBlocked();
  if (blocked) return blocked;
  if (!rateLimit(`device-revoke:${user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const { error } = await (await createClient()).rpc("revoke_device", { p_session: id.data });
  if (error) return { ok: false, error: error.message.includes("current_session") ? "sAll.devices.errors.current" : "errors.forbidden" };
  revalidateSettings();
  return { ok: true };
}

/** Alle anderen Geräte abmelden – nützlich nach einem verlorenen Handy oder einer fremden Anmeldung. */
export async function revokeOtherDevicesAction(): Promise<Result> {
  const user = await requireUser();
  const blocked = await demoBlocked();
  if (blocked) return blocked;
  if (!rateLimit(`device-revoke-all:${user.id}`, 5, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const { data, error } = await (await createClient()).rpc("revoke_other_devices");
  if (error) return { ok: false, error: "errors.forbidden" };
  revalidateSettings();
  return { ok: true, count: data ?? 0 };
}

/* ---------- Fortschritt mit Familie teilen ---------- */

const shareSchema = z.object({
  label: z.string().trim().min(1).max(40),
  displayName: z.string().trim().max(40).default(""),
  weight: z.boolean(),
  workouts: z.boolean(),
  streak: z.boolean(),
  activities: z.boolean(),
  days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(365), z.null()]),
}).refine((v) => v.weight || v.workouts || v.streak || v.activities, { message: "nothing" });

/**
 * Lese-Link für Familie oder Freunde anlegen. Der Link wird nur einmal angezeigt; gespeichert wird nur sein Hash.
 */
export async function createFamilyShareAction(payload: unknown): Promise<Result> {
  const p = shareSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues.some((i) => i.message === "nothing") ? "sAll.family.errors.nothing" : "errors.validation" };
  const { user, clientId } = await requireClient();
  if (!rateLimit(`family-share:${user.id}`, 10, 60_000)) return { ok: false, error: "errors.rateLimited" };
  const token = randomBytes(24).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  const { error } = await (await createClient()).rpc("create_progress_share", {
    p_client: clientId, p_token_hash: hash, p_label: p.data.label, p_display_name: p.data.displayName,
    p_weight: p.data.weight, p_workouts: p.data.workouts, p_streak: p.data.streak, p_activities: p.data.activities,
    p_days: p.data.days as number,
  });
  if (error) return { ok: false, error: error.message.includes("limit_reached") ? "sAll.family.errors.limit" : "errors.forbidden" };
  revalidatePath("/kunde/fortschritt/familie");
  return { ok: true, url: `${publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/familie/${token}` };
}

export async function revokeFamilyShareAction(id: unknown): Promise<Result> {
  const p = uuid.safeParse(id);
  if (!p.success) return { ok: false, error: "errors.validation" };
  await requireClient();
  const { data, error } = await (await createClient()).rpc("revoke_progress_share", { p_id: p.data });
  if (error || !data) return { ok: false, error: "errors.forbidden" };
  revalidatePath("/kunde/fortschritt/familie");
  return { ok: true };
}
