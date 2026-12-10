"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Copy } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { initialState, type ActionState } from "@/lib/action-state";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";

/** Formular, das ein einmalig angezeigtes Geheimnis (z. B. API-Schlüssel) aus dem Ergebnis darstellt. */
export function SecretResultForm({ action, submitLabel, children }: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>; submitLabel: ReactNode; children: ReactNode;
}) {
  const { t } = useT();
  const [state, formAction, pending] = useActionState(action, initialState);
  const [copied, setCopied] = useState(false);
  const secret = state.ok ? state.data?.secret : undefined;
  return (
    <div className="space-y-3">
      {secret && (
        <Alert tone="success">
          <p className="font-medium">{t(state.message as MessageKey)}</p>
          <p className="mt-1 text-sm">{t("integrations.keys.onlyOnce")}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code data-testid="new-api-key" className="min-w-0 break-all rounded bg-bg px-2 py-1 font-mono text-xs text-fg">{secret}</code>
            <Button type="button" variant="secondary" size="sm" onClick={() => navigator.clipboard?.writeText(secret).then(() => setCopied(true))}>
              <Copy className="size-4" aria-hidden />{copied ? t("integrations.copied") : t("integrations.copy")}
            </Button>
          </div>
        </Alert>
      )}
      <form action={formAction} className="space-y-3">
        <FormError error={state.error} />
        {children}
        <Button type="submit" loading={pending}>{submitLabel}</Button>
      </form>
    </div>
  );
}
