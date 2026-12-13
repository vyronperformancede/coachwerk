"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Alert, Badge } from "@/components/ui/feedback";
import { Field, Select } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { reassignClientAction } from "../actions";

export interface CoachOption { memberId: string; name: string }

/** Betreuung: zugewiesene Coaches, Übergabe an andere berechtigte Teammitglieder, Co-Coaches. */
export function HandoverPanel({ clientId, assigned, team, canReassign }: { clientId: string; assigned: (CoachOption & { primary: boolean })[]; team: CoachOption[]; canReassign: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(reassignClientAction, initialState);
  const keep = useKeepForm(action, state);
  const others = team.filter((m) => !assigned.some((a) => a.memberId === m.memberId) || assigned.length > 1);
  return (
    <div className="space-y-4">
      <FormError error={state.error} />
      {state.ok && <Alert tone="success">{t("clients.handover.saved")}</Alert>}
      {assigned.length === 0 ? <p className="text-sm text-fg-3">{t("clients.handover.none")}</p> : (
        <ul className="space-y-2">
          {assigned.map((a) => (
            <li key={a.memberId} className="flex items-center justify-between gap-2 text-sm">
              <span>{a.name || t("clients.handover.unnamed")} {a.primary && <Badge tone="gold">{t("clients.handover.primary")}</Badge>}</span>
              {canReassign && (
                <form {...keep}>
                  <input type="hidden" name="clientId" value={clientId} />
                  <input type="hidden" name="memberId" value={a.memberId} />
                  <input type="hidden" name="mode" value="remove" />
                  <Button type="submit" variant="ghost" size="sm" disabled={pending}>{t("clients.handover.remove")}</Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {canReassign && others.length > 0 && (
        <form {...keep} className="space-y-3">
          <input type="hidden" name="clientId" value={clientId} />
          <Field label={t("clients.handover.coach")}>{(p) => (
            <Select {...p} name="memberId" required defaultValue="">
              <option value="" disabled>{t("clients.handover.choose")}</option>
              {others.map((m) => <option key={m.memberId} value={m.memberId}>{m.name || t("clients.handover.unnamed")}</option>)}
            </Select>
          )}</Field>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="mode" value="transfer" loading={pending}>{t("clients.handover.transfer")}</Button>
            <Button type="submit" name="mode" value="add" variant="secondary" disabled={pending}>{t("clients.handover.add")}</Button>
          </div>
          <p className="text-xs text-fg-3">{t("clients.handover.hint")}</p>
        </form>
      )}
    </div>
  );
}
