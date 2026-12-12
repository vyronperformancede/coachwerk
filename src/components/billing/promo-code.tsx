"use client";

import { useActionState, useState } from "react";
import { Check, Copy, TicketPercent, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { initialState } from "@/lib/action-state";
import { applyPromoCodeAction, removePromoCodeAction } from "@/server/promo-actions";

/**
 * Gutscheincode auf der Abo-Seite: zeigt den gemerkten Code mit Konditionen oder ein Eingabefeld.
 * Der Code wird beim nächsten Abschluss automatisch an Stripe übergeben.
 */
export function PromoCodeBox({ kind, active }: { kind: "coach" | "self"; active: { code: string; text: string } | null }) {
  const { t } = useT();
  const [state, formAction, pending] = useActionState(applyPromoCodeAction, initialState);
  if (active) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold/50 bg-gold/5 px-4 py-3 text-sm" data-testid="promo-active">
        <p className="flex items-center gap-2">
          <TicketPercent className="size-5 shrink-0 text-gold" aria-hidden />
          <span><strong className="font-semibold text-gold">{active.code}</strong> · {active.text}. {t("promo.appliedAtCheckout")}.</span>
        </p>
        <form action={removePromoCodeAction}>
          <input type="hidden" name="kind" value={kind} />
          <Button type="submit" variant="ghost" size="sm"><X className="size-4" aria-hidden /> {t("promo.remove")}</Button>
        </form>
      </div>
    );
  }
  return (
    <details className="rounded-xl border border-line px-4 py-3 text-sm" open={!!state.error}>
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 text-fg-2 hover:text-fg">
        <TicketPercent className="size-4 text-gold" aria-hidden /> {t("promo.haveCode")}
      </summary>
      <form action={formAction} className="mt-3 flex flex-wrap items-start gap-2">
        <input type="hidden" name="kind" value={kind} />
        <label htmlFor={`promo-${kind}`} className="sr-only">{t("promo.codeLabel")}</label>
        <Input id={`promo-${kind}`} name="code" required maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck={false}
          placeholder={t("promo.placeholder")} className="max-w-60 uppercase" aria-invalid={state.error ? true : undefined} data-testid="promo-input" />
        <Button type="submit" variant="secondary" loading={pending}>{t("promo.apply")}</Button>
        {state.error && <p role="alert" className="w-full text-xs text-danger">{t(state.error as MessageKey)}</p>}
      </form>
    </details>
  );
}

/** Link zum Kopieren (Admin-Liste). */
export function CopyLink({ link, label }: { link: string; label: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <Button type="button" variant="ghost" size="sm" aria-label={label} title={link}
      onClick={async () => { await navigator.clipboard?.writeText(link).catch(() => undefined); setCopied(true); }}>
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />} {copied ? t("promo.admin.copied") : label}
    </Button>
  );
}
