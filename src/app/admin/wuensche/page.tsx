import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { requireSuperAdmin } from "@/server/auth";
import { loadAllWishes } from "@/server/admin-growth";
import { updateWishAction } from "@/server/admin-growth-actions";
import { ActionForm } from "@/components/ui/action-form";
import { Select, Textarea } from "@/components/ui/form";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { FilterChips } from "@/components/admin/insight-filters";
import { DeleteWishAdmin } from "@/components/admin-growth/buttons";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminWishes");

const STATUSES = ["new", "open", "planned", "done", "declined"] as const;

export default async function AdminWishesPage({ searchParams }: PageProps<"/admin/wuensche">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const all = (await searchParams).filter === "alle";
  const wishes = await loadAllWishes(!all);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("adminGrowth.wishesAdmin.title")} description={t("adminGrowth.wishesAdmin.lead")} />
      <FilterChips label={t("adminGrowth.wishesAdmin.title")} items={[
        { href: "/admin/wuensche", label: t("adminGrowth.wishesAdmin.filterNew"), active: !all },
        { href: "/admin/wuensche?filter=alle", label: t("adminGrowth.wishesAdmin.filterAll"), active: all },
      ]} />
      {wishes.length === 0 ? <EmptyState title={t("adminGrowth.wishesAdmin.empty")} /> : (
        <ul className="space-y-3" data-testid="admin-wishes">
          {wishes.map((w) => (
            <li key={w.id}>
              <Card>
                <CardBody className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-fg">{w.title}</p>
                    <Badge tone={w.audience === "coach" ? "gold" : "info"}>{t(`adminGrowth.wishesAdmin.audience.${w.audience}`)}</Badge>
                    <Badge>{t("adminGrowth.wishes.votes", { count: String(w.votes) })}</Badge>
                    <span className="text-xs text-fg-3">{formatDate(w.created_at, locale)}</span>
                  </div>
                  {w.body && <p className="whitespace-pre-line text-sm text-fg-2">{w.body}</p>}
                  <ActionForm action={updateWishAction} submitLabel={t("adminGrowth.wishesAdmin.save")} variant="secondary" hidden={{ id: w.id }} className="grid gap-3 sm:grid-cols-[12rem_1fr] sm:items-end">
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>{t("adminGrowth.wishesAdmin.status")}</span>
                      <Select name="status" defaultValue={w.status}>
                        {STATUSES.map((s) => <option key={s} value={s}>{t(`adminGrowth.wishes.statuses.${s}`)}</option>)}
                      </Select>
                    </label>
                    <label className="block space-y-1.5 text-sm font-medium">
                      <span>{t("adminGrowth.wishesAdmin.note")}</span>
                      <Textarea name="admin_note" rows={1} maxLength={500} defaultValue={w.admin_note ?? ""} />
                    </label>
                  </ActionForm>
                  <DeleteWishAdmin id={w.id} />
                </CardBody>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
