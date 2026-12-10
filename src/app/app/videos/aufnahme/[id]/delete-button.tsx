"use client";
import { useT } from "@/i18n/client";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteRecordingAction } from "@/app/app/videos/actions";

export function DeleteRecordingButton({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("common.delete")} question={t("recorder.deleteQuestion")} onConfirm={async () => { const f = new FormData(); f.set("id", id); await deleteRecordingAction(f); }} />;
}
