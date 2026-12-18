"use client";

import { useEffect, useState } from "react";
import { Play } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader } from "@/components/ui/feedback";
import { getOfflinePack } from "@/lib/offline/plan-store";
import type { OfflinePack } from "@/lib/offline/plan-pack";
import { latestOpenLocalSession, pendingSessions } from "@/lib/offline/workout-store";
import { WorkoutTracker } from "@/app/kunde/training/session/tracker";
import { syncAllPending } from "@/app/kunde/training/sync";

const PATHS = { home: "/offline/training", session: "/offline/training" };

/** Liste der gespeicherten Plantage bzw. Tracker für einen Tag/eine laufende Session – komplett aus IndexedDB. */
export function OfflineTrainer() {
  const { t, locale } = useT();
  const [pack, setPack] = useState<OfflinePack | null | undefined>(undefined);
  const [route, setRoute] = useState<{ id: string | null; day: string | null } | null>(null);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [open, setOpen] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- URL nur im Browser bekannt (Seite kommt aus dem Cache)
    setRoute({ id: sp.get("id"), day: sp.get("day") });
    getOfflinePack().then(setPack);
    latestOpenLocalSession().then((s) => setOpen(s ? { id: s.id, title: s.title } : null));
    const run = async () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) await syncAllPending().catch(() => 0);
      setPending((await pendingSessions()).length);
    };
    run();
    window.addEventListener("online", run);
    window.addEventListener("offline", run);
    return () => { window.removeEventListener("online", run); window.removeEventListener("offline", run); };
  }, []);

  if (!route || pack === undefined) return <p className="p-6 text-center text-fg-3">{t("common.loading")}</p>;

  const day = route.day ? pack?.days.find((d) => d.dayId === route.day) : null;
  if (route.id || day) {
    return (
      <WorkoutTracker
        paths={PATHS}
        sessionId={route.id}
        serverState={null}
        template={day ? day.template : null}
        previous={pack?.previous ?? {}}
        records={pack?.records ?? {}}
        videos={{}}
      />
    );
  }

  return (
    <div className="space-y-4" data-testid="offline-trainer">
      <PageHeader title={t("sTraining.offline.pageTitle")} description={t("sTraining.offline.pageLead")} />
      <Alert tone={online ? "info" : "warning"}>
        {t(online ? "sTraining.offline.online" : "sTraining.offline.offlineNow")}
      </Alert>
      {pending > 0 && <Alert tone="warning">{t("sTraining.offline.pending", { count: pending })}</Alert>}
      {open && (
        <Card>
          <CardHeader title={t("sTraining.offline.openSessions")} />
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4">
            <span className="text-sm">{open.title}</span>
            <a href={`/offline/training?id=${open.id}`} className={buttonClasses("primary", "sm")}>{t("sTraining.offline.continue")}</a>
          </div>
        </Card>
      )}
      {!pack?.days.length ? (
        <EmptyState title={t("sTraining.offline.empty")} text={t("sTraining.offline.emptyHint")} />
      ) : (
        <Card>
          <CardHeader
            title={pack.program ? t("sTraining.offline.program", { program: pack.program, week: pack.weekLabel ?? "" }) : t("sTraining.offline.title")}
            description={t("sTraining.offline.saved", { days: pack.days.length, date: formatDateTime(pack.savedAt, locale) })} />
          <ul className="divide-y divide-line">
            {pack.days.map((d) => (
              <li key={d.dayId} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{t(`training.weekdays.${d.dayIndex}` as MessageKey)}</p>
                  <p className="truncate text-xs text-fg-3">{d.title} · {d.template.exercises.length} {t("nav.exercises")}</p>
                </div>
                <a href={`/offline/training?day=${d.dayId}`} className={buttonClasses("primary", "sm")} data-testid="offline-start">
                  <Play className="size-4" aria-hidden />{t("sTraining.offline.start")}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <a href="/kunde/training" className={buttonClasses("ghost", "sm")}>{t("sTraining.offline.toApp")}</a>
    </div>
  );
}
