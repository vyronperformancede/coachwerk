"use client";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Badge } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState, type ActionState } from "@/lib/action-state";
import { SUPPLEMENT_TIMINGS } from "@/lib/nutrition/day-goals";
import type { SupplementItem } from "@/server/nutrition-goals";
import { WeekdayChips } from "./goals-editor";

function SupplementForm({ item, clientId, save, onDone }: {
  item?: SupplementItem; clientId?: string; save: (p: ActionState, f: FormData) => Promise<ActionState>; onDone: () => void;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(save, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) { ref.current?.reset(); onDone(); } }, [state, onDone]);
  return (
    <form ref={ref} action={action} className="space-y-3 rounded-lg border border-line p-3" data-testid="supplement-form">
      {clientId && <input type="hidden" name="clientId" value={clientId} />}
      {item && <input type="hidden" name="id" value={item.id} />}
      <FormError error={state.error} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("nutriGoals.supplements.name")}>{(p) => <Input {...p} name="name" required maxLength={80} defaultValue={state.data?.name ?? item?.name ?? ""} placeholder={t("nutriGoals.supplements.namePlaceholder")} />}</Field>
        <Field label={t("nutriGoals.supplements.dose")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="dose" maxLength={60} defaultValue={state.data?.dose ?? item?.dose ?? ""} placeholder={t("nutriGoals.supplements.dosePlaceholder")} />}</Field>
      </div>
      <Field label={t("nutriGoals.supplements.timing")}>
        {(p) => (
          <Select {...p} name="timing" defaultValue={state.data?.timing ?? item?.timing ?? "morning"}>
            {SUPPLEMENT_TIMINGS.map((tm) => <option key={tm} value={tm}>{t(`nutriGoals.supplements.timings.${tm}` as MessageKey)}</option>)}
          </Select>
        )}
      </Field>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">{t("nutriGoals.supplements.days")}</legend>
        <WeekdayChips name="weekdays" selected={item?.weekdays ?? []} />
        <p className="text-xs text-fg-3">{t("nutriGoals.supplements.daysHint")}</p>
      </fieldset>
      <Field label={t("nutriGoals.supplements.notes")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="notes" maxLength={300} defaultValue={state.data?.notes ?? item?.notes ?? ""} />}</Field>
      {item && <Checkbox name="paused" label={t("nutriGoals.supplements.paused")} defaultChecked={!item.active} />}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>{t("common.cancel")}</Button>
        <Button type="submit" size="sm" loading={pending}>{t("common.save")}</Button>
      </div>
    </form>
  );
}

/**
 * Supplement-Plan bearbeiten. Im Kundenbereich sind vom Coach angelegte Einträge gesperrt (canEdit=false).
 */
export function SupplementManager({ items, clientId, save, remove, staff = false }: {
  items: SupplementItem[]; clientId?: string; staff?: boolean;
  save: (p: ActionState, f: FormData) => Promise<ActionState>;
  remove: (id: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const { t } = useT();
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const done = () => { setEditing(null); router.refresh(); };
  const daysLabel = (w: number[]) => (w.length ? w.map((d) => t(`nutriGoals.weekdaysShort.d${d}` as MessageKey)).join(", ") : t("nutriGoals.supplements.daily"));

  return (
    <div className="space-y-3" data-testid="supplement-manager">
      {error && <p role="alert" className="text-sm text-warning">{t(error as MessageKey)}</p>}
      {!items.length && editing !== "new" && <p className="text-sm text-fg-3">{t("nutriGoals.supplements.empty")}</p>}
      <ul className="space-y-2">
        {items.map((it) => {
          const canEdit = staff || !it.by_staff;
          if (editing === it.id) return <li key={it.id}><SupplementForm item={it} clientId={clientId} save={save} onDone={done} /></li>;
          return (
            <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line p-3">
              <div className="min-w-0">
                <p className="font-medium">{it.name}{it.dose && <span className="font-normal text-fg-3"> · {it.dose}</span>}</p>
                <p className="text-xs text-fg-3">{t(`nutriGoals.supplements.timings.${it.timing}` as MessageKey)} · {daysLabel(it.weekdays)}{it.notes ? ` · ${it.notes}` : ""}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!it.active && <Badge>{t("nutriGoals.supplements.paused")}</Badge>}
                {it.by_staff && !staff && <Badge tone="info">{t("nutriGoals.supplements.fromCoach")}</Badge>}
                {canEdit && <Button size="sm" variant="ghost" onClick={() => setEditing(it.id)}>{t("common.edit")}</Button>}
                {canEdit && (
                  <ConfirmButton label={t("nutriGoals.supplements.remove")} question={t("common.confirm")} confirmLabel={t("common.delete")}
                    onConfirm={async () => { const r = await remove(it.id); setError(r.ok ? null : r.error ?? "errors.generic"); router.refresh(); }} />
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {editing === "new"
        ? <SupplementForm clientId={clientId} save={save} onDone={done} />
        : <Button variant="secondary" size="sm" onClick={() => setEditing("new")}>{t("nutriGoals.supplements.add")}</Button>}
    </div>
  );
}
