"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Lock, LockOpen } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { cn } from "@/components/ui/cn";
import { BankMinField, bankMinValid, type BankMinValue } from "@/components/nutrition/bank-min-field";
import { setClientBankMinAction } from "@/server/nutrition-goals-actions";

/**
 * Kundenakte: Wochenkonto-Untergrenze je Tag. „Festlegen“ sperrt sie für den Kunden,
 * „Freigeben“ lässt den Kunden wieder selbst einstellen (Wert bleibt stehen).
 */
export function BankMinCoach({ clientId, goal, initial, locked, canManage }: {
  clientId: string; goal: number | null; initial: BankMinValue; locked: boolean; canManage: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: MessageKey } | null>(null);
  const run = (lock: boolean) => start(async () => {
    setMsg(null);
    const r = await setClientBankMinAction({ clientId, unit: v.unit, value: v.value, lock });
    setMsg(r.ok ? { ok: true, text: "common.savedSuccess" } : { ok: false, text: (r.error ?? "errors.generic") as MessageKey });
    if (r.ok) router.refresh();
  });
  return (
    <Card data-testid="coach-bank-min">
      <CardHeader title={t("smart.nutrition.bankMin.coachTitle")} />
      <CardBody className="space-y-3">
        <p className="text-sm text-fg-3">{t("smart.nutrition.bankMin.coachLead")}</p>
        <p className={cn("flex items-center gap-1.5 text-sm", locked ? "text-gold" : "text-fg-2")} data-testid="coach-bank-min-state">
          {locked ? <Lock className="size-4" aria-hidden /> : <LockOpen className="size-4" aria-hidden />}
          {t(locked ? "smart.nutrition.bankMin.stateLocked" : "smart.nutrition.bankMin.stateOpen")}
        </p>
        <BankMinField value={v} goal={goal} disabled={!canManage} onChange={setV} idPrefix="coach-bank-min-field" />
        {msg && <p role="status" className={cn("text-sm", msg.ok ? "text-success" : "text-danger")}>{t(msg.text)}</p>}
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => run(true)} loading={pending} disabled={!bankMinValid(v)} data-testid="coach-bank-min-lock">
              {t(locked ? "smart.nutrition.bankMin.update" : "smart.nutrition.bankMin.lock")}
            </Button>
            {locked && (
              <Button variant="secondary" onClick={() => run(false)} loading={pending} data-testid="coach-bank-min-unlock">
                {t("smart.nutrition.bankMin.unlock")}
              </Button>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
