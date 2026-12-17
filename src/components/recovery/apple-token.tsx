"use client";

import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useT } from "@/i18n/client";
import { initialState, type ActionState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";

function CopyField({ label, value, testId }: { label: string; value: string; testId: string }) {
  const { t } = useT();
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-fg-3">{label}</p>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 rounded-lg border border-line bg-surface-2 px-3 py-2 text-xs [overflow-wrap:anywhere]" data-testid={testId}>{value}</code>
        <Button type="button" variant="secondary" size="sm" onClick={() => { void navigator.clipboard?.writeText(value).then(() => setDone(true)); }}>
          {done ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}{done ? t("recovery.apple.copied") : t("recovery.apple.copy")}
        </Button>
      </div>
    </div>
  );
}

/** Schlüssel für den Kurzbefehl erzeugen; der Klartext wird nur direkt nach dem Erstellen angezeigt. */
export function AppleTokenForm({ action, hasToken }: { action: (prev: ActionState) => Promise<ActionState>; hasToken: boolean }) {
  const { t } = useT();
  const [state, formAction, pending] = useActionState(action, initialState);
  return (
    <form action={formAction} className="space-y-3" data-testid="recovery-token-form">
      <FormError error={state.error} />
      {state.ok && state.data?.token ? (
        <div className="space-y-3">
          <Alert tone="success">{t("recovery.apple.created")}</Alert>
          <CopyField label={t("recovery.apple.urlLabel")} value={state.data.url} testId="recovery-url" />
          <CopyField label={t("recovery.apple.tokenLabel")} value={state.data.token} testId="recovery-token" />
        </div>
      ) : (
        <Button type="submit" variant={hasToken ? "secondary" : "primary"} loading={pending}>{t(hasToken ? "recovery.apple.renew" : "recovery.apple.create")}</Button>
      )}
    </form>
  );
}
