import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { LISTING_VIDEO_BUCKET } from "@/lib/marketplace";

/** Steckbrief eines Coaches, wie ihn Selbst-Tracker in „Coach finden“ sehen (ohne Kunden- oder Gesundheitsdaten). */
export interface CoachListingCard {
  organizationId: string; name: string; city: string | null; headline: string | null; bio: string | null;
  focusAreas: string[]; languages: string[]; formats: string[]; locationText: string | null; openSlots: number;
  photoPath: string | null; videoPath: string | null;
  /** Optional: „ab … € pro Monat“ aus dem Steckbrief. */
  priceFrom?: number | null;
  /** Durchschnitt und Anzahl veröffentlichter Bewertungen (einfacher Mittelwert). */
  ratingAvg?: number | null; ratingCount?: number;
}


/** „Coach finden“: verfügbar (genug freigegebene Coaches) und im eigenen Tarif enthalten? */
export const loadCoachFinderStatus = cache(async (): Promise<{ available: boolean; entitled: boolean }> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("coach_finder_status");
  const s = (data ?? {}) as { available?: boolean; entitled?: boolean };
  return { available: Boolean(s.available), entitled: Boolean(s.entitled) };
});

/** Öffentlich: Ist „Coach finden“ geöffnet (genug freigegebene Coaches)? Steuert Werbung auf Start- und Preisseite. */
export const loadMarketplaceOpen = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("marketplace_open");
  return !error && data === true;
});

export async function loadCoachFinderList(): Promise<CoachListingCard[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("coach_finder_list");
  if (error) return [];
  return (data ?? []) as unknown as CoachListingCard[];
}

export async function loadCoachFinderProfile(org: string): Promise<CoachListingCard | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("coach_finder_profile", { p_org: org });
  return (data ?? null) as unknown as CoachListingCard | null;
}

/** Signierte Video-URL (die Speicherregel prüft die Sichtbarkeit mit der Sitzung des Betrachters). */
export async function listingVideoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from(LISTING_VIDEO_BUCKET).createSignedUrl(path, 60 * 30);
  return data?.signedUrl ?? null;
}

export type CoachRequestStatus = "open" | "proposed" | "scheduled" | "agreed" | "declined" | "withdrawn" | "linked" | "ended";
export const ACTIVE_REQUEST: CoachRequestStatus[] = ["open", "proposed", "scheduled", "agreed"];

/** Eigene (zuletzt laufende) Anfrage des Selbst-Trackers inkl. Termin. */
export interface MyCoachRequest {
  id: string; status: CoachRequestStatus; organizationId: string; coachName: string; photoPath: string | null; message: string;
  createdAt: string; proposalNote: string | null; startsAt: string | null; endsAt: string | null; meetingUrl: string | null;
  userAgreedAt: string | null; coachAgreedAt: string | null; closedReason: string | null;
  linkedAt: string | null; endedAt: string | null; importedAt: string | null; importCategories: string[] | null; billingState: CoachingBillingState;
}

export type CoachingBillingState = "none" | "pause_pending" | "paused" | "resume_pending" | "resumed" | "cancel_pending" | "cancelled" | "failed";
export const IMPORT_CATEGORIES = ["measurements", "workouts", "nutrition", "habits", "activities", "goals"] as const;

export const loadMyCoachRequest = cache(async (): Promise<MyCoachRequest | null> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_coach_request");
  return (data ?? null) as unknown as MyCoachRequest | null;
});

/** Veröffentlichte Bewertung, wie sie im Steckbrief erscheint (ohne Nutzer-ID). */
export interface CoachReview {
  id: string; rating: number; body: string | null; displayName: string | null; publishedAt: string | null;
  coachingFrom: string | null; coachingUntil: string | null; reply: string | null; replyAt: string | null;
}
export type CoachReviewStatus = "pending" | "approved" | "rejected" | "removed";
export interface MyCoachReview extends CoachReview { status: CoachReviewStatus; showName: boolean; note: string | null; updatedAt: string; storedName: string | null }

export async function loadCoachFinderReviews(org: string): Promise<CoachReview[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("coach_finder_reviews", { p_org: org });
  return (data ?? []) as unknown as CoachReview[];
}

/** Eigene Bewertung zu einer Betreuung und ob (noch) bewertet werden darf. */
export async function loadMyCoachReview(requestId: string): Promise<{ eligible: boolean; review: MyCoachReview | null }> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_coach_review", { p_request: requestId });
  const d = (data ?? {}) as { eligible?: boolean; review?: MyCoachReview | null };
  return { eligible: Boolean(d.eligible), review: d.review ?? null };
}

/** Bewertungen der eigenen Coach-Organisation (Coach-Ansicht). */
export async function loadOrgCoachReviews(org: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("org_coach_reviews", { p_org: org });
  return (data ?? { summary: { ratingAvg: null, ratingCount: 0 }, reviews: [], pending: 0 }) as unknown as {
    summary: { ratingAvg: number | null; ratingCount: number }; pending: number;
    reviews: (CoachReview & { reportedAt: string | null; reportReason: string | null })[];
  };
}
