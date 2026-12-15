import type { MessageKey, TranslateFn } from "@/i18n/translate";

/** Schritte der Onboarding-Checkliste (berechnet in der Datenbank: private.onboarding_steps). */
export const COACH_STEPS = ["profile", "firstClient", "firstProgram", "checkins", "plan"] as const;
export const SELF_STEPS = ["workout", "measurement", "habit", "plan"] as const;
export type OnboardingStepKey = (typeof COACH_STEPS)[number] | (typeof SELF_STEPS)[number];
export interface OnboardingStep { key: OnboardingStepKey; done: boolean }

const ALL_STEPS: readonly string[] = [...COACH_STEPS, ...SELF_STEPS];

/** Antwort der RPC robust einlesen (unbekannte Schlüssel werden ignoriert). */
export function parseSteps(raw: unknown): OnboardingStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((s) =>
    s && typeof s === "object" && typeof (s as { key?: unknown }).key === "string" && ALL_STEPS.includes((s as { key: string }).key)
      ? [{ key: (s as { key: OnboardingStepKey }).key, done: (s as { done?: unknown }).done === true }]
      : [],
  );
}

/** Ziel-Link je Schritt. */
export function stepHref(key: OnboardingStepKey): string {
  switch (key) {
    case "profile": return "/app/einstellungen#organisation";
    case "firstClient": return "/app/kunden/neu";
    case "firstProgram": return "/app/vorlagen";
    case "checkins": return "/app/check-ins";
    case "workout": return "/kunde/training";
    case "measurement": return "/kunde/fortschritt";
    case "habit": return "/kunde/gewohnheiten";
    case "plan": return "";
  }
}

export const stepLabel = (key: OnboardingStepKey) => `growth.onboarding.steps.${key}` as MessageKey;

/** Empfehlungscode: 8 Zeichen ohne verwechselbare Zeichen (wie in der Datenbank geprüft). */
export const REFERRAL_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;
export const REFERRAL_COOKIE = "cw_ref";
export function normalizeReferralCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return REFERRAL_CODE_RE.test(code) ? code : null;
}

export interface TrialReminderInput {
  kind: "coach" | "personal";
  stage: 3 | 6;
  trialEnd: string;
  steps: OnboardingStep[];
  site: string;
  product: string;
  /** Formatiertes Enddatum der Testphase */
  date: string;
  referral: boolean;
}

/**
 * Text der Erinnerungs-E-Mail in der Testphase (Klartext; HTML erzeugt der Versand).
 * Enthält keine Gesundheits- oder Kundendaten, nur offene Einrichtungsschritte.
 */
export function trialReminderEmail(t: TranslateFn, i: TrialReminderInput): { subjectKey: MessageKey; body: string } {
  const site = i.site.replace(/\/$/, "");
  const base = i.kind === "personal" ? "/kunde" : "/app";
  const planLink = `${site}${i.kind === "personal" ? "/kunde/abo" : "/app/einstellungen/abo"}`;
  const open = i.steps.filter((s) => !s.done && s.key !== "plan");
  const done = i.steps.filter((s) => s.done).length;
  const vars = { product: i.product, date: i.date, done, total: i.steps.length, link: `${site}${base}`, planLink };
  const parts: string[] = [t(i.stage === 3 ? "emails.trial.day3Intro" : "emails.trial.day6Intro", vars)];
  if (open.length > 0) {
    parts.push(`${t("emails.trial.openSteps")}\n${open.map((s) => `– ${t(stepLabel(s.key))}`).join("\n")}\n\n${t("emails.trial.continue", vars)}`);
  } else {
    parts.push(t("emails.trial.allDone"));
  }
  parts.push(t(i.stage === 3 ? "emails.trial.day3Plan" : "emails.trial.day6Plan", vars));
  if (i.referral) parts.push(t(i.kind === "personal" ? "emails.trial.referralTip" : "emails.trial.referralTipCoach", { product: i.product, link: `${site}${base}/empfehlen` }));
  return { subjectKey: "emails.trial.subject", body: parts.join("\n\n") };
}
