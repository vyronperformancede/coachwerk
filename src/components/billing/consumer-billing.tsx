"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/form";
import { openPersonalPortalAction, startPersonalCheckoutAction } from "@/server/billing-actions";

type Result = { ok: true; url: string } | { ok: false; error: string };

function useRedirect() {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<Result>) => start(async () => {
    setError(null);
    const r = await fn();
    if (r.ok) window.location.assign(r.url);
    else setError(t(r.error as MessageKey));
  });
  return { busy, error, run };
}

/**
 * Abschluss eines Nutzer-Tarifs. Ohne freigegebenen Preis bleibt der Button gesperrt.
 * Vor dem Checkout bestätigt der Verbraucher, dass die Leistung vor Ende der Widerrufsfrist beginnen soll.
 */
export function ConsumerCheckout({ plan, prices }: { plan: string; prices: { month: string | null; year: string | null } }) {
  const { t } = useT();
  const { busy, error, run } = useRedirect();
  const available = (["month", "year"] as const).filter((iv) => prices[iv]);
  const [interval, setInterval] = useState<"month" | "year">(available[0] ?? "month");
  const [waiver, setWaiver] = useState(false);
  if (!available.length) return <p className="text-sm text-fg-3">{t("consumerBilling.priceSoon")}</p>;
  return (
    <div className="space-y-3">
      {available.length > 1 && (
        <fieldset className="flex gap-2">
          <legend className="sr-only">{t("consumerBilling.interval")}</legend>
          {available.map((iv) => (
            <label key={iv} className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-lg border border-line px-3 text-sm has-[:checked]:border-gold has-[:checked]:text-gold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold">
              <input type="radio" name={`iv-${plan}`} value={iv} checked={interval === iv} onChange={() => setInterval(iv)} className="sr-only" />
              {prices[iv]} / {t(iv === "month" ? "consumerBilling.perMonth" : "consumerBilling.perYear")}
            </label>
          ))}
        </fieldset>
      )}
      <Checkbox
        name={`waiver-${plan}`}
        checked={waiver}
        onChange={(e) => setWaiver(e.currentTarget.checked)}
        label={<>{t("consumerBilling.waiver")} <Link href="/widerruf" className="text-gold underline underline-offset-2" target="_blank">{t("consumerBilling.withdrawalInfo")}</Link> · <Link href="/nutzungsbedingungen" className="text-gold underline underline-offset-2" target="_blank">{t("marketing.footer.consumerTerms")}</Link></>}
      />
      <Button className="w-full" disabled={!waiver} loading={busy} onClick={() => run(() => startPersonalCheckoutAction(plan, interval, waiver))} data-checkout={plan}>
        {t("consumerBilling.subscribe")}
      </Button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function ConsumerPortalButton({ label, variant = "secondary", full }: { label?: string; variant?: "primary" | "secondary" | "ghost"; full?: boolean } = {}) {
  const { t } = useT();
  const { busy, error, run } = useRedirect();
  return (
    <div className="space-y-1">
      <Button variant={variant} className={full ? "w-full" : undefined} loading={busy} onClick={() => run(openPersonalPortalAction)}>{label ?? t("billing.portal")}</Button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
