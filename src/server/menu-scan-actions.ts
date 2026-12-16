"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { demoBlocked } from "@/server/demo";
import { generateMenuEstimates } from "@/server/ai";
import { loadDayGoalsAndEaten, menuScanStatus } from "@/server/menu-scan";
import { getT } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { isoDateInTz } from "@/lib/training-schedule";
import { DIETS, MEAL_SHARES, MENU_MAX_PHOTOS, mealTarget, menuSystemPrompt, menuUserText, normalizeMenuOutput, type MenuResult } from "@/lib/ai/menu-prompt";
import type { ActionState } from "@/lib/action-state";

export type MenuScanResult = { ok: true; result: MenuResult; remainingScans: number } | { ok: false; error: string };

const IMAGE_EDGE = 1600;
const MAX_BYTES = 4 * 1024 * 1024;
const optionsSchema = z.object({
  diets: z.array(z.enum(DIETS)).max(DIETS.length),
  share: z.enum(MEAL_SHARES),
});

/**
 * Speisekarte auswerten: Fotos (max. 2) + Restwerte des heutigen Tages → geschätzte Nährwerte je Gericht, sortiert nach Passung.
 * Es wird nichts gespeichert; ins Tagebuch kommt ein Gericht nur, wenn die Person es selbst einträgt.
 */
export async function scanMenuAction(form: FormData): Promise<MenuScanResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user, membership, clientId } = await requireClient();
  const status = await menuScanStatus(membership.organizationId);
  if (status.state === "no_consent") return { ok: false, error: "menuScan.errors.noConsent" };
  if (status.state === "limit") return { ok: false, error: "menuScan.errors.limit" };
  if (status.state !== "ready") return { ok: false, error: "menuScan.errors.unavailable" };

  const opts = optionsSchema.safeParse({ diets: form.getAll("diet"), share: form.get("share") ?? "last" });
  if (!opts.success) return { ok: false, error: "errors.validation" };
  const files = form.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length < 1 || files.length > MENU_MAX_PHOTOS) return { ok: false, error: "menuScan.errors.photoMissing" };
  if (files.some((f) => f.size > MAX_BYTES)) return { ok: false, error: "files.errorSize" };
  if (!rateLimit(`ai-menu:${user.id}`, 5, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };

  // Fotos neu kodieren (entfernt EXIF/Standort, begrenzt die Größe); nur echte Bilder werden angenommen
  const images: { base64: string; mediaType: "image/jpeg" }[] = [];
  for (const f of files) {
    try {
      const buf = await sharp(new Uint8Array(await f.arrayBuffer()), { failOn: "error", limitInputPixels: 80_000_000 }).rotate()
        .resize({ width: IMAGE_EDGE, height: IMAGE_EDGE, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer();
      images.push({ base64: buf.toString("base64"), mediaType: "image/jpeg" });
    } catch {
      return { ok: false, error: "files.errorType" };
    }
  }

  const today = isoDateInTz(new Date());
  const { goals, eaten } = await loadDayGoalsAndEaten(clientId, today);
  const target = mealTarget(goals, eaten, opts.data.share);

  // Limit atomar verbrauchen (prüft Schalter, Tarif, Testzeitraum und Einwilligung erneut)
  const { data: consumed, error: consumeError } = await createServiceClient().rpc("menu_scan_consume", { p_org: membership.organizationId, p_user: user.id });
  if (consumeError) return { ok: false, error: "errors.generic" };
  if (consumed === "limit") return { ok: false, error: "menuScan.errors.limit" };
  if (consumed === "no_consent") return { ok: false, error: "menuScan.errors.noConsent" };
  if (consumed !== "ok") return { ok: false, error: "menuScan.errors.unavailable" };

  const { locale } = await getT();
  const res = await generateMenuEstimates(menuSystemPrompt(locale), menuUserText(target, opts.data.diets), images);
  if (!res.ok) return { ok: false, error: res.error === "refused" ? "menuScan.errors.refused" : res.error === "invalid_output" ? "menuScan.errors.unreadable" : "menuScan.errors.provider" };
  if (!res.data.is_menu) return { ok: false, error: "menuScan.errors.notMenu" };
  const result = normalizeMenuOutput(res.data, target, opts.data.diets);
  if (!result.dishes.length) return { ok: false, error: "menuScan.errors.unreadable" };
  return { ok: true, result, remainingScans: Math.max(0, status.limit - status.used - 1) };
}

/** Einwilligung in den Speisekarten-Scanner (freiwillig, jederzeit widerrufbar). */
export async function grantMenuScanConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireClient();
  if (form.get("accept") !== "on") return { error: "ai.consent.acceptRequired" };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_menu_scan")
    .not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return { error: "errors.generic" };
  const { error } = await supabase.from("consent_records").insert({ user_id: user.id, organization_id: null, consent_document_id: doc.id, granted: true, source: "web" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung");
  revalidatePath("/kunde/einstellungen");
  return { ok: true };
}
