"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { demoBlocked } from "@/server/demo";
import { generateFridgeRecipes } from "@/server/ai";
import { fridgeRecipeStatus } from "@/server/fridge-recipe";
import { loadDayGoalsAndEaten } from "@/server/menu-scan";
import { getT } from "@/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { isoDateInTz } from "@/lib/training-schedule";
import { DIETS, MEAL_SHARES, mealTarget } from "@/lib/ai/menu-prompt";
import {
  FRIDGE_EXTRA_MAX, FRIDGE_MAX_INGREDIENTS, FRIDGE_MAX_PHOTOS, FRIDGE_TIMES, cleanExtra, cleanIngredients, fridgeSystemPrompt, fridgeUserText,
  normalizeFridgeOutput, type FridgeResult,
} from "@/lib/ai/fridge-prompt";
import type { ActionState } from "@/lib/action-state";

export type FridgeActionResult = { ok: true; result: FridgeResult; remainingScans: number } | { ok: false; error: string };

const IMAGE_EDGE = 1600;
const MAX_BYTES = 4 * 1024 * 1024;
const optionsSchema = z.object({
  diets: z.array(z.enum(DIETS)).max(DIETS.length),
  share: z.enum(MEAL_SHARES),
  time: z.enum(FRIDGE_TIMES),
  extra: z.string().max(FRIDGE_EXTRA_MAX * 2),
  ingredients: z.array(z.string().max(120)).max(FRIDGE_MAX_INGREDIENTS * 2),
});

/**
 * Rezepte vorschlagen: Fotos (max. 3) und/oder eine geprüfte Zutatenliste + Restwerte des heutigen Tages.
 * Modus „Fotos“: Fotos (+ optional eingetippte Zutaten). Modus „Liste“ (Neu vorschlagen): nur die geprüfte Zutatenliste, kein Foto.
 * Es wird nichts gespeichert; ins Tagebuch kommt ein Rezept nur, wenn die Person es selbst einträgt.
 */
export async function suggestFridgeRecipesAction(form: FormData): Promise<FridgeActionResult> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user, membership, clientId } = await requireClient();
  const status = await fridgeRecipeStatus(membership.organizationId);
  if (status.state === "no_consent") return { ok: false, error: "fridge.errors.noConsent" };
  if (status.state === "limit") return { ok: false, error: "fridge.errors.limit" };
  if (status.state !== "ready") return { ok: false, error: "fridge.errors.unavailable" };

  const opts = optionsSchema.safeParse({
    diets: form.getAll("diet"), share: form.get("share") ?? "last", time: form.get("time") ?? "30",
    extra: String(form.get("extra") ?? ""), ingredients: form.getAll("ingredient").map(String),
  });
  if (!opts.success) return { ok: false, error: "errors.validation" };
  const extra = cleanExtra(opts.data.extra);
  const ingredients = cleanIngredients(opts.data.ingredients);
  const files = form.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > FRIDGE_MAX_PHOTOS) return { ok: false, error: "fridge.errors.photoMissing" };
  if (files.length === 0 && ingredients.length === 0 && extra.length < 2) return { ok: false, error: "fridge.errors.photoMissing" };
  if (files.some((f) => f.size > MAX_BYTES)) return { ok: false, error: "files.errorSize" };
  if (!rateLimit(`ai-fridge:${user.id}`, 5, 10 * 60_000)) return { ok: false, error: "errors.rateLimited" };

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
  const { data: consumed, error: consumeError } = await createServiceClient().rpc("fridge_recipe_consume", { p_org: membership.organizationId, p_user: user.id });
  if (consumeError) return { ok: false, error: "errors.generic" };
  if (consumed === "limit") return { ok: false, error: "fridge.errors.limit" };
  if (consumed === "no_consent") return { ok: false, error: "fridge.errors.noConsent" };
  if (consumed !== "ok") return { ok: false, error: "fridge.errors.unavailable" };

  const { locale } = await getT();
  const res = await generateFridgeRecipes(
    fridgeSystemPrompt(locale),
    fridgeUserText(target, opts.data.diets, opts.data.time, { extra: extra || undefined, ingredients: images.length ? undefined : ingredients }),
    images,
  );
  if (!res.ok) return { ok: false, error: res.error === "refused" ? "fridge.errors.refused" : res.error === "invalid_output" ? "fridge.errors.unreadable" : "fridge.errors.provider" };
  if (!res.data.is_food) return { ok: false, error: "fridge.errors.notFood" };
  const result = normalizeFridgeOutput(res.data, target, opts.data.diets, Number(opts.data.time));
  if (!result.recipes.length) return { ok: false, error: "fridge.errors.unreadable" };
  // Im Listen-Modus bleibt die geprüfte Liste maßgeblich (die KI soll sie nicht umbenennen)
  if (!images.length && ingredients.length) result.ingredients = cleanIngredients([...ingredients, ...(extra ? extra.split(/[,;]/) : [])]);
  return { ok: true, result, remainingScans: Math.max(0, status.limit - status.used - 1) };
}

/** Einwilligung in das Kühlschrank-Rezept (freiwillig, jederzeit widerrufbar). */
export async function grantFridgeConsentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await requireClient();
  if (form.get("accept") !== "on") return { error: "ai.consent.acceptRequired" };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_fridge_recipe")
    .not("published_at", "is", null).order("version", { ascending: false }).limit(1).maybeSingle();
  if (!doc) return { error: "errors.generic" };
  const { error } = await supabase.from("consent_records").insert({ user_id: user.id, organization_id: null, consent_document_id: doc.id, granted: true, source: "web" });
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/ernaehrung");
  revalidatePath("/kunde/einstellungen");
  return { ok: true };
}
