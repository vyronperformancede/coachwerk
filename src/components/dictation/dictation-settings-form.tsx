"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { DICTATION_MODES, type DictationMode } from "@/lib/dictation";
import { saveDictationModeAction } from "@/server/dictation-actions";

export function DictationSettingsForm({ mode }: { mode: DictationMode }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveDictationModeAction, initialState);
  const keep = useKeepForm(action, state);
  return (
    <form {...keep} className="space-y-3">
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <fieldset className="space-y-2">
        <legend className="sr-only">{t("bizTools.dictation.settingsTitle")}</legend>
        {DICTATION_MODES.map((m) => (
          <label key={m} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-line p-3 text-sm has-[:checked]:border-gold/60">
            <input type="radio" name="mode" value={m} defaultChecked={m === mode} className="mt-1 accent-[var(--color-gold)]" />
            <span>
              <span className="block font-medium">{t(`bizTools.dictation.modes.${m}.label` as MessageKey)}</span>
              <span className="block text-fg-2">{t(`bizTools.dictation.modes.${m}.text` as MessageKey)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-fg-3">{t("bizTools.dictation.settingsPrivacy")}</p>
      <div className="flex justify-end"><Button type="submit" loading={pending}>{t("common.save")}</Button></div>
    </form>
  );
}
