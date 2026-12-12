"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import { ButtonLink } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { latestOpenLocalSession } from "@/lib/offline/workout-store";

/**
 * Zeigt ein auf diesem Gerät laufendes Training an, auch wenn der Server es (noch) nicht kennt –
 * z. B. nach „Zurück“ im Browser aus einer zwischengespeicherten Seite oder bei schlechtem Empfang.
 * So wird nicht versehentlich ein zweites, leeres Training gestartet.
 */
export function LocalOpenSession({ serverOpenId }: { serverOpenId: string | null }) {
  const { t } = useT();
  const [local, setLocal] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    let active = true;
    const run = () => latestOpenLocalSession().then((s) => { if (active) setLocal(s ? { id: s.id, title: s.title } : null); });
    run();
    // Bei Wiederherstellung aus dem Browser-Cache (Zurück-Taste) erneut prüfen
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) run(); };
    window.addEventListener("pageshow", onShow);
    return () => { active = false; window.removeEventListener("pageshow", onShow); };
  }, []);

  if (!local || local.id === serverOpenId) return null;
  return (
    <Alert tone="info">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>{t("workout.openLocal", { title: local.title })}</span>
        <ButtonLink href={`/kunde/training/session?id=${local.id}`} size="sm">{t("workout.continue")}</ButtonLink>
      </div>
    </Alert>
  );
}
