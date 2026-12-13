"use server";

import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase/server";
import { clientIp } from "@/lib/request";
import { rateLimit } from "@/lib/rate-limit";
import { getT } from "@/i18n/server";
import type { ActionState } from "@/lib/action-state";
import { BOOKING_COOKIE_PREFIX, createBookingCheckout, hashSecret, loadBookablePackage, bookingToday } from "@/server/package-booking";
import { bookingContractText } from "@/server/package-booking-text";

const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

function mapError(message?: string): string {
  const m = message ?? "";
  if (m.includes("consent_required")) return "packageBooking.errors.consent";
  if (m.includes("invalid_email")) return "errors.invalidEmail";
  if (m.includes("rate_limited")) return "errors.rateLimited";
  if (m.includes("already_booked")) return "packageBooking.errors.alreadyBooked";
  if (m.includes("package_full")) return "packageBooking.errors.full";
  if (m.includes("not_bookable")) return "packageBooking.errors.notBookable";
  if (m.includes("invalid_")) return "errors.validation";
  return "errors.generic";
}

/**
 * Öffentliche Buchung eines Pakets: Angaben prüfen, Buchung mit Vertragstext anlegen, Stripe-Checkout auf dem Konto
 * des Coaches erzeugen und dorthin weiterleiten. Kunde, Vertrag und Konto entstehen erst nach bestätigter Zahlung.
 */
export async function startBookingAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  // Honeypot
  if (String(form.get("website") ?? "") !== "") return { error: "errors.generic" };
  if (!rateLimit(`package-booking:${await clientIp()}`, 8, 10 * 60_000)) return { error: "errors.rateLimited" };
  const parsed = z.object({
    slug: z.string().regex(slugRe), packageId: z.string().uuid(),
    firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().min(1).max(80),
    email: z.string().trim().toLowerCase().email().max(200), phone: z.string().trim().max(40),
    terms: z.literal(true), privacy: z.literal(true), adult: z.literal(true), earlyStart: z.boolean(),
  }).safeParse({
    slug: form.get("slug"), packageId: form.get("packageId"), firstName: form.get("firstName"), lastName: form.get("lastName"),
    email: form.get("email"), phone: form.get("phone") ?? "", terms: form.get("terms") === "on", privacy: form.get("privacy") === "on",
    adult: form.get("adult") === "on", earlyStart: form.get("earlyStart") === "on",
  });
  if (!parsed.success) {
    const keys = new Set(parsed.error.issues.map((i) => String(i.path[0])));
    const fieldErrors = Object.fromEntries([...keys].map((k) => [k, k === "email" ? "errors.invalidEmail" : ["terms", "privacy", "adult"].includes(k) ? "packageBooking.errors.consent" : "errors.validation"]));
    return { error: keys.has("terms") || keys.has("privacy") || keys.has("adult") ? "packageBooking.errors.consent" : keys.has("email") ? "errors.invalidEmail" : "errors.validation", fieldErrors };
  }
  const p = parsed.data;
  const pkg = await loadBookablePackage(p.slug, p.packageId);
  if (!pkg) return { error: "packageBooking.errors.notBookable" };
  const { t, locale } = await getT();
  const today = bookingToday(pkg);
  const body = bookingContractText(pkg, { first: p.firstName, full: `${p.firstName} ${p.lastName}` }, today, t, locale);
  const secret = randomBytes(32).toString("base64url");
  const db = createServiceClient();
  const { data: bookingId, error } = await db.rpc("start_package_booking", {
    p_slug: p.slug, p_package: p.packageId, p_first_name: p.firstName, p_last_name: p.lastName, p_email: p.email, p_phone: p.phone, p_locale: locale,
    p_privacy: true, p_terms: true, p_adult: true, p_early_start: p.earlyStart, p_contract_body: body, p_secret_hash: hashSecret(secret),
  });
  if (error || !bookingId) return { error: mapError(error?.message) };
  // Nur dieser Browser darf die Bestätigungsseite mit Details sehen
  (await cookies()).set(`${BOOKING_COOKIE_PREFIX}${bookingId}`, secret, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: `/coach/${p.slug}/buchung`, maxAge: 7 * 86_400,
  });
  const url = await createBookingCheckout(bookingId, p.slug, pkg, p.email, locale);
  if (!url) return { error: "packageBooking.errors.checkout" };
  redirect(url);
}
