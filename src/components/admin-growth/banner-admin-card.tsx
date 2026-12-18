import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { loadBanners, loadCoachPlans } from "@/server/admin-growth";
import { createBannerAction } from "@/server/admin-growth-actions";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Select, Textarea } from "@/components/ui/form";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/feedback";
import { DeleteBanner } from "./buttons";

const AUDIENCES = ["coach", "client", "self"] as const;

const isActive = (start: string, end: string | null) => new Date(start).getTime() <= Date.now() && (!end || new Date(end).getTime() > Date.now());

/** Gezielte Banner verwalten (Systemseite des Admin-Bereichs). */
export async function BannerAdminCard() {
  const { t, locale } = await getT();
  const [banners, plans] = await Promise.all([loadBanners(), loadCoachPlans()]);
  const planName = new Map(plans.map((p) => [p.key, p.name]));
  return (
    <Card data-testid="banner-admin">
      <CardBody className="space-y-4">
        <div>
          <h2 className="font-semibold">{t("adminGrowth.banners.title")}</h2>
          <p className="text-sm text-fg-2">{t("adminGrowth.banners.lead")}</p>
        </div>
        {banners.length === 0 ? <p className="text-sm text-fg-3">{t("adminGrowth.banners.empty")}</p> : (
          <ul className="divide-y divide-line" data-testid="banner-list">
            {banners.map((b) => {
              const active = isActive(b.starts_at, b.ends_at);
              return (
                <li key={b.id} className="space-y-1 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={active ? "success" : "neutral"}>{active ? t("adminGrowth.banners.active") : t("adminGrowth.banners.ended")}</Badge>
                    {b.audiences.map((a) => <Badge key={a} tone="gold">{t(`adminGrowth.banners.audience.${a as (typeof AUDIENCES)[number]}`)}</Badge>)}
                    <span className="text-xs text-fg-3">
                      {b.plans.length ? b.plans.map((k) => planName.get(k) ?? k).join(", ") : t("adminGrowth.banners.allPlans")}
                      {b.ends_at && ` · ${t("adminGrowth.banners.until", { date: formatDate(b.ends_at, locale) })}`}
                    </span>
                  </div>
                  <p className="whitespace-pre-line text-sm">{b.message}</p>
                  <DeleteBanner id={b.id} />
                </li>
              );
            })}
          </ul>
        )}
        <ActionForm action={createBannerAction} submitLabel={t("adminGrowth.banners.add")} resetOnSuccess>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>{t("adminGrowth.banners.message")}</span>
            <Textarea name="message" rows={2} required maxLength={500} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.banners.tone")}</span>
              <Select name="tone" defaultValue="info">
                {(["info", "warning", "success"] as const).map((x) => <option key={x} value={x}>{t(`adminGrowth.banners.tones.${x}`)}</option>)}
              </Select>
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.banners.ends")}</span>
              <Input name="ends" type="date" />
            </label>
          </div>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">{t("adminGrowth.banners.audiences")}</legend>
            <div className="flex flex-wrap gap-x-5">
              {AUDIENCES.map((a) => (
                <label key={a} className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
                  <input type="checkbox" name="audiences" value={a} defaultChecked={a === "coach"} className="size-4 accent-[var(--cw-accent)]" />
                  {t(`adminGrowth.banners.audience.${a}`)}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">{t("adminGrowth.banners.plans")}</legend>
            <div className="flex flex-wrap gap-x-5">
              {plans.map((p) => (
                <label key={p.key} className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
                  <input type="checkbox" name="plans" value={p.key} className="size-4 accent-[var(--cw-accent)]" />
                  {p.name}
                </label>
              ))}
            </div>
            <p className="text-xs text-fg-3">{t("adminGrowth.banners.plansHint")}</p>
          </fieldset>
        </ActionForm>
      </CardBody>
    </Card>
  );
}
