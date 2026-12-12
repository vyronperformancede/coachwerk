"use client";
import { Dumbbell, Users } from "lucide-react";
import { useT } from "@/i18n/client";

/** Auswahl „Selbst tracken“ / „Als Coach arbeiten“ (Registrierung per E-Mail und per Google/Apple). */
export function AccountTypeChoice({ value, onChange }: { value: "coach" | "self"; onChange: (v: "coach" | "self") => void }) {
  const { t } = useT();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{t("auth.register.accountType")}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          { value: "self", icon: Dumbbell, title: t("auth.register.typeSelf"), text: t("auth.register.typeSelfText") },
          { value: "coach", icon: Users, title: t("auth.register.typeCoach"), text: t("auth.register.typeCoachText") },
        ] as const).map((o) => (
          <label
            key={o.value}
            className="flex cursor-pointer gap-3 rounded-[var(--radius-card)] border border-line bg-surface-2 p-3 text-sm has-[:checked]:border-gold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-gold"
          >
            <input type="radio" name="accountType" value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            <o.icon className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
            <span>
              <span className="block font-semibold">{o.title}</span>
              <span className="mt-0.5 block text-fg-2">{o.text}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function DocLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} className="text-gold underline underline-offset-2" target="_blank" rel="noopener">{children}</a>;
}

/** Zustimmungstext mit Links (AGB+AVV für Coaches, Nutzungsbedingungen für Selbst-Tracker). */
export function TermsLabel({ isSelf }: { isSelf: boolean }) {
  const { t } = useT();
  return (
    <>
      <DocLink href={isSelf ? "/nutzungsbedingungen" : "/agb"}>{t(isSelf ? "marketing.footer.consumerTerms" : "marketing.footer.terms")}</DocLink> ·{" "}
      {!isSelf && (
        <>
          <DocLink href="/avv">{t("marketing.footer.dpa")}</DocLink> ·{" "}
        </>
      )}
      <DocLink href="/datenschutz">{t("marketing.footer.privacy")}</DocLink> – {t(isSelf ? "auth.register.termsSelf" : "auth.register.terms")}
    </>
  );
}
