import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatMoney } from "@/i18n/format";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { buttonClasses } from "@/components/ui/button";
import { loadSite, loadSiteQuiz, loadSiteTestimonials, loadResultsSeal, loadSiteExtras } from "@/server/site";
import { SuccessGallery } from "@/components/website/success-gallery";
import { ResultsSealView } from "@/components/website/results-seal";
import { ListChecks } from "lucide-react";
import { siteAssetUrl } from "@/lib/site";
import type { MessageKey } from "@/i18n/translate";
import { connectConfig } from "@/lib/stripe";
import { submitSiteContactAction, submitSiteWaitlistAction } from "./actions";

export async function generateMetadata({ params }: PageProps<"/coach/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const site = await loadSite(slug);
  if (!site) return {};
  const title = site.seo_title || site.headline || site.name;
  const description = site.seo_description || site.about?.slice(0, 160) || undefined;
  const photo = siteAssetUrl(site.photo_path);
  return {
    title: { absolute: title }, description,
    robots: site.noindex || site.draft ? { index: false, follow: false } : undefined,
    openGraph: { title, description, images: photo ? [photo] : undefined },
  };
}

/** Öffentliche Coach-Website: Profil, Angebote, Bewerbung und Kontakt. */
export default async function CoachSitePage({ params, searchParams }: PageProps<"/coach/[slug]">) {
  const { slug } = await params;
  const rawRef = (await searchParams).ref;
  const ref = typeof rawRef === "string" && /^[A-Za-z0-9-]{3,24}$/.test(rawRef) ? rawRef.toUpperCase() : "";
  const site = await loadSite(slug);
  if (!site) notFound();
  const [stories, quiz, seal, extras] = await Promise.all([loadSiteTestimonials(slug), loadSiteQuiz(slug, site), loadResultsSeal(slug), loadSiteExtras(slug)]);
  const gallery = extras?.gallery ?? [];
  const { t, locale } = await getT();
  const photo = siteAssetUrl(site.photo_path);
  const canBook = connectConfig().enabled && !site.draft;
  const list = (items: string[]) => <ul className="flex flex-wrap gap-2">{items.map((x) => <li key={x} className="rounded-full border border-line px-3 py-1 text-sm text-fg-2">{x}</li>)}</ul>;
  return (
    <div className="space-y-10">
      <section className="flex flex-col gap-6 sm:flex-row sm:items-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- öffentliche, bereits optimierte WebP-Datei */}
        {photo && <img src={photo} alt={t("website.photoAlt", { name: site.name })} width={160} height={160} className="size-40 shrink-0 rounded-2xl object-cover" />}
        <div className="min-w-0 space-y-3">
          <h1 className="text-3xl font-semibold text-fg">{site.headline || site.name}</h1>
          {site.headline && <p className="text-fg-2">{site.name}</p>}
          {(site.location_text || site.formats.length > 0) && (
            <p className="text-sm text-fg-3">
              {[...site.formats.map((f) => t(`website.formatNames.${f}` as MessageKey)), site.location_text].filter(Boolean).join(" · ")}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {quiz && <Link href={`/coach/${slug}/quiz`} className={buttonClasses()} data-testid="site-quiz-cta">{t("leadQuiz.cta")}</Link>}
            {site.forms[0] && <Link href={`/bewerbung/${slug}/${site.forms[0].slug}`} className={buttonClasses(quiz ? "secondary" : "primary")}>{t("coachSite.apply")}</Link>}
            {site.show_contact && <a href="#kontakt" className={buttonClasses("secondary")}>{t("coachSite.contact")}</a>}
          </div>
        </div>
      </section>

      {seal && <ResultsSealView seal={seal} />}

      {site.about && (
        <section aria-labelledby="about" className="space-y-3">
          <h2 id="about" className="text-xl font-semibold">{t("coachSite.about")}</h2>
          <p className="whitespace-pre-line break-words leading-relaxed text-fg-2">{site.about}</p>
        </section>
      )}

      {(site.focus_areas.length > 0 || site.qualifications.length > 0 || site.languages.length > 0) && (
        <section className="grid gap-6 sm:grid-cols-3">
          {site.focus_areas.length > 0 && <div className="space-y-2"><h2 className="font-semibold">{t("website.focusAreas")}</h2>{list(site.focus_areas)}</div>}
          {site.qualifications.length > 0 && <div className="space-y-2"><h2 className="font-semibold">{t("website.qualifications")}</h2>{list(site.qualifications)}</div>}
          {site.languages.length > 0 && <div className="space-y-2"><h2 className="font-semibold">{t("website.languages")}</h2>{list(site.languages)}</div>}
        </section>
      )}

      {quiz && (
        <section aria-labelledby="quiz" className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-gold/40 bg-gold/5 p-5 sm:flex-row sm:items-center">
          <ListChecks className="size-8 shrink-0 text-gold" aria-hidden />
          <div className="min-w-0 flex-1 space-y-1">
            <h2 id="quiz" className="text-lg font-semibold">{quiz.headline || t("leadQuiz.defaultHeadline")}</h2>
            <p className="text-sm text-fg-2">{t("leadQuiz.ctaText")}</p>
          </div>
          <Link href={`/coach/${slug}/quiz`} className={buttonClasses()}>{t("leadQuiz.start")}</Link>
        </section>
      )}

      {site.packages.length > 0 && (
        <section aria-labelledby="offers" className="space-y-3">
          <h2 id="offers" className="text-xl font-semibold">{t("coachSite.offers")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {site.packages.map((p) => (
              <Card key={p.id}>
                <CardHeader title={p.name} />
                <CardBody className="space-y-2">
                  {p.description && <p className="whitespace-pre-line text-sm text-fg-2">{p.description}</p>}
                  <p className="text-sm text-fg">
                    {p.price_cents != null
                      ? <>{formatMoney(p.price_cents, locale, p.currency)} <span className="text-fg-3">{t(`contracts.billing.${p.billing}` as MessageKey)}</span></>
                      : <span className="text-fg-3">{t("coachSite.priceOnRequest")}</span>}
                  </p>
                  {p.duration_months != null && <p className="text-xs text-fg-3">{t("coachSite.duration", { months: p.duration_months })}</p>}
                  {canBook && p.bookable && (
                    <Link href={`/coach/${slug}/buchen/${p.id}`} className={buttonClasses("primary", "sm")}>{t("packageBooking.bookNow")}</Link>
                  )}
                </CardBody>
              </Card>
            ))}
          </div>
        </section>
      )}

      {stories.length > 0 && (
        <section aria-labelledby="stories" className="space-y-3" data-testid="site-stories">
          <h2 id="stories" className="text-xl font-semibold">{t("loyalty.testimonials.public.title")}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {stories.map((st, i) => (
              <figure key={i} className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
                <blockquote className="whitespace-pre-line text-sm text-fg">{st.body}</blockquote>
                <figcaption className="mt-3 text-sm font-medium text-gold">{st.display_name ?? t("loyalty.testimonials.public.anonymous")}</figcaption>
              </figure>
            ))}
          </div>
          <p className="text-xs text-fg-3">{t("loyalty.testimonials.public.note", { org: site.name })}</p>
        </section>
      )}

      {gallery.length > 0 && <SuccessGallery entries={gallery} org={site.name} />}

      {extras?.waitlist && (
        <section id="warteliste" aria-labelledby="waitlist" className="space-y-3" data-testid="site-waitlist">
          <h2 id="waitlist" className="text-xl font-semibold">{t("coachGrowth.public.waitlistTitle")}</h2>
          <p className="text-sm text-fg-2">{extras.waitlist_note || t("coachGrowth.public.waitlistText")}</p>
          {extras.waitlist_count != null && extras.waitlist_count > 0 && <p className="text-xs text-fg-3">{t("coachGrowth.public.waitlistCount", { n: extras.waitlist_count })}</p>}
          <Card>
            <CardBody>
              <ActionForm action={submitSiteWaitlistAction} submitLabel={t("coachGrowth.public.waitlistSubmit")} hidden={{ slug, ref }} resetOnSuccess>
                <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("coachSite.firstName")}>{(p) => <Input {...p} name="firstName" required maxLength={80} autoComplete="given-name" />}</Field>
                  <Field label={t("coachSite.email")}>{(p) => <Input {...p} name="email" type="email" required maxLength={200} autoComplete="email" />}</Field>
                </div>
                <Field label={t("coachGrowth.public.goal")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="goal" maxLength={500} />}</Field>
                <Checkbox name="consent" required label={<>{t("coachGrowth.public.waitlistConsent")} <Link href={`/coach/${slug}/datenschutz`} className="text-gold underline">{t("leads.public.privacyLink")}</Link></>} />
              </ActionForm>
            </CardBody>
          </Card>
        </section>
      )}

      {site.forms.length > 1 && (
        <section aria-labelledby="forms" className="space-y-3">
          <h2 id="forms" className="text-xl font-semibold">{t("coachSite.applyTitle")}</h2>
          <ul className="space-y-2">
            {site.forms.map((f) => <li key={f.slug}><Link href={`/bewerbung/${slug}/${f.slug}`} className="inline-block py-2 text-gold hover:underline">{f.title}</Link></li>)}
          </ul>
        </section>
      )}

      {site.show_contact && (
        <section id="kontakt" aria-labelledby="contact" className="space-y-3">
          <h2 id="contact" className="text-xl font-semibold">{t("coachSite.contact")}</h2>
          <Card>
            <CardBody>
              {site.draft ? <p className="text-sm text-fg-3">{t("coachSite.contactDraft")}</p> : (
                <ActionForm action={submitSiteContactAction} submitLabel={t("coachSite.send")} hidden={{ slug, ref }} resetOnSuccess>
                  <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                    <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t("coachSite.firstName")}>{(p) => <Input {...p} name="firstName" required maxLength={80} autoComplete="given-name" />}</Field>
                    <Field label={t("coachSite.lastName")}>{(p) => <Input {...p} name="lastName" maxLength={80} autoComplete="family-name" />}</Field>
                    <Field label={t("coachSite.email")}>{(p) => <Input {...p} name="email" type="email" required maxLength={200} autoComplete="email" />}</Field>
                    <Field label={t("coachSite.phone")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="phone" type="tel" maxLength={40} autoComplete="tel" />}</Field>
                  </div>
                  <Field label={t("coachSite.message")}>{(p) => <Textarea {...p} name="message" required maxLength={3000} rows={5} />}</Field>
                  <Checkbox name="consent" required label={<>{t("coachSite.consent")} <Link href={`/coach/${slug}/datenschutz`} className="text-gold underline">{t("leads.public.privacyLink")}</Link></>} />
                </ActionForm>
              )}
            </CardBody>
          </Card>
        </section>
      )}
    </div>
  );
}
