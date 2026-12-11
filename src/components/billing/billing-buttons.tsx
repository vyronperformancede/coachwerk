"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { startCheckoutAction, openPortalAction, upgradeSubscriptionAction } from "@/server/billing-actions";

type Result = { ok: true; url: string } | { ok: false; error: string };

function useRedirectAction() {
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

export function CheckoutButton({ plan, interval, disabled, label }: { plan: string; interval: "month" | "year"; disabled?: boolean; label: string }) {
  const { busy, error, run } = useRedirectAction();
  return (
    <div className="space-y-1">
      <Button size="sm" disabled={disabled} loading={busy} onClick={() => run(() => startCheckoutAction(plan, interval))}>{label}</Button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function PortalButton({ disabled }: { disabled?: boolean }) {
  const { t } = useT();
  const { busy, error, run } = useRedirectAction();
  return (
    <div className="space-y-1">
      <Button variant="secondary" disabled={disabled} loading={busy} onClick={() => run(openPortalAction)}>{t("billing.portal")}</Button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}

export function UpgradeButton({ plan, interval, label }: { plan: string; interval: "month" | "year"; label: string }) {
  const { busy, error, run } = useRedirectAction();
  return (
    <div className="space-y-1">
      <Button size="sm" loading={busy} onClick={() => run(() => upgradeSubscriptionAction(plan, interval))} data-upgrade={`${plan}:${interval}`}>{label}</Button>
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
