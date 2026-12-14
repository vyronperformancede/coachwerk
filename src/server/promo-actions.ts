"use server";

import { demoBlocked } from "@/server/demo";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { normalizePromoCode, promoFits, PROMO_COOKIE, PROMO_COOKIE_MAX_AGE } from "@/lib/promo";
import { previewPromo } from "@/server/promo";
import type { ActionState } from "@/lib/action-state";

const kindSchema = z.enum(["coach", "self"]);

/** Gutscheincode auf der Abo-Seite eingeben: wird geprüft und bis zum Abschluss gemerkt (Cookie, 30 Tage). */
export async function applyPromoCodeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const user = await requireUser();
  const kind = kindSchema.safeParse(form.get("kind"));
  if (!kind.success) return { error: "errors.validation" };
  // Schutz vor Durchprobieren von Codes
  if (!rateLimit(`promo:${user.id}`, 10, 10 * 60_000)) return { error: "errors.rateLimited" };
  const code = normalizePromoCode(form.get("code"));
  if (!code) return { error: "promo.errors.invalid" };
  const promo = await previewPromo(code);
  if (!promo) return { error: "promo.errors.invalid" };
  if (!promoFits(promo, kind.data)) return { error: "promo.errors.wrongAudience" };
  (await cookies()).set(PROMO_COOKIE, code, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: PROMO_COOKIE_MAX_AGE });
  revalidatePath(kind.data === "coach" ? "/app/einstellungen/abo" : "/kunde/abo");
  return { ok: true, message: "promo.applied", data: { code } };
}

export async function removePromoCodeAction(form: FormData): Promise<void> {
  await requireUser();
  (await cookies()).delete(PROMO_COOKIE);
  revalidatePath(form.get("kind") === "self" ? "/kunde/abo" : "/app/einstellungen/abo");
}
