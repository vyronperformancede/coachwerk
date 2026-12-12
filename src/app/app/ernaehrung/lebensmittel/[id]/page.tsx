import { notFound } from "next/navigation";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/feedback";
import { FoodForm } from "../food-form";
import { cleanMicros } from "@/lib/nutrition/micros";
import { archiveFoodAction } from "../../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("foods");

export default async function EditFoodPage({ params }: PageProps<"/app/ernaehrung/lebensmittel/[id]">) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  await requirePermission("nutrition.manage");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: f } = await supabase.from("foods").select("*").eq("id", id).is("owner_client_id", null).maybeSingle();
  if (!f) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={t("nutrition.editFood")} actions={
        <form action={archiveFoodAction}><input type="hidden" name="id" value={f.id} /><Button type="submit" variant="ghost">{t("common.archive")}</Button></form>
      } />
      {f.source === "open_food_facts" && (
        <p className="text-sm text-fg-3">{t("nutrition.source")}: {t("nutrition.sources.open_food_facts")} ({f.source_ref}){f.source_retrieved_at ? `, ${formatDate(f.source_retrieved_at, locale)}` : ""}</p>
      )}
      <FoodForm values={{ ...f, micros: null, portions: null, ...Object.fromEntries(Object.entries(cleanMicros(f.micros)).map(([k, v]) => [`micro_${k}`, v])), id: f.id }} />
    </div>
  );
}
