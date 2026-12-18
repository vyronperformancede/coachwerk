"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse, RefreshCw } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { isNativeIos, nativePlugin } from "@/lib/native/bridge";
import { aggregateRecoveryDays, type HealthSampleLike } from "@/lib/recovery/apple-health";
import { importAppleHealthAction } from "@/server/recovery-actions";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Card, CardBody, CardHeader } from "@/components/ui/card";

type HealthPlugin = {
  isAvailable(): Promise<{ available: boolean }>;
  requestAuthorization(o: { read: string[] }): Promise<unknown>;
  readSamples(o: { dataType: string; startDate: string; endDate: string; limit: number }): Promise<{ samples: HealthSampleLike[] }>;
};

const TYPES = ["sleep", "restingHeartRate", "heartRateVariability"] as const;
const KEY = "ai1.appleHealth.linked";
const DAYS = 14;

/**
 * Nur in der iOS-App sichtbar: liest Schlaf, Ruhepuls und HRV direkt aus Apple Health (ohne Kurzbefehl).
 * Nach der ersten Freigabe gleicht die Seite bei jedem Öffnen automatisch ab.
 */
export function NativeHealthSync() {
  const { t } = useT();
  const router = useRouter();
  const [health, setHealth] = useState<HealthPlugin | null>(null);
  const [linked, setLinked] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!isNativeIos()) return;
    const h = nativePlugin<HealthPlugin>("Health");
    if (!h) return;
    void h.isAvailable().then((r) => { if (r.available) { setHealth(h); setLinked(localStorage.getItem(KEY) === "1"); } }).catch(() => {});
  }, []);

  const sync = useCallback((ask: boolean) => {
    if (!health) return;
    start(async () => {
      try {
        if (ask) await health.requestAuthorization({ read: [...TYPES] });
        const endDate = new Date().toISOString();
        const startDate = new Date(Date.now() - DAYS * 86_400_000).toISOString();
        const read = (dataType: string) => health.readSamples({ dataType, startDate, endDate, limit: 5000 }).then((r) => r.samples ?? []).catch(() => []);
        const [sleep, restingHr, hrv] = await Promise.all(TYPES.map(read));
        const days = aggregateRecoveryDays({ sleep, restingHr, hrv });
        localStorage.setItem(KEY, "1");
        setLinked(true);
        if (!days.length) { setMsg({ tone: "warning", text: t("recovery.native.nothing") }); return; }
        const res = await importAppleHealthAction(days);
        if (res.error) setMsg({ tone: "warning", text: t(res.error as MessageKey) });
        else { setMsg({ tone: "success", text: t("recovery.native.synced", { count: res.data?.count ?? String(days.length) }) }); router.refresh(); }
      } catch {
        setMsg({ tone: "warning", text: t("recovery.native.failed") });
      }
    });
  }, [health, router, t]);

  useEffect(() => { if (health && linked) sync(false); }, [health]); // eslint-disable-line react-hooks/exhaustive-deps -- nur einmal beim Öffnen

  if (!health) return null;
  return (
    <Card data-testid="recovery-native">
      <CardHeader title={t("recovery.native.title")} description={t("recovery.native.lead")} />
      <CardBody className="space-y-3 text-sm">
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Button type="button" onClick={() => sync(!linked)} disabled={pending}>
          {linked ? <RefreshCw className="size-4" aria-hidden /> : <HeartPulse className="size-4" aria-hidden />}
          {pending ? t("recovery.native.syncing") : linked ? t("recovery.native.syncNow") : t("recovery.native.connect")}
        </Button>
        <p className="text-xs text-fg-3">{t("recovery.native.note")}</p>
      </CardBody>
    </Card>
  );
}
