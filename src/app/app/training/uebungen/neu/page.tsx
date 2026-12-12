import { getT } from "@/i18n/server";
import { requirePermission } from "@/server/auth";
import { PageHeader } from "@/components/ui/feedback";
import { ExerciseForm } from "../exercise-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("newExercise");

export default async function NewExercisePage() {
  await requirePermission("exercises.manage");
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("training.newExercise")} />
      <ExerciseForm />
    </div>
  );
}
