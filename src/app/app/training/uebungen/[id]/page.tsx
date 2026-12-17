import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ExternalLink } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { librarySlug, MUSCLE_IMAGE_LANGS, muscleImageUrl } from "@/lib/training/muscle-images";
import { requireStaff } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ExerciseForm } from "../exercise-form";
import { addExerciseAlternativeAction, archiveExerciseAction, deleteExerciseVideoAction, removeExerciseAlternativeAction, searchExercisesAction } from "../../actions";
import { ExerciseVideoManager } from "@/components/training/exercise-video-manager";
import { ExerciseAlternatives } from "@/components/training/exercise-alternatives";
import { pageMetadata } from "@/lib/page-meta";
import { exerciseName, exerciseSecondaryName, exerciseTexts } from "@/lib/exercise-name";

export const generateMetadata = () => pageMetadata("exercise");

export default async function ExercisePage({ params, searchParams }: PageProps<"/app/training/uebungen/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const { permissions, membership } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: e } = await supabase.from("exercises").select("*, exercise_media(id, kind, url, title, storage_path, status, organization_id, created_at)").eq("id", id).maybeSingle();
  if (!e) notFound();
  const video = e.exercise_media?.find((m) => m.kind === "video_url")?.url ?? null;
  const isCustom = e.organization_id !== null;
  const slug = librarySlug(e);
  const muscleImage = muscleImageUrl(slug, locale);
  const texts = exerciseTexts(e, locale);
  const canEdit = isCustom && permissions.has("exercises.manage") && sp.edit === "1";

  // Eigenes Video der Organisation (neuestes fertiges) und hinterlegte Alternativen (beide Richtungen)
  const ownVideo = (e.exercise_media ?? [])
    .filter((m) => m.kind === "video" && m.storage_path && m.status === "ready" && m.organization_id === membership.organizationId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
  const { data: altPairs } = await supabase.from("exercise_alternatives").select("id, exercise_id, alternative_id")
    .eq("organization_id", membership.organizationId).or(`exercise_id.eq.${e.id},alternative_id.eq.${e.id}`).limit(40);
  const altIds = [...new Set((altPairs ?? []).map((p) => (p.exercise_id === e.id ? p.alternative_id : p.exercise_id)))];
  const { data: altEx } = altIds.length ? await supabase.from("exercises").select("id, name_de, name_en, name_tr").in("id", altIds) : { data: [] as { id: string; name_de: string; name_en: string | null; name_tr: string | null }[] };
  const alternatives = (altPairs ?? []).map((p) => {
    const other = p.exercise_id === e.id ? p.alternative_id : p.exercise_id;
    return { id: p.id, exerciseId: other, name: exerciseName(altEx?.find((x) => x.id === other), locale) };
  }).filter((a, i, arr) => arr.findIndex((b) => b.exerciseId === a.exerciseId) === i).sort((a, b) => a.name.localeCompare(b.name));
  const canManage = permissions.has("exercises.manage");

  const { data: similar } = await supabase
    .from("exercises")
    .select("id, name_de, name_en, name_tr")
    .eq("primary_muscle", e.primary_muscle)
    .neq("id", e.id)
    .is("archived_at", null)
    .limit(6);

  if (canEdit) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title={e.name_de} />
        <ExerciseForm values={{ ...e, video_url: video }} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {sp.saved && <Alert tone="success">{t("training.exerciseSaved")}</Alert>}
      <PageHeader
        title={exerciseName(e, locale)}
        description={exerciseSecondaryName(e, locale) ?? undefined}
        actions={isCustom && permissions.has("exercises.manage") && (
          <>
            <Link href={`/app/training/uebungen/${e.id}?edit=1`} className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-sm hover:border-gold">{t("common.edit")}</Link>
            <form action={archiveExerciseAction}>
              <input type="hidden" name="id" value={e.id} />
              <Button type="submit" variant="ghost">{t("training.archive")}</Button>
            </form>
          </>
        )}
      />
      <div className="flex flex-wrap gap-2">
        <Badge tone={isCustom ? "gold" : "neutral"}>{isCustom ? t("training.customBadge") : t("training.libraryBadge")}</Badge>
        <Badge>{t(`training.muscles.${e.primary_muscle}` as MessageKey)}</Badge>
        {e.secondary_muscles.map((m) => <Badge key={m}>{t(`training.muscles.${m}` as MessageKey)}</Badge>)}
        <Badge>{t(`training.equipments.${e.equipment}` as MessageKey)}</Badge>
        <Badge>{t(`training.difficulties.${e.difficulty}` as MessageKey)}</Badge>
        <Badge>{t(`training.measures.${e.measure}` as MessageKey)}</Badge>
        {e.is_unilateral && <Badge>{t("training.unilateral")}</Badge>}
      </div>
      {(e.primary_muscle === "rehab_general" || e.primary_muscle === "mobility") && <Alert tone="info">{t("training.rehabNotice")}</Alert>}
      {texts.description && <p className="text-fg-2">{texts.description}</p>}
      {muscleImage && (
        <Card><CardHeader title={t("training.muscleImageTitle")} /><CardBody className="space-y-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- statisches, bereits optimiertes WebP */}
          <img src={muscleImage} alt={t("training.muscleImageAlt", { name: exerciseName(e, locale) })} width={720} height={900} loading="lazy"
            className="mx-auto h-auto w-full max-w-sm rounded-lg border border-line" />
          <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-fg-3">
            <span className="inline-flex items-center gap-1"><Download className="size-4" aria-hidden />{t("training.muscleImageDownload")}:</span>
            {MUSCLE_IMAGE_LANGS.map((lang) => (
              <a key={lang} href={muscleImageUrl(slug, lang) ?? undefined} download={`${slug}-${lang}.webp`} className="inline-flex min-h-11 items-center text-gold hover:underline">
                {t(`training.muscleImageLangs.${lang}`)}
              </a>
            ))}
          </p>
        </CardBody></Card>
      )}
      {video && (
        <a href={video} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-2 text-gold hover:underline">
          <ExternalLink className="size-4" aria-hidden />{t("training.openVideo")}
        </a>
      )}
      {(canManage || ownVideo) && (
        <Card id="uebungsvideo" className="scroll-mt-4"><CardHeader title={t("trainingTools.video.title")} /><CardBody>
          {canManage
            ? <ExerciseVideoManager exerciseId={e.id} exerciseName={exerciseName(e, locale)} video={ownVideo ? { id: ownVideo.id } : null} isLibrary={!isCustom} deleteAction={deleteExerciseVideoAction} />
            : ownVideo && <video src={`/api/exercise-videos/${ownVideo.id}`} controls playsInline preload="metadata" className="aspect-video w-full rounded-lg border border-line bg-black" />}
        </CardBody></Card>
      )}
      <Card><CardHeader title={t("trainingTools.swap.coachTitle")} /><CardBody>
        <ExerciseAlternatives exerciseId={e.id} items={alternatives} canEdit={canManage}
          search={searchExercisesAction} addAction={addExerciseAlternativeAction} removeAction={removeExerciseAlternativeAction} />
      </CardBody></Card>
      {texts.instructions.length > 0 && (
        <Card><CardHeader title={t("training.instructions")} /><CardBody>
          <ol className="list-decimal space-y-1 pl-5 text-fg-2">{texts.instructions.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </CardBody></Card>
      )}
      {texts.mistakes.length > 0 && (
        <Card><CardHeader title={t("training.mistakes")} /><CardBody>
          <ul className="list-disc space-y-1 pl-5 text-fg-2">{texts.mistakes.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </CardBody></Card>
      )}
      {e.tags.length > 0 && <p className="text-sm text-fg-3">{t("training.tags")}: {e.tags.join(", ")}</p>}
      {!!similar?.length && (
        <Card><CardHeader title={t("training.similar")} /><CardBody>
          <ul className="grid gap-1 sm:grid-cols-2">
            {similar.map((s) => <li key={s.id}><Link href={`/app/training/uebungen/${s.id}`} className="inline-flex min-h-11 items-center text-fg-2 hover:text-gold">{exerciseName(s, locale)}</Link></li>)}
          </ul>
        </CardBody></Card>
      )}
    </div>
  );
}
