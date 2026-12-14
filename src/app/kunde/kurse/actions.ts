"use server";

import { demoBlocked } from "@/server/demo";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { rateLimit } from "@/lib/rate-limit";
import { connectConfig } from "@/lib/stripe";
import { createCheckoutForPayment } from "@/server/payment-checkout";
import type { ActionState } from "@/lib/action-state";

const uuid = z.string().uuid();

function mapError(message?: string): string {
  const m = message ?? "";
  if (m.includes("locked")) return "courses.errors.locked";
  if (m.includes("rate_limited")) return "errors.rateLimited";
  if (m.includes("already_enrolled")) return "courses.errors.alreadyEnrolled";
  if (m.includes("plan_feature_payments")) return "courses.errors.paymentsOff";
  if (m.includes("not_found")) return "errors.notFound";
  return "errors.generic";
}

export async function enrollFreeAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  const id = uuid.safeParse(form.get("course"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("enroll_free_course", { p_course: id.data });
  if (error) return { error: mapError(error.message) };
  revalidatePath(`/kunde/kurse/${id.data}`);
  redirect(`/kunde/kurse/${id.data}`);
}

/** Kaufanfrage → offene Zahlung. Mit aktivem Stripe Connect wird direkt ein Zahlungslink des Coaches erzeugt. */
export async function purchaseCourseAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { user, membership } = await requireClient();
  const id = uuid.safeParse(form.get("course"));
  if (!id.success) return { error: "errors.validation" };
  if (!rateLimit(`course-buy:${user.id}`, 10, 60 * 60_000)) return { error: "errors.rateLimited" };
  const supabase = await createClient();
  const { data: paymentId, error } = await supabase.rpc("request_course_purchase", { p_course: id.data });
  if (error || !paymentId) return { error: mapError(error?.message) };
  if (connectConfig().enabled) {
    const { data: p } = await supabase.from("coaching_payments").select("checkout_url, checkout_expires_at").eq("id", paymentId).maybeSingle();
    if (!p?.checkout_url || !p.checkout_expires_at || new Date(p.checkout_expires_at).getTime() < Date.now()) {
      await createCheckoutForPayment(paymentId, membership.organizationId);
    }
  }
  redirect("/kunde/zahlungen?kurs=angefragt");
}

export async function completeLessonAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  const parsed = z.object({ course: uuid, lesson: uuid, next: z.union([z.literal(""), uuid]) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_course_lesson", { p_lesson: parsed.data.lesson });
  if (error) return { error: mapError(error.message) };
  revalidatePath(`/kunde/kurse/${parsed.data.course}`);
  redirect(parsed.data.next ? `/kunde/kurse/${parsed.data.course}/${parsed.data.next}` : `/kunde/kurse/${parsed.data.course}`);
}

export async function submitQuizAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireClient();
  const parsed = z.object({ course: uuid, lesson: uuid, count: z.coerce.number().int().min(1).max(30) }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "errors.validation" };
  const answers = Array.from({ length: parsed.data.count }, (_, i) => form.getAll(`q${i}`).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < 8));
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_course_quiz", { p_lesson: parsed.data.lesson, p_answers: answers });
  if (error) return { error: mapError(error.message) };
  const r = data as { score: number; passed: boolean; results: boolean[] };
  revalidatePath(`/kunde/kurse/${parsed.data.course}`);
  return {
    ok: true, message: r.passed ? "courses.quizPassed" : "courses.quizFailed",
    data: { score: String(r.score), wrong: r.results.map((ok, i) => (ok ? null : i + 1)).filter(Boolean).join(", ") },
  };
}
