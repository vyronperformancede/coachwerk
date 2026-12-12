import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { FoodForm } from "../food-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newFood");

export default async function NewFoodPage() {
  await requirePermission("nutrition.manage");
  const { t } = await getT();
  return <div className="mx-auto max-w-3xl"><PageHeader title={t("nutrition.newFood")} /><FoodForm /></div>;
}
