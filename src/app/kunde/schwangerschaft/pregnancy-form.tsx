"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { endPregnancyAction, savePregnancyAction } from "@/app/kunde/alltag/actions";

export function PregnancyForm({ initial, active }: { initial: string; active: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [due, setDue] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; key: MessageKey } | null>(null);
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    const r = await savePregnancyAction(due);
    setMsg(r.ok ? { ok: true, key: "everyday.pregnancy.saved" } : { ok: false, key: r.error as MessageKey });
    if (r.ok) router.refresh();
  });
  return (
    <div className="space-y-3" data-testid="pregnancy-form">
      <Field label={t("everyday.pregnancy.due")}>
        {(f) => <Input {...f} type="date" value={due} onChange={(e) => setDue(e.target.value)} data-testid="pregnancy-due" />}
      </Field>
      {msg && <Alert tone={msg.ok ? "success" : "warning"}>{t(msg.key)}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={save} loading={pending} disabled={!due} data-testid="pregnancy-save">{t("everyday.pregnancy.save")}</Button>
        {active && (
          <ConfirmButton variant="secondary" label={t("everyday.pregnancy.end")} question={t("everyday.pregnancy.privacy")} confirmLabel={t("everyday.pregnancy.end")}
            onConfirm={async () => { await endPregnancyAction(); setDue(""); router.refresh(); }} />
        )}
      </div>
    </div>
  );
}
