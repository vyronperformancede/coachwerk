import { cookies } from "next/headers";
import { Gift } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeReferralCode, REFERRAL_COOKIE } from "@/lib/growth";

/** Gültiger Empfehlungscode aus Parameter oder Cookie samt Testtagen (null, wenn ungültig oder Programm aus). */
export async function activeReferral(param?: unknown): Promise<{ code: string; days: number } | null> {
  const code = normalizeReferralCode(param) ?? normalizeReferralCode((await cookies()).get(REFERRAL_COOKIE)?.value);
  if (!code) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("referral_code_bonus", { p_code: code });
  return typeof data === "number" && data > 0 ? { code, days: data } : null;
}

/** Hinweis für Besucher, die über einen Empfehlungslink kommen. */
export async function ReferralNotice({ referral, className = "" }: { referral: { days: number } | null; className?: string }) {
  if (!referral) return null;
  const { t } = await getT();
  return (
    <p className={`flex items-start gap-2 rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-4 py-3 text-sm ${className}`} role="status" data-testid="referral-notice">
      <Gift className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
      <span>{t("growth.referral.invitedNotice", { days: referral.days })}</span>
    </p>
  );
}
