import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatMoney } from "@/i18n/format";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { loadSite } from "@/server/site";
import { loadBookablePackage, bookingToday } from "@/server/package-booking";
import { bookingContractText } from "@/server/package-booking-text";
import type { MessageKey } from "@/i18n/translate";
import { startBookingAction } from "../actions";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Buchungsseite eines Pakets: Zusammenfassung, Vertragstext, Angaben und Weiterleitung zur Zahlung beim Coach. */
export default async function BookPackagePage({ params, searchParams }: PageProps<"/coach/[slug]/buchen/[packageId]">) {
  const { slug, packageId } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(packageId)) notFound();
  const site = await loadSite(slug);
  if (!site || site.draft) notFound();
  const pkg = await loadBookablePackage(slug, packageId);
  if (!pkg) notFound();
  const { t, locale } = await getT();
  const p = pkg.package;
  const today = bookingToday(pkg);
  const preview = bookingContractText(pkg, { first: t("packageBooking.youPlaceholder"), full: t("packageBooking.youPlaceholder") }, today, t, locale);
  const billing = t(`contracts.billing.${p.billing}` as MessageKey);
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href={`/coach/${slug}`} className="inline-block py-2 text-sm text-fg-2 hover:text-fg">← {site.name}</Link>
      <h1 className="text-2xl font-semibold">{t("packageBooking.title", { package: p.name })}</h1>
      {sp.abgebrochen === "1" && <Alert tone="warning">{t("packageBooking.cancelled")}</Alert>}

      <Card>
        <CardHeader title={t("packageBooking.summary")} />
        <CardBody className="space-y-2 text-sm">
          {p.description && <p className="whitespace-pre-line break-words text-fg-2">{p.description}</p>}
          <p className="text-lg font-semibold text-fg">{formatMoney(p.price_cents, locale, p.currency)} <span className="text-sm font-normal text-fg-3">{billing}</span></p>
          {p.billing !== "one_time" && <p className="text-fg-2">{t("packageBooking.recurringHint", { billing })}</p>}
          {p.duration_months != null && <p className="text-fg-2">{t("coachSite.duration", { months: p.duration_months })}</p>}
          {p.min_term_months > 0 && <p className="text-fg-2">{t("packageBooking.minTerm", { months: p.min_term_months })}</p>}
          {p.billing !== "one_time" && <p className="text-fg-2">{t("packageBooking.notice", { days: p.notice_days })}</p>}
          {p.services.length > 0 && <ul className="list-disc space-y-1 pl-5 text-fg-2">{p.services.map((s) => <li key={s} className="break-words">{s}</li>)}</ul>}
          <p className="text-xs text-fg-3">{t("packageBooking.provider", { provider: pkg.legal_name || pkg.org_name })}</p>
        </CardBody>
      </Card>

      <details className="rounded-xl border border-line p-4">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{t("packageBooking.contractShow")}</summary>
        <pre className="mt-3 max-h-96 overflow-y-auto whitespace-pre-wrap break-words font-sans text-sm text-fg-2">{preview}</pre>
      </details>

      <Card>
        <CardHeader title={t("packageBooking.yourDetails")} />
        <CardBody>
          <ActionForm action={startBookingAction} submitLabel={t("packageBooking.submit")} hidden={{ slug, packageId }}>
            <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
              <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("coachSite.firstName")}>{(f) => <Input {...f} name="firstName" required maxLength={80} autoComplete="given-name" />}</Field>
              <Field label={t("coachSite.lastName")}>{(f) => <Input {...f} name="lastName" required maxLength={80} autoComplete="family-name" />}</Field>
              <Field label={t("coachSite.email")} hint={t("packageBooking.emailHint")}>{(f) => <Input {...f} name="email" type="email" required maxLength={200} autoComplete="email" />}</Field>
              <Field label={t("coachSite.phone")} optionalLabel={t("common.optional")}>{(f) => <Input {...f} name="phone" type="tel" maxLength={40} autoComplete="tel" />}</Field>
            </div>
            <Checkbox name="terms" required label={t("packageBooking.termsConsent", { provider: pkg.legal_name || pkg.org_name })} />
            <Checkbox name="privacy" required label={<>{t("packageBooking.privacyConsent")} <Link href={`/coach/${slug}/datenschutz`} className="text-gold underline">{t("leads.public.privacyLink")}</Link></>} />
            <Checkbox name="adult" required label={t("packageBooking.adult")} />
            <Checkbox name="earlyStart" label={t("packageBooking.earlyStart")} />
            <p className="text-xs text-fg-3">{t("packageBooking.paymentNote", { provider: pkg.legal_name || pkg.org_name })}</p>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
