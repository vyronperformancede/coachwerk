import Link from "next/link";
import { ArrowLeft, Plus } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { OffImport } from "./off-import";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("foods");
const PAGE_SIZE = 50;

export default async function FoodsPage({ searchParams }: PageProps<"/app/ernaehrung/lebensmittel">) {
  const { membership, permissions } = await requireStaff();
  const { t } = await getT();
  const sp = z.object({ q: z.string().max(60).optional().catch(undefined), page: z.coerce.number().int().min(1).max(200).catch(1), saved: z.string().optional() }).parse(await searchParams);
  const supabase = await createClient();
  let req = supabase.from("foods").select("id, name, brand, unit, kcal, protein_g, carbs_g, fat_g, source", { count: "exact" })
    .eq("organization_id", membership.organizationId).is("owner_client_id", null).is("archived_at", null);
  const q = sp.q?.replace(/[,()*%\\:"']/g, " ").trim();
  if (q) req = /^[0-9]{6,14}$/.test(q) ? req.eq("barcode", q) : req.or(`name.ilike.%${q}%,brand.ilike.%${q}%`);
  const from = (sp.page - 1) * PAGE_SIZE;
  const { data: foods, count } = await req.order("name").range(from, from + PAGE_SIZE - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const canManage = permissions.has("nutrition.manage");
  const fmt = (v: number | null) => (v === null ? "–" : String(Number(v)));

  return (
    <>
      <Link href="/app/ernaehrung" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutrition.title")}</Link>
      <PageHeader title={t("nutrition.foods")} actions={canManage && <ButtonLink href="/app/ernaehrung/lebensmittel/neu"><Plus className="size-4" aria-hidden />{t("nutrition.newFood")}</ButtonLink>} />
      {sp.saved && <Alert tone="success" className="mb-4">{t("nutrition.foodSaved")}</Alert>}
      {canManage && <OffImport />}
      <form className="mb-4 flex gap-2" role="search">
        <label htmlFor="food-q" className="sr-only">{t("nutrition.searchFoods")}</label>
        <Input id="food-q" name="q" type="search" defaultValue={sp.q} placeholder={t("nutrition.searchFoods")} />
        <button type="submit" className={buttonClasses("secondary")}>{t("common.search")}</button>
      </form>
      {!foods?.length ? <EmptyState title={t("nutrition.noFoods")} /> : (
        <Card tabIndex={0} className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-fg-3">
              <tr>
                <th className="p-3 font-medium">{t("training.name")}</th>
                <th className="p-3 text-right font-medium">{t("nutrition.kcal")}</th>
                <th className="p-3 text-right font-medium">{t("nutrition.protein")}</th>
                <th className="p-3 text-right font-medium">{t("nutrition.carbs")}</th>
                <th className="p-3 text-right font-medium">{t("nutrition.fat")}</th>
                <th className="p-3 font-medium">{t("nutrition.source")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {foods.map((f) => (
                <tr key={f.id}>
                  <td className="p-3">
                    {canManage ? <Link href={`/app/ernaehrung/lebensmittel/${f.id}`} className="font-medium hover:text-gold">{f.name}</Link> : <span className="font-medium">{f.name}</span>}
                    {f.brand && <span className="block text-xs text-fg-3">{f.brand}</span>}
                    <span className="block text-xs text-fg-3">{t("nutrition.per100", { unit: f.unit })}</span>
                  </td>
                  <td className="p-3 text-right tabular-nums">{fmt(f.kcal)}</td>
                  <td className="p-3 text-right tabular-nums">{fmt(f.protein_g)}</td>
                  <td className="p-3 text-right tabular-nums">{fmt(f.carbs_g)}</td>
                  <td className="p-3 text-right tabular-nums">{fmt(f.fat_g)}</td>
                  <td className="p-3"><Badge tone={f.source === "custom" ? "neutral" : "info"}>{t(f.source === "custom" ? "nutrition.sources.custom" : "nutrition.sources.open_food_facts")}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label={t("nutrition.foods")}>
          {sp.page > 1 ? <Link className={buttonClasses("secondary", "sm")} href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(sp.page - 1) })}`}>{t("common.previous")}</Link> : <span />}
          <span className="text-fg-3">{t("common.page", { page: sp.page, pages })}</span>
          {sp.page < pages ? <Link className={buttonClasses("secondary", "sm")} href={`?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), page: String(sp.page + 1) })}`}>{t("common.next")}</Link> : <span />}
        </nav>
      )}
      <p className="mt-4 text-xs text-fg-3">{t("nutrition.offAttribution")}</p>
    </>
  );
}
