import Link from "next/link";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { pageMetadata } from "@/lib/page-meta";
import { siteAssetUrl } from "@/lib/site";
import { appIconUrl } from "@/lib/app-branding";
import { domainRecords } from "@/server/vercel-domains";
import { formatDateTime } from "@/i18n/format";
import { brand } from "@/config/brand";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { uploadSiteImageAction, removeSiteImageAction } from "@/app/app/website/actions";
import {
  checkCustomDomainAction, removeAppIconAction, removeCustomDomainAction, saveAppBrandingAction, saveCustomDomainAction, uploadAppIconAction,
} from "./actions";

export const generateMetadata = () => pageMetadata("appBranding");

/** Business: Kunden-App im eigenen Look – Name, Farbe, Logo, Startbildschirm-Icon und optional eigene Domain. */
export default async function AppBrandingPage() {
  await requireFeature("branding");
  const { membership } = await requirePermission("organization.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [{ data: o }, { data: domainsOn }] = await Promise.all([
    supabase.from("organizations").select("name, app_name, accent_color, logo_path, app_icon_path, custom_domain, custom_domain_verified_at").eq("id", membership.organizationId).single(),
    supabase.rpc("custom_domains_enabled"),
  ]);
  const name = o?.app_name || o?.name || "";
  const logo = siteAssetUrl(o?.logo_path);
  const icon = o?.app_icon_path ? appIconUrl(o.app_icon_path, 192) : null;
  const accent = o?.accent_color ?? brand.gold;
  const domain = o?.custom_domain ?? null;
  const verified = !!(domain && o?.custom_domain_verified_at);
  const records = domain && !verified && domainsOn ? await domainRecords(domain) : [];
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("appBranding.title")} description={t("appBranding.subtitle")} />

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          <Card>
            <CardHeader title={t("appBranding.basics")} description={t("appBranding.basicsHint")} />
            <CardBody>
              <ActionForm action={saveAppBrandingAction} submitLabel={t("common.save")}>
                <Field label={t("appBranding.appName")} hint={t("appBranding.appNameHint")} optionalLabel={t("common.optional")}>
                  {(p) => <Input {...p} name="app_name" maxLength={30} minLength={2} defaultValue={o?.app_name ?? ""} placeholder={o?.name ?? ""} />}
                </Field>
                <Field label={t("settings.accentColor")} hint={t("appBranding.accentHint")} optionalLabel={t("common.optional")}>
                  {(p) => <Input {...p} name="accent_color" defaultValue={o?.accent_color ?? ""} pattern="#[0-9A-Fa-f]{6}" placeholder="#CFAE5A" />}
                </Field>
              </ActionForm>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("appBranding.logo")} description={t("appBranding.logoHint")} />
            <CardBody className="space-y-3">
              {logo
                // eslint-disable-next-line @next/next/no-img-element -- öffentliche Storage-URL, bereits als WebP optimiert
                ? <img src={logo} alt={t("website.logoAlt", { name: o?.name ?? "" })} className="h-16 w-auto" data-testid="branding-logo" />
                : <p className="text-xs text-fg-3">{t("website.noImage")}</p>}
              <ActionForm action={uploadSiteImageAction} submitLabel={t("website.upload")} variant="secondary" hidden={{ kind: "logo" }}>
                <Field label={t("website.chooseFile")} hint={t("website.fileHint")}>{(p) => <Input {...p} type="file" name="file" accept="image/jpeg,image/png,image/webp" required />}</Field>
              </ActionForm>
              {logo && <form action={removeSiteImageAction}><input type="hidden" name="kind" value="logo" /><Button type="submit" variant="ghost" size="sm">{t("website.removeImage")}</Button></form>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t("appBranding.icon")} description={t("appBranding.iconHint")} />
            <CardBody className="space-y-3">
              {icon
                // eslint-disable-next-line @next/next/no-img-element -- öffentliche Storage-URL (PNG)
                ? <img src={icon} alt="" className="size-20 rounded-[22%]" data-testid="branding-icon" />
                : <p className="text-xs text-fg-3">{t("appBranding.noIcon")}</p>}
              <ActionForm action={uploadAppIconAction} submitLabel={t("website.upload")} variant="secondary">
                <Field label={t("website.chooseFile")} hint={t("appBranding.iconFileHint")}>{(p) => <Input {...p} type="file" name="file" accept="image/jpeg,image/png,image/webp" required />}</Field>
              </ActionForm>
              {icon && <form action={removeAppIconAction}><Button type="submit" variant="ghost" size="sm">{t("website.removeImage")}</Button></form>}
            </CardBody>
          </Card>

          {domainsOn && (
            <Card>
              <CardHeader title={t("appBranding.domain.title")} description={t("appBranding.domain.hint")}
                action={domain ? <Badge tone={verified ? "success" : "warning"}>{t(verified ? "appBranding.domain.active" : "appBranding.domain.waiting")}</Badge> : undefined} />
              <CardBody className="space-y-4">
                {verified && domain && (
                  <Alert tone="success">
                    {t("appBranding.domain.liveAt")}{" "}
                    <Link href={`https://${domain}/kunde`} target="_blank" className="font-medium text-gold hover:underline">https://{domain}</Link>
                    {o?.custom_domain_verified_at && <span className="block text-xs text-fg-3">{t("appBranding.domain.since", { date: formatDateTime(o.custom_domain_verified_at, locale) })}</span>}
                  </Alert>
                )}
                {records.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm">{t("appBranding.domain.dnsIntro")}</p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm" data-testid="dns-records">
                        <thead className="text-xs text-fg-3"><tr><th className="py-1 pr-3">{t("appBranding.domain.type")}</th><th className="py-1 pr-3">{t("appBranding.domain.name")}</th><th className="py-1">{t("appBranding.domain.value")}</th></tr></thead>
                        <tbody>
                          {records.map((r) => (
                            <tr key={`${r.type}-${r.name}`} className="border-t border-line"><td className="py-2 pr-3 font-mono">{r.type}</td><td className="py-2 pr-3 font-mono">{r.name}</td><td className="break-all py-2 font-mono">{r.value}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-fg-3">{t("appBranding.domain.dnsWait")}</p>
                    <ActionForm action={checkCustomDomainAction} submitLabel={t("appBranding.domain.check")} variant="secondary" />
                  </div>
                )}
                <ActionForm action={saveCustomDomainAction} submitLabel={t(domain ? "appBranding.domain.change" : "appBranding.domain.connect")}>
                  <Field label={t("appBranding.domain.field")} hint={t("appBranding.domain.fieldHint")}>
                    {(p) => <Input {...p} name="domain" defaultValue={domain ?? ""} placeholder="app.dein-coaching.de" inputMode="url" autoCapitalize="none" spellCheck={false} required />}
                  </Field>
                </ActionForm>
                {domain && <form action={removeCustomDomainAction}><Button type="submit" variant="ghost" size="sm">{t("appBranding.domain.remove")}</Button></form>}
                <p className="text-xs text-fg-3">{t("appBranding.domain.limits")}</p>
              </CardBody>
            </Card>
          )}
        </div>

        {/* Vorschau mit den gespeicherten Werten */}
        <aside aria-label={t("appBranding.preview")} className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <p className="text-sm font-medium">{t("appBranding.preview")}</p>
          <div className="overflow-hidden rounded-[28px] border border-line bg-bg-2 shadow-lg" data-testid="branding-preview">
            <div className="flex h-14 items-center border-b border-line px-4">
              {logo
                // eslint-disable-next-line @next/next/no-img-element -- Vorschau des Coach-Logos
                ? <img src={logo} alt={name} className="h-8 max-w-[170px] object-contain object-left" />
                : <span className="truncate font-semibold" style={{ color: accent }}>{name}</span>}
            </div>
            <div className="space-y-3 p-4">
              <p className="text-sm font-semibold">{t("appBranding.previewHello")}</p>
              <div className="rounded-xl border border-line p-3 text-xs text-fg-2">{t("appBranding.previewCard")}</div>
              <span className="inline-flex rounded-lg px-3 py-2 text-xs font-semibold text-black" style={{ backgroundColor: accent }}>{t("appBranding.previewButton")}</span>
              <p className="pt-2 text-[10px] tracking-wider text-fg-3">{brand.poweredBy}</p>
            </div>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-2xl border border-line p-4" data-testid="branding-homescreen">
            {icon
              // eslint-disable-next-line @next/next/no-img-element -- Vorschau des App-Icons
              ? <img src={icon} alt="" className="size-16 rounded-[22%]" />
              // eslint-disable-next-line @next/next/no-img-element -- ohne eigenes Icon bleibt das Produkt-Icon
              : <img src={brand.icons.png192} alt="" className="size-16 rounded-[22%]" />}
            <span className="max-w-24 truncate text-xs">{name.slice(0, 12)}</span>
            <span className="text-[10px] text-fg-3">{t("appBranding.homescreen")}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
