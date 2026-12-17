"use client";

import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { brand } from "@/config/brand";
import { SIGNUP_SOURCES } from "@/lib/admin-insights";
import { Field, Select } from "@/components/ui/form";

export type Utm = { source: string | null; medium: string | null; campaign: string | null };

/** Freiwillige Angabe „Wie hast du von uns erfahren?“ plus UTM-Werte aus dem Registrierungslink (versteckt). */
export function SignupSourceField({ utm }: { utm?: Utm }) {
  const { t } = useT();
  return (
    <>
      {utm?.source && <input type="hidden" name="utm_source" value={utm.source} />}
      {utm?.medium && <input type="hidden" name="utm_medium" value={utm.medium} />}
      {utm?.campaign && <input type="hidden" name="utm_campaign" value={utm.campaign} />}
      <Field label={t("adminInsights.signup.label", { product: brand.shortName })}>
        {(p) => (
          <Select {...p} name="signupSource" defaultValue="" data-testid="signup-source">
            <option value="">{t("adminInsights.signup.placeholder")}</option>
            {SIGNUP_SOURCES.map((s) => <option key={s} value={s}>{t(`adminInsights.funnel.sources.${s}` as MessageKey)}</option>)}
          </Select>
        )}
      </Field>
    </>
  );
}
