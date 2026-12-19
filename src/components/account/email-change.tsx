"use client";
import { useActionState, useEffect, useRef } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { initialState } from "@/lib/action-state";
import { changeEmailAction } from "@/server/email-change-actions";

export type EmailChangeReturn = "/app/einstellungen" | "/kunde/einstellungen" | "/sicherheit";

/** E-Mail-Adresse ändern (Bestätigung per Link an alte und neue Adresse). */
export function EmailChangePanel({ current, pending, from, status }: { current: string; pending: string | null; from: EmailChangeReturn; status?: string }) {
  const { t } = useT();
  const [state, action, busy] = useActionState(changeEmailAction, initialState);
  const keep = useKeepForm(action, state, { resetOnSuccess: true });
  const waiting = state.ok ? state.data?.email ?? null : pending;
  const box = useRef<HTMLDivElement>(null);
  // Zurück vom Bestätigungslink: Ergebnis sichtbar machen
  useEffect(() => { if (status === "geaendert" || status === "teilweise") box.current?.scrollIntoView({ block: "center" }); }, [status]);
  return (
    <div ref={box} className="space-y-4" data-testid="email-change">
      {status === "geaendert" && <Alert tone="success">{t("accountExtra.emailChange.done")}</Alert>}
      {status === "teilweise" && <Alert tone="info">{t("accountExtra.emailChange.partial")}</Alert>}
      <div className="text-sm">
        <p className="text-fg-3">{t("accountExtra.emailChange.current")}</p>
        <p className="break-all font-medium">{current}</p>
      </div>
      {state.ok && <Alert tone="success">{t("accountExtra.emailChange.sent")}</Alert>}
      {!state.ok && waiting && status !== "geaendert" && <Alert tone="info">{t("accountExtra.emailChange.pending", { email: waiting })}</Alert>}
      <form {...keep} className="space-y-4">
        <input type="hidden" name="from" value={from} />
        <FormError error={state.error} />
        <Field label={t("accountExtra.emailChange.newEmail")} hint={t("accountExtra.emailChange.hint")} error={state.fieldErrors?.email ? t(state.fieldErrors.email as MessageKey) : undefined}>
          {(p) => <Input {...p} name="email" type="email" autoComplete="email" required maxLength={254} />}
        </Field>
        <Button type="submit" loading={busy} data-testid="email-change-submit">{t("accountExtra.emailChange.submit")}</Button>
      </form>
    </div>
  );
}
