"use client";

import { useEffect, useState, useTransition } from "react";
import { MapPin } from "lucide-react";
import { useT } from "@/i18n/client";
import { a1, a1Safe } from "@/lib/native/a1";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";

/** iPhone-App: Studio-Ort merken und beim Ankommen ans Training erinnern. Im Browser unsichtbar. */
export function GymReminderCard() {
  const { t } = useT();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!a1()) return;
    void a1Safe(async (p) => ((await p.info()).gym ? p.gymReminderStatus() : null)).then((s) => { if (s) setEnabled(s.enabled); });
  }, []);

  if (enabled === null) return null;

  const set = () => start(async () => {
    setMsg(null);
    const r = await a1Safe((p) => p.setGymReminder({ title: t("healthSync.gym.notifyTitle"), body: t("healthSync.gym.notifyBody") }));
    if (r?.ok) setEnabled(true);
    else setMsg(r?.reason === "denied" ? t("healthSync.gym.denied") : t("healthSync.gym.unavailable"));
  });
  const off = () => start(async () => { await a1Safe((p) => p.clearGymReminder()); setEnabled(false); });

  return (
    <Card data-testid="gym-reminder">
      <CardBody className="space-y-3 pt-5 text-sm">
        <h2 className="flex items-center gap-2 font-semibold"><MapPin className="size-4 text-gold" aria-hidden />{t("healthSync.gym.title")}</h2>
        <p className="text-fg-2">{enabled ? t("healthSync.gym.on") : t("healthSync.gym.text")}</p>
        {msg && <p className="text-xs text-warning">{msg}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={set} disabled={pending} variant={enabled ? "secondary" : "primary"}>
            <MapPin className="size-4" aria-hidden />{t("healthSync.gym.set")}
          </Button>
          {enabled && <Button type="button" size="sm" variant="ghost" onClick={off} disabled={pending}>{t("healthSync.gym.off")}</Button>}
        </div>
      </CardBody>
    </Card>
  );
}
