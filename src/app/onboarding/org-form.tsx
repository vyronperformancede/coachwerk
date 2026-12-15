"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { locales } from "@/i18n/config";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { createOrganizationAction } from "./actions";

const FOCUS = ["online", "personal", "nutrition", "bodybuilding", "strength", "gym"] as const;
const TIMEZONES = ["Europe/Berlin", "Europe/Vienna", "Europe/Zurich", "Europe/London", "Europe/Amsterdam", "Europe/Istanbul", "America/New_York", "UTC"];

export function slugify(input: string) {
  return input
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function OrgForm() {
  const { t, locale } = useT();
  const [state, action, pending] = useActionState(createOrganizationAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  const [slug, setSlug] = useState(state.data?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(false);
  return (
    <form {...keep} className="space-y-5" noValidate>
      {state.error && !state.fieldErrors && <FormError error={state.error} />}
      <Field label={t("onboarding.orgName")} error={fe("name")}>
        {(p) => (
          <Input {...p} name="name" required maxLength={120} defaultValue={state.data?.name}
            onChange={(e) => { if (!slugTouched) setSlug(slugify(e.target.value)); }} />
        )}
      </Field>
      <Field label={t("onboarding.slug")} hint={t("onboarding.slugHint")} error={fe("slug")}>
        {(p) => (
          <Input {...p} name="slug" required value={slug} maxLength={48}
            onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} />
        )}
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">{t("onboarding.focus")}</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {FOCUS.map((f) => (
            <label key={f} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 text-sm has-[:checked]:border-gold">
              <input type="checkbox" name="focus" value={f} className="size-4 accent-[var(--cw-accent)]" />
              {t(`onboarding.focusOptions.${f}`)}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("onboarding.timezone")}>
          {(p) => (
            <Select {...p} name="timezone" defaultValue="Europe/Berlin">
              {TIMEZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
            </Select>
          )}
        </Field>
        <Field label={t("onboarding.language")}>
          {(p) => (
            <Select {...p} name="locale" defaultValue={locale}>
              {locales.map((l) => <option key={l} value={l} lang={l}>{t(`common.localeNames.${l}`)}</option>)}
            </Select>
          )}
        </Field>
      </div>
      <Button type="submit" className="w-full" loading={pending}>{t("onboarding.submit")}</Button>
    </form>
  );
}
