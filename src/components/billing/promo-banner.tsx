import { TicketPercent } from "lucide-react";
import { getT } from "@/i18n/server";
import { describePromo } from "@/lib/promo";
import { activePromo } from "@/server/promo";

/** Hinweisleiste für einen über Link gemerkten, gültigen Gutschein (Website und Registrierung). */
export async function PromoBanner({ compact, className }: { compact?: boolean; className?: string }) {
  const promo = await activePromo();
  if (!promo) return null;
  const { t, locale } = await getT();
  if (compact) {
    return (
      <p className={`flex items-start gap-2 rounded-lg border border-gold/50 bg-gold/10 p-3 text-sm ${className ?? ""}`} role="status" data-testid="promo-banner">
        <TicketPercent className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
        <span>{t("promo.banner", { code: promo.code, text: describePromo(promo, t, locale) })}</span>
      </p>
    );
  }
  return (
    <div className="border-b border-gold/40 bg-gold/10" role="status" data-testid="promo-banner">
      <p className="mx-auto flex max-w-6xl items-center justify-center gap-2 px-4 py-2 text-center text-sm text-fg">
        <TicketPercent className="size-4 shrink-0 text-gold" aria-hidden />
        <span>{t("promo.banner", { code: promo.code, text: describePromo(promo, t, locale) })}</span>
      </p>
    </div>
  );
}
