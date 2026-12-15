"use client";

import { useActionState, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { initialState, type ActionState } from "@/lib/action-state";
import { Button } from "./button";
import { Alert } from "./feedback";
import { FormError } from "./form-message";
import { cn } from "./cn";
import { useKeepForm } from "./use-keep-form";

/**
 * Formular für eine Server Action mit Fehler-/Erfolgsmeldung. Felder können serverseitig gerendert
 * als children übergeben werden. Mit resetOnSuccess wird das Formular nach Erfolg geleert.
 */
export function ActionForm({ action, submitLabel, children, className, resetOnSuccess, variant = "primary", hidden }: {
  action: (prev: ActionState, form: FormData) => Promise<ActionState>;
  submitLabel: ReactNode; children?: ReactNode; className?: string; resetOnSuccess?: boolean;
  variant?: "primary" | "secondary"; hidden?: Record<string, string>;
}) {
  const { t } = useT();
  const [state, formAction, pending] = useActionState(action, initialState);
  // Eingaben bleiben bei Fehlern erhalten; geleert wird nur nach Erfolg und nur mit resetOnSuccess.
  const form = useKeepForm(formAction, state, { resetOnSuccess: !!resetOnSuccess });
  return (
    <form {...form} className={cn("space-y-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey, state.data)}</Alert>}
      {children}
      <Button type="submit" variant={variant} loading={pending}>{submitLabel}</Button>
    </form>
  );
}
