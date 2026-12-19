"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeartPulse, RefreshCw } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDateTime } from "@/i18n/format";
import { isNativeIos } from "@/lib/native/bridge";
import { LABELLED_WORKOUTS, SYNC_KINDS, workoutLabel, type SyncKind, type SyncPrefs } from "@/lib/native/health-sync";
import { deleteHealthDataAction } from "@/server/health-sync-actions";
import { healthPlugin, loadPrefs, runHealthSync, savePrefs } from "@/components/native/health-sync-run";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/form";
import { ConfirmButton } from "@/components/ui/confirm-button";

/** Übersetzte Bezeichnung eines HealthKit-Workouts (für „Sonstiges“). */
export function useWorkoutLabel() {
  const { t } = useT();
  return (type: string) => (LABELLED_WORKOUTS as readonly string[]).includes(type) ? t(`healthSync.workoutTypes.${type}` as MessageKey) : workoutLabel(type);
}

/** Seite /kunde/apple-health: Auswahl, Verbinden, Abgleich, Löschen. Im Browser nur ein Hinweis auf die App. */
export function HealthSyncPanel({ recoveryOn }: { recoveryOn: boolean }) {
  const { t, locale } = useT();
  const router = useRouter();
  const label = useWorkoutLabel();
  const [state, setState] = useState<"loading" | "browser" | "unavailable" | "ready">("loading");
  const [prefs, setPrefs] = useState<SyncPrefs | null>(null);
  const [msg, setMsg] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!isNativeIos()) { setState("browser"); return; }
    setPrefs(loadPrefs());
    void healthPlugin().then((h) => setState(h ? "ready" : "unavailable"));
  }, []);

  const update = (p: SyncPrefs) => { setPrefs(p); savePrefs(p); };

  const sync = (ask: boolean) => start(async () => {
    const h = await healthPlugin();
    if (!h || !prefs) return;
    try {
      const p = { ...prefs, recovery: prefs.recovery && recoveryOn };
      const r = await runHealthSync(h, p, { ask, label });
      const next = { ...prefs, linked: true, last: Date.now() };
      update(next);
      try { if (p.recovery) localStorage.setItem("ai1.appleHealth.linked", "1"); } catch { /* egal */ }
      if (r.failed && !r.measurements && !r.workouts) setMsg({ tone: "warning", text: t("healthSync.failed") });
      else if (!r.measurements && !r.workouts && !r.recovery) setMsg({ tone: "success", text: t("healthSync.nothing") });
      else setMsg({ tone: "success", text: t("healthSync.synced", { measurements: String(r.measurements + r.recovery), workouts: String(r.workouts) }) });
      router.refresh();
    } catch {
      setMsg({ tone: "warning", text: t("healthSync.failed") });
    }
  });

  if (state === "loading") return null;
  if (state === "browser") return <Alert tone="info" data-testid="health-sync-browser">{t("healthSync.browserOnly")}</Alert>;
  if (state === "unavailable" || !prefs) return <Alert tone="warning">{t("healthSync.unavailable")}</Alert>;

  return (
    <Card data-testid="health-sync">
      <CardBody className="space-y-4 pt-5 text-sm">
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <div className="space-y-3">
          {SYNC_KINDS.map((k: SyncKind) => (
            <div key={k}>
              <Checkbox name={k} checked={k === "recovery" ? prefs[k] && recoveryOn : prefs[k]} disabled={k === "recovery" && !recoveryOn}
                onChange={(e) => update({ ...prefs, [k]: e.currentTarget.checked })}
                label={<span><span className="font-medium">{t(`healthSync.kinds.${k}.title` as MessageKey)}</span>
                  <span className="block text-xs text-fg-3">{t(`healthSync.kinds.${k}.text` as MessageKey)}</span></span>} />
              {k === "recovery" && !recoveryOn && (
                <p className="ml-7 mt-1 text-xs text-fg-3">{t("healthSync.recoveryOff")} <Link href="/kunde/erholung" className="text-gold underline">{t("healthSync.recoveryLink")}</Link></p>
              )}
            </div>
          ))}
        </div>
        <Button type="button" onClick={() => sync(true)} disabled={pending} data-testid="health-sync-run">
          {prefs.linked ? <RefreshCw className="size-4" aria-hidden /> : <HeartPulse className="size-4" aria-hidden />}
          {pending ? t("healthSync.syncing") : prefs.linked ? t("healthSync.syncNow") : t("healthSync.connect")}
        </Button>
        <p className="text-xs text-fg-3">{prefs.last ? t("healthSync.lastSync", { time: formatDateTime(new Date(prefs.last), locale) }) : t("healthSync.never")}</p>
        <p className="text-xs text-fg-3">{t("healthSync.auto")}</p>
        <p className="text-xs text-fg-3">{t("healthSync.readOnly")}</p>
        {prefs.linked && (
          <ConfirmButton label={t("healthSync.remove")} question={t("healthSync.removeQuestion")} variant="ghost"
            onConfirm={async () => { const r = await deleteHealthDataAction(); setMsg(r.error ? { tone: "warning", text: t(r.error as MessageKey) } : { tone: "success", text: t("healthSync.removed") }); router.refresh(); }} />
        )}
      </CardBody>
    </Card>
  );
}
