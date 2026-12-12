import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { importRecipeAction } from "../../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("importRecipe");

export default async function RecipeImportPage() {
  await requirePermission("nutrition.manage");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link href="/app/ernaehrung/rezepte" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("nutrition.recipes")}</Link>
      <PageHeader title={t("recipeImport.title")} description={t("recipeImport.subtitle")} />
      <Alert tone="info">{t("recipeImport.howTo")}</Alert>
      <Card><CardBody>
        <ActionForm action={importRecipeAction} submitLabel={t("recipeImport.submit")}>
          <Field label={t("recipeImport.data")} hint={t("recipeImport.dataHint")}>{(p) => <Textarea {...p} name="data" required className="min-h-56 font-mono text-xs" />}</Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("recipeImport.sourceUrl")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="url" name="source_url" maxLength={500} />}</Field>
            <Field label={t("recipeImport.sourceNote")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="source_note" maxLength={300} placeholder={t("recipeImport.sourceNotePlaceholder")} />}</Field>
          </div>
          <Checkbox name="rights" required label={t("recipeImport.rights")} />
        </ActionForm>
      </CardBody></Card>
    </div>
  );
}
