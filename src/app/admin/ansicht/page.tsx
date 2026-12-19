import { Dumbbell, UserRound, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireSuperAdmin } from "@/server/auth";
import { loadViewAsPlans, loadViewAsStates } from "@/server/admin-view";
import { openAdminViewAction } from "@/server/admin-view-actions";
import { VIEW_AS_ROLES } from "@/lib/admin-ops/view-as";
import { Card, CardBody } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("adminViewAs");

const ICON = { coach: Users, client: UserRound, self: Dumbbell } as const;

export default async function AdminViewAsPage({ searchParams }: PageProps<"/admin/ansicht">) {
  await requireSuperAdmin();
  const { t } = await getT();
  const sp = await searchParams;
  const plans = await loadViewAsPlans();
  const states = await loadViewAsStates(plans);
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title={t("adminOps.viewAs.title")} description={t("adminOps.viewAs.lead")} />
      {sp.fehler && <Alert tone="danger">{t("adminOps.viewAs.error")}</Alert>}
      <div className="grid gap-4 md:grid-cols-3">
        {VIEW_AS_ROLES.map((role) => {
          const Icon = ICON[role];
          const options = role === "self" ? plans.self : plans.coach;
          const current = states[role]?.plan ?? options[options.length - 1]?.key ?? "trial";
          const roleName = t(`adminOps.viewAs.roles.${role}`);
          return (
            <Card key={role} data-testid={`view-as-${role}`}>
              <CardBody className="flex h-full flex-col gap-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold/15 text-gold"><Icon className="size-5" aria-hidden /></span>
                  <h2 className="text-lg font-semibold">{roleName}</h2>
                </div>
                <p className="flex-1 text-sm text-fg-3">{t(`adminOps.viewAs.roleLead.${role}`)}</p>
                <form action={openAdminViewAction} className="space-y-3">
                  <input type="hidden" name="role" value={role} />
                  <label htmlFor={`plan-${role}`} className="block text-sm font-medium text-fg">{t("adminOps.viewAs.plan")}</label>
                  <Select id={`plan-${role}`} name="plan" defaultValue={current}>
                      {options.map((o) => <option key={o.key} value={o.key}>{o.name}</option>)}
                      <option value="trial">{t("adminOps.viewAs.trial")}</option>
                      <option value="none">{t("adminOps.viewAs.none")}</option>
                  </Select>
                  <Button type="submit" className="w-full" data-testid={`view-as-open-${role}`}>{t("adminOps.viewAs.open", { role: roleName })}</Button>
                </form>
              </CardBody>
            </Card>
          );
        })}
      </div>
      <Alert tone="info">{t("adminOps.viewAs.how")}</Alert>
      <Alert tone="warning">{t("adminOps.viewAs.stripeNote")}</Alert>
    </div>
  );
}
