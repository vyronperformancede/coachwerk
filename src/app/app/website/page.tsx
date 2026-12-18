import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import type { ResultsSeal } from "@/server/site";
import { ResultsSealView } from "@/components/website/results-seal";
import { requirePermission } from "@/server/auth";
import { publicEnv } from "@/lib/env";
import { siteAssetUrl, SITE_FORMATS } from "@/lib/site";
import { formatMoney } from "@/i18n/format";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button, buttonClasses } from "@/components/ui/button";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { removeSiteImageAction, saveLeadQuizAction, saveSiteAction, uploadSiteImageAction } from "./actions";
import { loadEntitlements } from "@/server/billing";
import { setTestimonialStatusAction } from "@/server/testimonial-actions";
import { formatDate } from "@/i18n/format";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("website");

export default async function WebsiteSettingsPage() {
  const { membership } = await requirePermission("organization.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const org = membership.organizationId;
  const [{ data: site }, { data: o }, { data: packages }, { data: forms }, { data: stories }, { data: quiz }, ent] = await Promise.all([
    supabase.from("coach_sites").select("*").eq("organization_id", org).maybeSingle(),
    supabase.from("organizations").select("slug, name, logo_path, accent_color").eq("id", org).single(),
    supabase.from("coaching_packages").select("id, name, price_cents, currency, billing").eq("organization_id", org).eq("is_active", true).is("archived_at", null).order("name"),
    supabase.from("lead_forms").select("slug").eq("organization_id", org).eq("is_active", true),
    supabase.from("client_testimonials").select("id, status, body, display_name, submitted_at").eq("organization_id", org).neq("status", "requested").order("submitted_at", { ascending: false }).limit(100),
    supabase.from("lead_quizzes").select("enabled, headline, intro").eq("organization_id", org).maybeSingle(),
    loadEntitlements(org),
  ]);
  const { data: sealRaw } = await supabase.rpc("results_seal_preview", { p_org: org });
  const seal = sealRaw as unknown as ResultsSeal | null;
  const { data: galleryRaw } = await supabase.rpc("success_gallery_preview", { p_org: org });
  const galleryCount = Array.isArray(galleryRaw) ? galleryRaw.length : 0;
  const sealReady = !!seal && (seal.avg_kg_12w != null || seal.checkin_rate != null);
  const quizAllowed = !!ent?.features.includes("crm");
  const url = `${publicEnv.NEXT_PUBLIC_SITE_URL}/coach/${o!.slug}`;
  const quizUrl = `${url}/quiz`;
  const photo = siteAssetUrl(site?.photo_path);
  const logo = siteAssetUrl(o?.logo_path);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title={t("website.title")} description={t("website.subtitle")} actions={
        <Link href={`/coach/${o!.slug}`} target="_blank" className={buttonClasses("secondary")}><ExternalLink className="size-4" aria-hidden />{site?.published ? t("website.view") : t("website.preview")}</Link>
      } />
      <Alert tone={site?.published ? "success" : "info"}>
        {site?.published ? t("website.isPublished", { url }) : t("website.isDraft")}
      </Alert>

      <Card>
        <CardHeader title={t("website.images")} description={t("website.imagesHint")} />
        <CardBody className="grid gap-6 sm:grid-cols-2">
          {(["photo", "logo"] as const).map((kind) => {
            const src = kind === "photo" ? photo : logo;
            return (
              <div key={kind} className="space-y-2">
                <p className="text-sm font-medium">{t(`website.${kind}` as MessageKey)}</p>
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element -- öffentliche Storage-URL, bereits als WebP optimiert
                  <img src={src} alt={t(`website.${kind}Alt` as MessageKey, { name: o!.name })} className={kind === "photo" ? "size-32 rounded-full object-cover" : "h-16 w-auto"} data-testid={`site-${kind}`} />
                ) : <p className="text-xs text-fg-3">{t("website.noImage")}</p>}
                <ActionForm action={uploadSiteImageAction} submitLabel={t("website.upload")} variant="secondary" hidden={{ kind }}>
                  <Field label={t("website.chooseFile")} hint={t("website.fileHint")}>{(p) => <Input {...p} type="file" name="file" accept="image/jpeg,image/png,image/webp" required />}</Field>
                </ActionForm>
                {src && <form action={removeSiteImageAction}><input type="hidden" name="kind" value={kind} /><Button type="submit" variant="ghost" size="sm">{t("website.removeImage")}</Button></form>}
              </div>
            );
          })}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("website.content")} />
        <CardBody>
          <ActionForm action={saveSiteAction} submitLabel={t("common.save")}>
            <Field label={t("website.headline")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="headline" maxLength={160} defaultValue={site?.headline ?? ""} placeholder={t("website.headlinePlaceholder")} />}</Field>
            <Field label={t("website.about")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="about" rows={6} maxLength={6000} defaultValue={site?.about ?? ""} />}</Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("website.focusAreas")} hint={t("website.onePerLine")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="focus_areas" rows={4} defaultValue={(site?.focus_areas ?? []).join("\n")} />}</Field>
              <Field label={t("website.languages")} hint={t("website.onePerLine")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="languages" rows={4} defaultValue={(site?.languages ?? []).join("\n")} />}</Field>
            </div>
            <Field label={t("website.qualifications")} hint={t("website.qualificationsHint")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="qualifications" rows={4} defaultValue={(site?.qualifications ?? []).join("\n")} />}</Field>
            <Checkbox name="confirm_qualifications" defaultChecked={!!site?.qualifications_confirmed_at} label={t("website.confirmQualifications")} />
            <fieldset>
              <legend className="text-sm font-medium">{t("website.formats")}</legend>
              <div className="flex flex-wrap gap-x-4">{SITE_FORMATS.map((f) => <Checkbox key={f} name="formats" value={f} defaultChecked={site?.formats.includes(f)} label={t(`website.formatNames.${f}` as MessageKey)} />)}</div>
            </fieldset>
            <Field label={t("website.location")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="location_text" maxLength={160} defaultValue={site?.location_text ?? ""} />}</Field>
            <fieldset>
              <legend className="text-sm font-medium">{t("website.offers")}</legend>
              {(packages ?? []).length === 0 ? <p className="text-xs text-fg-3">{t("website.noPackages")}</p> : (
                <div className="grid gap-x-4 sm:grid-cols-2">
                  {(packages ?? []).map((k) => <Checkbox key={k.id} name="package_ids" value={k.id} defaultChecked={site?.package_ids.includes(k.id)} label={`${k.name} · ${(k.price_cents == null ? t("contracts.priceIndividual") : formatMoney(k.price_cents, locale, k.currency))}`} />)}
                </div>
              )}
              <Checkbox name="show_prices" defaultChecked={site?.show_prices ?? true} label={t("website.showPrices")} />
            </fieldset>
            <Checkbox name="show_application" defaultChecked={site?.show_application ?? true} label={(forms ?? []).length ? t("website.showApplication") : t("website.showApplicationNone")} />
            <Checkbox name="show_contact" defaultChecked={site?.show_contact ?? true} label={t("website.showContact")} />
            <div className="space-y-2" data-testid="seal-setting">
              <Checkbox name="show_results_seal" defaultChecked={site?.show_results_seal ?? false} label={t("smart.seal.toggle")} />
              {sealReady ? <div className="space-y-1"><p className="text-xs text-fg-3">{t("smart.seal.preview")}</p><ResultsSealView seal={seal!} /></div>
                : <p className="text-xs text-fg-3">{t("smart.seal.notEnough")}</p>}
            </div>
            <div className="space-y-1" data-testid="gallery-setting">
              <Checkbox name="show_success_gallery" defaultChecked={site?.show_success_gallery ?? false} label={t("coachGrowth.site.galleryToggle")} />
              <p className="text-xs text-fg-3">{t("coachGrowth.site.galleryHint", { n: galleryCount })}</p>
            </div>
            <div className="space-y-2 rounded-lg border border-line p-3" data-testid="waitlist-setting">
              <Checkbox name="waitlist_enabled" defaultChecked={site?.waitlist_enabled ?? false} label={t("coachGrowth.site.waitlistToggle")} />
              <Field label={t("coachGrowth.site.waitlistNote")} optionalLabel={t("common.optional")} hint={t("coachGrowth.site.waitlistNoteHint")}>
                {(p) => <Input {...p} name="waitlist_note" maxLength={300} defaultValue={site?.waitlist_note ?? ""} />}
              </Field>
            </div>
            <h3 className="pt-2 text-sm font-semibold">{t("website.seo")}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("website.seoTitle")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="seo_title" maxLength={70} defaultValue={site?.seo_title ?? ""} />}</Field>
              <Field label={t("website.seoDescription")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="seo_description" maxLength={170} defaultValue={site?.seo_description ?? ""} />}</Field>
            </div>
            <Checkbox name="noindex" defaultChecked={site?.noindex ?? false} label={t("website.noindex")} />
            <h3 className="pt-2 text-sm font-semibold">{t("website.legal")}</h3>
            <Alert tone="warning">{t("website.legalHint")}</Alert>
            <Field label={t("website.imprint")}>{(p) => <Textarea {...p} name="imprint" rows={5} maxLength={8000} defaultValue={site?.imprint ?? ""} />}</Field>
            <Field label={t("website.privacy")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="privacy" rows={5} maxLength={30000} defaultValue={site?.privacy ?? ""} />}</Field>
            <div className="rounded-lg border border-gold/50 p-3">
              <Checkbox name="published" defaultChecked={site?.published ?? false} label={t("website.publish")} />
              <p className="text-xs text-fg-3">{t("website.publishHint", { url })}</p>
            </div>
          </ActionForm>
        </CardBody>
      </Card>
      <Card data-testid="site-lead-quiz">
        <CardHeader title={t("leadQuiz.settings.title")} description={t("leadQuiz.settings.hint")} action={quiz?.enabled && quizAllowed ? (
          <Link href={`/coach/${o!.slug}/quiz`} target="_blank" className={buttonClasses("ghost", "sm")}><ExternalLink className="size-4" aria-hidden />{t("leadQuiz.settings.open")}</Link>
        ) : undefined} />
        <CardBody className="space-y-3">
          {!quizAllowed ? (
            <Alert tone="info">{t("leadQuiz.settings.locked")} <Link href="/app/einstellungen/abo?funktion=crm" className="text-gold underline">{t("nav.myPlan")}</Link></Alert>
          ) : (
            <>
              {!site?.published && <Alert tone="info">{t("leadQuiz.settings.notPublished")}</Alert>}
              {quiz?.enabled && site?.published && <p className="break-all text-xs text-fg-3">{t("leadQuiz.settings.link", { url: quizUrl })}</p>}
              <ActionForm action={saveLeadQuizAction} submitLabel={t("leadQuiz.settings.save")}>
                <Checkbox name="enabled" defaultChecked={quiz?.enabled ?? false} label={t("leadQuiz.settings.enable")} />
                <Field label={t("leadQuiz.settings.headline")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="headline" maxLength={120} defaultValue={quiz?.headline ?? ""} placeholder={t("leadQuiz.defaultHeadline")} />}</Field>
                <Field label={t("leadQuiz.settings.intro")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="intro" rows={3} maxLength={600} defaultValue={quiz?.intro ?? ""} placeholder={t("leadQuiz.defaultIntro")} />}</Field>
              </ActionForm>
            </>
          )}
        </CardBody>
      </Card>
      <Card data-testid="site-testimonials">
        <CardHeader title={t("loyalty.testimonials.coach.title")} description={`${t("loyalty.testimonials.coach.hint")} ${t("loyalty.testimonials.coach.siteHint")}`} />
        <CardBody>
          {(stories ?? []).length === 0 ? <p className="text-sm text-fg-2">{t("loyalty.testimonials.coach.empty")}</p> : (
            <ul className="divide-y divide-line">
              {(stories ?? []).map((st) => (
                <li key={st.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">{st.display_name ?? t("loyalty.testimonials.coach.anonymous")}
                      {st.submitted_at && <span className="ml-2 text-xs font-normal text-fg-3">{t("loyalty.testimonials.coach.submittedOn", { date: formatDate(st.submitted_at, locale) })}</span>}
                    </span>
                    <Badge tone={st.status === "published" ? "success" : "neutral"}>{t(`loyalty.testimonials.coach.statuses.${st.status}` as MessageKey)}</Badge>
                  </div>
                  <blockquote className="whitespace-pre-wrap border-l-2 border-gold pl-3 text-sm">{st.body}</blockquote>
                  <form action={setTestimonialStatusAction}>
                    <input type="hidden" name="id" value={st.id} />
                    <input type="hidden" name="status" value={st.status === "published" ? "hidden" : "published"} />
                    <Button type="submit" size="sm" variant={st.status === "published" ? "secondary" : "primary"}>
                      {st.status === "published" ? t("loyalty.testimonials.coach.hide") : t("loyalty.testimonials.coach.publish")}
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
      <p className="text-xs text-fg-3">{t("website.domainNote")} {site?.published && <Badge tone="success">{t("website.live")}</Badge>}</p>
    </div>
  );
}
