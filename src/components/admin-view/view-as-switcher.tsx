"use client";
import { useState } from "react";
import { ArrowLeft, Eye, Repeat } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { VIEW_AS_ROLES, type ViewAsRole } from "@/lib/admin-ops/view-as";
import { leaveAdminViewAction, openAdminViewAction } from "@/server/admin-view-actions";

interface PlanOption { key: string; name: string }

/** Leiste oben im Coach-/Kundenbereich, solange der Super-Admin in einem Test-Bereich ist: Rolle + Tarif wechseln, zurück zum Admin. */
export function ViewAsBar({ role, plan, plans }: { role: ViewAsRole; plan: string; plans: Record<"coach" | "self", PlanOption[]> }) {
  const { t } = useT();
  const [nextRole, setNextRole] = useState<ViewAsRole>(role);
  const options = nextRole === "self" ? plans.self : plans.coach;
  const [nextPlan, setNextPlan] = useState(plan);
  const planValue = nextPlan === "trial" || nextPlan === "none" || options.some((o) => o.key === nextPlan) ? nextPlan : options[options.length - 1]?.key ?? "trial";
  const planLabel = (k: string) => (k === "trial" ? t("adminOps.viewAs.trial") : k === "none" ? t("adminOps.viewAs.none") : (role === "self" ? plans.self : plans.coach).find((o) => o.key === k)?.name ?? k);
  return (
    <div className="mb-4 rounded-xl border border-gold/40 bg-gold/10 p-3 text-sm" data-testid="view-as-bar">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
        <p className="flex min-w-0 items-center gap-2 font-medium text-gold">
          <Eye className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0">{t("adminOps.viewAs.bar", { role: t(`adminOps.viewAs.roles.${role}`), plan: planLabel(plan) })}</span>
        </p>
        <form action={openAdminViewAction} className="grid w-full min-w-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-1 sm:flex-wrap sm:items-center sm:justify-end">
          <div className="min-w-0 sm:w-40">
            <Select name="role" aria-label={t("adminOps.view.role")} value={nextRole} onChange={(e) => setNextRole(e.target.value as ViewAsRole)} className="h-9 py-1 text-sm">
              {VIEW_AS_ROLES.map((r) => <option key={r} value={r}>{t(`adminOps.viewAs.roles.${r}`)}</option>)}
            </Select>
          </div>
          <div className="min-w-0 sm:w-44">
            <Select name="plan" aria-label={t("adminOps.viewAs.plan")} value={planValue} onChange={(e) => setNextPlan(e.target.value)} className="h-9 py-1 text-sm">
              {options.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
              <option value="trial">{t("adminOps.viewAs.trial")}</option>
              <option value="none">{t("adminOps.viewAs.none")}</option>
            </Select>
          </div>
          <Button size="sm" type="submit" data-testid="view-as-switch"><Repeat className="size-4" aria-hidden />{t("adminOps.viewAs.switch")}</Button>
          <Button size="sm" variant="secondary" type="submit" formAction={leaveAdminViewAction} formNoValidate data-testid="view-as-leave"><ArrowLeft className="size-4" aria-hidden />{t("adminOps.viewAs.back")}</Button>
        </form>
      </div>
    </div>
  );
}
