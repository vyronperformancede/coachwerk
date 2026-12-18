"use client";

import { useEffect, useState, useTransition } from "react";
import { CloudDownload } from "lucide-react";
import { useT } from "@/i18n/client";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { getOfflinePack, putOfflinePack, warmOfflineTrainer } from "@/lib/offline/plan-store";
import { packOfflinePlanAction } from "@/server/s-training-actions";

/** „Training ohne Netz“: aktuelle Planwoche auf dem Handy speichern (IndexedDB + Seite im Service Worker). */
export function OfflinePrepare({ clientId }: { clientId: string }) {
  const { t, locale } = useT();
  const [saved, setSaved] = useState<{ days: number; at: string } | null>(null);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; key: MessageKey } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    getOfflinePack().then((p) => {
      // Fremdes Konto auf demselben Gerät: alten Stand nicht anzeigen
      if (p && p.clientId === clientId) setSaved({ days: p.days.length, at: p.savedAt });
    });
  }, [clientId]);

  const save = () => start(async () => {
    const r = await packOfflinePlanAction();
    if (!r.ok) { setMsg({ tone: "err", key: r.error as MessageKey }); return; }
    if (!(await putOfflinePack(r.pack))) { setMsg({ tone: "err", key: "sTraining.offline.failed" }); return; }
    setSaved({ days: r.pack.days.length, at: r.pack.savedAt });
    const warm = await warmOfflineTrainer();
    setMsg(warm ? { tone: "ok", key: "sTraining.offline.savedReady" } : { tone: "err", key: "sTraining.offline.swMissing" });
  });
  const remove = () => start(async () => { await putOfflinePack(null); setSaved(null); setMsg(null); });

  return (
    <Card data-testid="offline-prepare">
      <CardHeader title={<span className="flex items-center gap-2"><CloudDownload className="size-4 text-gold" aria-hidden />{t("sTraining.offline.title")}</span>} description={t("sTraining.offline.lead")} />
      <CardBody className="space-y-3">
        {saved && <p className="text-sm text-fg-2" data-testid="offline-saved">{t("sTraining.offline.saved", { days: saved.days, date: formatDateTime(saved.at, locale) })}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" disabled={pending} onClick={save} data-testid="offline-save">{t(saved ? "sTraining.offline.update" : "sTraining.offline.save")}</Button>
          {saved && <ButtonLink href="/offline/training" size="sm" variant="secondary">{t("sTraining.offline.open")}</ButtonLink>}
          {saved && <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={remove}>{t("sTraining.offline.remove")}</Button>}
        </div>
        {msg && <p className={msg.tone === "ok" ? "text-sm text-success" : "text-sm text-danger"} role="status">{t(msg.key)}</p>}
      </CardBody>
    </Card>
  );
}
