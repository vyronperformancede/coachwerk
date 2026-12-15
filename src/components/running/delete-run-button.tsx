"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteRunAction } from "@/server/running-actions";

export function DeleteRunButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  return (
    <ConfirmButton label={t("running.detail.delete")} question={t("running.detail.deleteConfirm")} onConfirm={async () => {
      const fd = new FormData();
      fd.set("id", id);
      await deleteRunAction(fd);
      router.push("/kunde/laufen");
      router.refresh();
    }} />
  );
}
