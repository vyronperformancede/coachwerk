"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useMemo } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { saveNotificationPreferencesAction } from "@/server/notification-actions";

export const NOTIFICATION_CATEGORIES = ["message", "checkin", "training", "appointment", "task", "contract", "payment", "client", "system"] as const;

export interface NotificationPrefs {
  channels: Record<string, { email?: boolean; push?: boolean }>;
  quiet_enabled: boolean; quiet_start: string; quiet_end: string; timezone: string;
}

export function NotificationPreferencesForm({ prefs }: { prefs: NotificationPrefs }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveNotificationPreferencesAction, initialState);
  const keep = useKeepForm(action, state, { resetOnSuccess: false });
  const zones = useMemo(() => {
    const list = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    return list.includes(prefs.timezone) ? list : [prefs.timezone, ...list];
  }, [prefs.timezone]);
  const on = (c: string, ch: "email" | "push") => prefs.channels[c]?.[ch] ?? true;
  return (
    <form {...keep} className="space-y-4" aria-label={t("notifications.prefs.title")}>
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <p className="text-sm text-fg-2">{t("notifications.prefs.intro")}</p>
      <div tabIndex={0} className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-fg-3">
            <tr>
              <th className="py-2 pr-3 font-medium">{t("notifications.prefs.category")}</th>
              <th className="px-2 text-center font-medium">{t("notifications.prefs.inApp")}</th>
              <th className="px-2 text-center font-medium">{t("notifications.prefs.email")}</th>
              <th className="px-2 text-center font-medium">{t("notifications.prefs.push")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {NOTIFICATION_CATEGORIES.map((c) => {
              const label = t(`notifications.prefs.categories.${c}` as MessageKey);
              return (
                <tr key={c}>
                  <td className="py-1 pr-3 text-fg">{label}</td>
                  <td className="px-2 text-center text-xs text-fg-3">{t("notifications.prefs.always")}</td>
                  {(["email", "push"] as const).map((ch) => (
                    <td key={ch} className="px-2 text-center">
                      <label className="inline-flex size-11 cursor-pointer items-center justify-center">
                        <input type="checkbox" name={`${ch}_${c}`} defaultChecked={on(c, ch)} className="size-4 accent-[var(--cw-accent)]"
                          aria-label={`${label}: ${t(`notifications.prefs.${ch}`)}`} />
                      </label>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-fg-3">{t("notifications.prefs.emailHint")}</p>
      <Checkbox name="quiet_enabled" defaultChecked={prefs.quiet_enabled} label={t("notifications.prefs.quiet")} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t("notifications.prefs.quietStart")}>{(p) => <Input {...p} type="time" name="quiet_start" defaultValue={prefs.quiet_start} required />}</Field>
        <Field label={t("notifications.prefs.quietEnd")}>{(p) => <Input {...p} type="time" name="quiet_end" defaultValue={prefs.quiet_end} required />}</Field>
        <Field label={t("notifications.prefs.timezone")}>{(p) => (
          <Select {...p} name="timezone" defaultValue={prefs.timezone}>
            {zones.map((z) => <option key={z} value={z}>{z}</option>)}
          </Select>
        )}</Field>
      </div>
      <Button type="submit" size="sm" disabled={pending}>{t("common.save")}</Button>
    </form>
  );
}
