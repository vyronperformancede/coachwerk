"use client";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteFastAction } from "@/server/nutrition-goals-actions";

export function DeleteFastButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  return (
    <ConfirmButton label={t("common.delete")} question={t("nutriGoals.fasting.delete")} confirmLabel={t("common.delete")}
      onConfirm={async () => { await deleteFastAction(id); router.refresh(); }} />
  );
}
