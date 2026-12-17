import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { pageMetadata } from "@/lib/page-meta";
import { exerciseName } from "@/lib/exercise-name";
import { parseCircuits } from "@/lib/workout/circuit";
import { parseOwnExercises } from "@/lib/workout/own-circuit";
import { OwnCircuitForm } from "../own-circuit-form";

export const generateMetadata = () => pageMetadata("training");

export default async function EditOwnCircuitPage({ params }: PageProps<"/kunde/training/zirkel/[id]">) {
  const { clientId } = await requireClient();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: row } = await supabase.from("client_circuits").select("id, name, config, exercises").eq("id", id).eq("client_id", clientId).maybeSingle();
  const config = parseCircuits([row?.config])[0];
  if (!row || !config) notFound();
  const list = parseOwnExercises(row.exercises);
  const { data: ex } = await supabase.from("exercises").select("id, name_de, name_en, name_tr").in("id", list.map((e) => e.exercise_id));
  const exercises = list.flatMap((e) => {
    const x = ex?.find((y) => y.id === e.exercise_id);
    return x ? [{ ...e, name: exerciseName(x, locale) }] : [];
  });
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/kunde/training" className={buttonClasses("ghost", "sm")}><ArrowLeft className="size-4" aria-hidden />{t("workout.title")}</Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("circuit.own.editTitle")}</h1>
      <Card><CardBody><OwnCircuitForm initial={{ id: row.id, name: row.name, config, exercises }} /></CardBody></Card>
    </div>
  );
}
