import { redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Textarea } from "@/components/ui/form";
import { submitTestimonialAction } from "./actions";
import { WithdrawTestimonialButton } from "./withdraw-button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("testimonial");

const MODES = ["first_initial", "first", "anonymous"] as const;

/** Erfolgsgeschichte für die Website des Coaches schreiben, ändern oder zurückziehen (nur betreute Kunden). */
export default async function TestimonialPage() {
  const { clientId, membership, firstName, lastName } = await requireClient();
  if (membership.kind === "personal") redirect("/kunde");
  const { t } = await getT();
  const supabase = await createClient();
  const { data: row } = await supabase.from("client_testimonials").select("status, body, name_mode").eq("client_id", clientId).maybeSingle();
  const org = membership.organizationName;
  const examples: Record<(typeof MODES)[number], string> = {
    first_initial: `${firstName}${lastName ? ` ${lastName.slice(0, 1)}.` : ""}`,
    first: firstName,
    anonymous: "",
  };
  const written = row && row.status !== "requested";
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("loyalty.testimonials.title")} description={t("loyalty.testimonials.subtitle", { org })} />
      {row && <Alert tone={row.status === "published" ? "success" : "info"}>{t(`loyalty.testimonials.status.${row.status}` as MessageKey)}</Alert>}
      <Card className="mt-4">
        <CardBody>
          <ActionForm action={submitTestimonialAction} submitLabel={written ? t("loyalty.testimonials.update") : t("loyalty.testimonials.submit")}>
            <Field label={t("loyalty.testimonials.body")} hint={t("loyalty.testimonials.bodyHint")}>
              {(p) => <Textarea {...p} name="body" rows={6} minLength={20} maxLength={1000} required defaultValue={row?.body ?? ""} data-testid="testimonial-body" />}
            </Field>
            <fieldset>
              <legend className="text-sm font-medium">{t("loyalty.testimonials.nameLabel")}</legend>
              {MODES.map((m) => (
                <label key={m} className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
                  <input type="radio" name="name_mode" value={m} defaultChecked={(row?.name_mode ?? "first_initial") === m} className="accent-[var(--cw-accent)]" />
                  {t(`loyalty.testimonials.names.${m}` as MessageKey, { example: examples[m] })}
                </label>
              ))}
            </fieldset>
            <Checkbox name="consent" required label={t("loyalty.testimonials.consent", { org })} data-testid="testimonial-consent" />
            {written && <p className="text-xs text-fg-3">{t("loyalty.testimonials.editHint")}</p>}
          </ActionForm>
          {written && <div className="mt-4 border-t border-line pt-3"><WithdrawTestimonialButton /></div>}
        </CardBody>
      </Card>
    </div>
  );
}
