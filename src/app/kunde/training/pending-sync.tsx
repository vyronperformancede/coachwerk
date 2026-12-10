"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/feedback";
import { pendingSessions } from "@/lib/offline/workout-store";
import { syncAllPending } from "./sync";

/** Synchronisiert offline erfasste Trainings, sobald eine Verbindung besteht. */
export function PendingSync() {
  const { t } = useT();
  const router = useRouter();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    let active = true;
    const run = async () => {
      const before = (await pendingSessions()).length;
      if (!active) return;
      setPending(before);
      if (!before || !navigator.onLine) return;
      const left = await syncAllPending();
      if (!active) return;
      setPending(left);
      if (left < before) router.refresh();
    };
    run();
    window.addEventListener("online", run);
    return () => { active = false; window.removeEventListener("online", run); };
  }, [router]);

  if (!pending) return null;
  return <Alert tone="warning">{t("workout.pending", { count: pending })}</Alert>;
}
