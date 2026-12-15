"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useRef } from "react";
import { useT } from "@/i18n/client";
import { Button, ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { importClientsAction } from "../actions";

export function ImportForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(importClientsAction, initialState);
  const keep = useKeepForm(action, state);
  const modeRef = useRef<HTMLInputElement>(null);
  if (state.data?.imported) {
    return (
      <div className="space-y-4">
        <Alert tone="success">{t("clients.csv.done", { count: state.data.count })}</Alert>
        <ButtonLink href="/app/kunden">{t("nav.clients")}</ButtonLink>
      </div>
    );
  }
  return (
    <form {...keep} className="space-y-4">
      <input ref={modeRef} type="hidden" name="mode" value="preview" />
      <FormError error={state.error} />
      <label htmlFor="csv" className="block text-sm font-medium">CSV</label>
      <input id="csv" name="file" type="file" accept=".csv,text/csv" required
        className="block w-full text-sm text-fg-2 file:mr-4 file:h-11 file:rounded-lg file:border file:border-line file:bg-surface-2 file:px-4 file:text-fg" />
      {state.ok && state.data?.valid !== undefined && (
        <Alert tone={state.data.invalid === "0" ? "success" : "warning"} title={t("clients.csv.preview", { valid: state.data.valid, invalid: state.data.invalid })}>
          {state.data.errors && <pre className="mt-2 whitespace-pre-wrap text-xs">{state.data.errors}</pre>}
        </Alert>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="secondary" loading={pending} onClick={() => { if (modeRef.current) modeRef.current.value = "preview"; }}>
          {t("common.confirm")}
        </Button>
        {state.ok && Number(state.data?.valid) > 0 && (
          <Button type="submit" loading={pending} onClick={() => { if (modeRef.current) modeRef.current.value = "import"; }}>
            {t("clients.csv.run", { count: state.data!.valid })}
          </Button>
        )}
      </div>
    </form>
  );
}
