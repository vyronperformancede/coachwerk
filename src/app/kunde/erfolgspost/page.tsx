import Link from "next/link";
import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { grantSocialConsentAction } from "./actions";
import { WithdrawSocialConsentButton } from "./withdraw-button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("socialPost");

const MODES = ["first_initial", "first", "anonymous"] as const;
const ELEMENTS = ["photos", "weight", "strength", "training"] as const;

/** Freigabe für Erfolgsposts in den sozialen Medien des Coaches: Auswahl, Einwilligung, Widerruf (nur betreute Kunden). */
export default async function SocialConsentPage() {
  const { clientId, membership, firstName, lastName } = await requireClient();
  if (membership.kind === "personal") redirect("/kunde");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: row }, { count: photoCount }, { data: settings }] = await Promise.all([
    supabase.from("client_social_consents").select("status, allow_photos, allow_weight, allow_strength, allow_training, allow_website, quote, name_mode, consent_at").eq("client_id", clientId).maybeSingle(),
    supabase.from("progress_photos").select("id", { count: "exact", head: true }).eq("client_id", clientId).not("publication_consent_at", "is", null),
    supabase.from("client_nutrition_settings").select("hide_body_weight").eq("client_id", clientId).maybeSingle(),
  ]);
  const org = membership.organizationName;
  const granted = row?.status === "granted";
  const weightHidden = Boolean(settings?.hide_body_weight);
  const examples: Record<(typeof MODES)[number], string> = {
    first_initial: `${firstName}${lastName ? ` ${lastName.slice(0, 1)}.` : ""}`,
    first: firstName,
    anonymous: "",
  };
  const checked: Record<(typeof ELEMENTS)[number], boolean> = {
    photos: Boolean(row?.allow_photos), weight: Boolean(row?.allow_weight) && !weightHidden,
    strength: Boolean(row?.allow_strength), training: Boolean(row?.allow_training),
  };
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("socialPost.client.title")} description={t("socialPost.client.subtitle", { org })} />
      {row && (
        <Alert tone={granted ? "success" : "info"}>
          {granted && row.consent_at ? t("socialPost.client.granted", { date: formatDate(row.consent_at, locale) }) : t("socialPost.client.requested", { org })}
        </Alert>
      )}
      <Card className="mt-4">
        <CardBody>
          <ActionForm action={grantSocialConsentAction} submitLabel={granted ? t("socialPost.client.update") : t("socialPost.client.submit")}>
            <fieldset className="space-y-1" data-testid="social-consent-elements">
              <legend className="mb-1 text-sm font-medium">{t("socialPost.client.what")}</legend>
              {ELEMENTS.map((el) => (
                <div key={el}>
                  <Checkbox name={el} label={t(`socialPost.client.elements.${el}` as MessageKey)} defaultChecked={checked[el]} disabled={el === "weight" && weightHidden} />
                  {el === "photos" && (
                    <p className="ml-7 text-xs text-fg-3">
                      {t("socialPost.client.photosHint", { count: photoCount ?? 0 })}{" "}
                      <Link href="/kunde/fortschritt#fotos" className="text-gold underline-offset-2 hover:underline">{t("socialPost.client.photosManage")}</Link>
                    </p>
                  )}
                  {el === "weight" && weightHidden && <p className="ml-7 text-xs text-fg-3">{t("socialPost.client.weightHidden")}</p>}
                </div>
              ))}
            </fieldset>
            <Field label={t("socialPost.client.quote")} hint={t("socialPost.client.quoteHint")}>
              {(p) => <Textarea {...p} name="quote" rows={3} maxLength={280} defaultValue={row?.quote ?? ""} data-testid="social-consent-quote" />}
            </Field>
            <fieldset>
              <legend className="text-sm font-medium">{t("socialPost.client.nameLabel")}</legend>
              {MODES.map((m) => (
                <label key={m} className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
                  <input type="radio" name="name_mode" value={m} defaultChecked={(row?.name_mode ?? "first_initial") === m} className="accent-[var(--cw-accent)]" />
                  {t(`loyalty.testimonials.names.${m}` as MessageKey, { example: examples[m] })}
                </label>
              ))}
            </fieldset>
            <div data-testid="social-consent-website">
              <Checkbox name="website" label={t("coachGrowth.client.website", { org })} defaultChecked={Boolean(row?.allow_website)} />
              <p className="ml-7 text-xs text-fg-3">{t("coachGrowth.client.websiteHint")}</p>
            </div>
            <Checkbox name="consent" required label={t("socialPost.client.consent", { org })} data-testid="social-consent-checkbox" />
          </ActionForm>
          {granted && <div className="mt-4 border-t border-line pt-3"><WithdrawSocialConsentButton /></div>}
        </CardBody>
      </Card>
    </div>
  );
}
