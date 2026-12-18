"use client";
import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { decideDeviceLoginAction } from "@/server/account-extra-actions";

/** Angemeldetes Gerät: Anmeldung des neuen Geräts bestätigen oder ablehnen. */
export function DeviceConfirm({ code }: { code: string }) {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [done, setDone] = useState<"approved" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const decide = (approve: boolean) => start(async () => {
    const r = await decideDeviceLoginAction({ code, approve });
    if (r.ok) setDone(approve ? "approved" : "rejected");
    else setError(r.error);
  });
  if (done) return <p role="status" className="text-sm text-success" data-testid="device-done">{t(`accountExtra.device.${done}`)}</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button loading={busy} onClick={() => decide(true)} data-testid="device-approve"><Check className="size-4" aria-hidden />{t("accountExtra.device.approve")}</Button>
        <Button variant="secondary" disabled={busy} onClick={() => decide(false)}><X className="size-4" aria-hidden />{t("accountExtra.device.deny")}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
    </div>
  );
}
