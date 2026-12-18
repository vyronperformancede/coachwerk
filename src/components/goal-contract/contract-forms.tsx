"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form";
import { CONTRACT_METRICS, type ContractMetric } from "@/lib/goal-contract";
import { createGoalContractAction, setGoalContractStatusAction } from "@/app/app/kunden/[id]/zielvertrag/actions";
import { signGoalContractAction } from "@/app/kunde/zielvertrag/actions";

type Result = { ok: boolean; error?: string };
function useRun(): [(fn: () => Promise<Result>, after?: () => void) => void, boolean, string | null] {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return [(fn, after) => start(async () => { setError(null); const r = await fn(); if (!r.ok) setError(r.error ?? "errors.generic"); else { after?.(); router.refresh(); } }), pending, error];
}
const num = (s: string) => Number(s.replace(",", "."));

interface MsDraft { label: string; metric_key: ContractMetric; start: string; target: string; due: string }

/** Coach: neuen Zielvertrag anlegen (Startwerte aus den letzten Messungen vorbelegt). */
export function NewContractForm({ clientId, today, latest }: { clientId: string; today: string; latest: Partial<Record<ContractMetric, number>> }) {
  const { t } = useT();
  const [run, pending, error] = useRun();
  const k = "smart.contract";
  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [endDate, setEndDate] = useState("");
  const blank = (m: ContractMetric = "weight"): MsDraft => ({ label: "", metric_key: m, start: latest[m] != null ? String(latest[m]) : "", target: "", due: "" });
  const [ms, setMs] = useState<MsDraft[]>([blank()]);
  const upd = (i: number, patch: Partial<MsDraft>) => setMs((list) => list.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  return (
    <form className="space-y-4" data-testid="contract-form" onSubmit={(e) => {
      e.preventDefault();
      run(() => createGoalContractAction({
        id: crypto.randomUUID(), clientId, title, goal, startDate: today, endDate: endDate || null,
        milestones: ms.map((m) => ({ label: m.label, metric_key: m.metric_key, start: num(m.start), target: num(m.target), due: m.due || null })),
      }));
    }}>
      <label className="block space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.titleLabel`)}</span>
        <Input value={title} maxLength={120} required placeholder={t(`${k}.titlePlaceholder`)} onChange={(e) => setTitle(e.target.value)} data-testid="contract-title" /></label>
      <label className="block space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.goal`)}</span>
        <Textarea rows={4} value={goal} maxLength={1000} required placeholder={t(`${k}.goalPlaceholder`)} onChange={(e) => setGoal(e.target.value)} data-testid="contract-goal" /></label>
      <fieldset className="space-y-3">
        <legend className="mb-1 text-sm font-medium">{t(`${k}.milestones`)}</legend>
        {ms.map((m, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-line p-3" data-testid="contract-ms">
            <div className="flex items-center justify-between"><span className="text-xs text-fg-3">{t(`${k}.milestone`)} {i + 1}</span>
              {ms.length > 1 && <button type="button" className="p-1 text-fg-3 hover:text-danger" aria-label={t(`${k}.removeMilestone`)} onClick={() => setMs(ms.filter((_, j) => j !== i))}><Trash2 className="size-4" aria-hidden /></button>}
            </div>
            <Input value={m.label} maxLength={80} required placeholder={t(`${k}.msLabelPlaceholder`)} aria-label={t(`${k}.msLabel`)} onChange={(e) => upd(i, { label: e.target.value })} />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="col-span-2 space-y-1 text-xs sm:col-span-1"><span className="text-fg-3">{t(`${k}.metric`)}</span>
                <Select value={m.metric_key} onChange={(e) => { const mk = e.target.value as ContractMetric; upd(i, { metric_key: mk, start: latest[mk] != null ? String(latest[mk]) : "" }); }}>
                  {CONTRACT_METRICS.map((x) => <option key={x} value={x}>{t(`${k}.metrics.${x}` as MessageKey)}</option>)}
                </Select></label>
              <label className="space-y-1 text-xs"><span className="text-fg-3">{t(`${k}.start`)}</span><Input inputMode="decimal" required value={m.start} onChange={(e) => upd(i, { start: e.target.value })} /></label>
              <label className="space-y-1 text-xs"><span className="text-fg-3">{t(`${k}.target`)}</span><Input inputMode="decimal" required value={m.target} onChange={(e) => upd(i, { target: e.target.value })} data-testid="contract-ms-target" /></label>
              <label className="col-span-2 space-y-1 text-xs sm:col-span-1"><span className="text-fg-3">{t(`${k}.due`)}</span><Input type="date" min={today} value={m.due} onChange={(e) => upd(i, { due: e.target.value })} /></label>
            </div>
          </div>
        ))}
        {ms.length < 6 && <Button size="sm" variant="secondary" onClick={() => setMs([...ms, blank(ms.at(-1)?.metric_key)])}><Plus className="size-4" aria-hidden />{t(`${k}.addMilestone`)}</Button>}
      </fieldset>
      <label className="block max-w-xs space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.endDate`)}</span><Input type="date" min={today} value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
      {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
      <Button type="submit" disabled={pending} data-testid="contract-create">{t(`${k}.create`)}</Button>
    </form>
  );
}

/** Coach: aktiven Vertrag abschließen oder beenden. */
export function ContractStatusButtons({ id, clientId }: { id: string; clientId: string }) {
  const { t } = useT();
  const [run, pending, error] = useRun();
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={pending} onClick={() => run(() => setGoalContractStatusAction({ id, clientId, status: "completed" }))}>{t("smart.contract.complete")}</Button>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setGoalContractStatusAction({ id, clientId, status: "cancelled" }))}>{t("smart.contract.cancel")}</Button>
      {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
    </div>
  );
}

/** Kunde: Zielvertrag mit Namen bestätigen. */
export function SignContractForm({ id, defaultName }: { id: string; defaultName: string }) {
  const { t } = useT();
  const [run, pending, error] = useRun();
  const [name, setName] = useState(defaultName);
  const [agree, setAgree] = useState(false);
  const k = "smart.contract";
  return (
    <form className="space-y-3 rounded-lg border border-gold/50 bg-gold/5 p-3" data-testid="contract-sign-form"
      onSubmit={(e) => { e.preventDefault(); run(() => signGoalContractAction({ id, name, agree })); }}>
      <p className="font-medium">{t(`${k}.signTitle`)}</p>
      <p className="text-xs text-fg-2">{t(`${k}.signLead`)}</p>
      <label className="block space-y-1 text-sm"><span className="text-fg-2">{t(`${k}.signName`)}</span>
        <Input value={name} maxLength={120} required onChange={(e) => setName(e.target.value)} data-testid="contract-sign-name" /></label>
      <Checkbox label={t(`${k}.signCheck`)} checked={agree} onChange={(e) => setAgree(e.target.checked)} data-testid="contract-sign-agree" />
      {error && <p className="text-sm text-danger" role="alert">{t(error as MessageKey)}</p>}
      <Button type="submit" disabled={pending || !agree || name.trim().length < 2} data-testid="contract-sign">{t(`${k}.sign`)}</Button>
    </form>
  );
}
