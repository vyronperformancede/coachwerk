import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody } from "@/components/ui/card";

/** Fortschrittsanzeige der Einrichtung – berechnet aus echten Daten. */
export async function SetupProgress({ orgId }: { orgId: string }) {
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: org }, { count: clients }, { count: members }] = await Promise.all([
    supabase.from("organizations").select("legal_name, city, logo_path").eq("id", orgId).single(),
    supabase.from("clients").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
    supabase.from("organization_members").select("id", { count: "exact", head: true }).eq("organization_id", orgId).neq("role", "client"),
  ]);
  const steps = [
    { key: "onboarding.steps.profile" as const, done: Boolean(org?.legal_name && org?.city), href: "/app/einstellungen#organisation" },
    { key: "onboarding.steps.firstClient" as const, done: (clients ?? 0) > 0, href: "/app/kunden/neu" },
    { key: "onboarding.steps.inviteCoach" as const, done: (members ?? 0) > 1, href: "/app/team" },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <Card>
      <CardBody>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">{t("onboarding.steps.title")}</h2>
          <span className="text-sm text-fg-2">{t("onboarding.steps.progress", { done, total: steps.length })}</span>
        </div>
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-bg-2" role="progressbar" aria-label={t("onboarding.steps.title")} aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
          <div className="h-full bg-gold" style={{ width: `${(done / steps.length) * 100}%` }} />
        </div>
        <ul className="grid gap-2 sm:grid-cols-3">
          {steps.map((s) => (
            <li key={s.key}>
              <Link href={s.href} className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm hover:border-gold/60">
                {s.done ? <CheckCircle2 className="size-4 text-success" aria-hidden /> : <Circle className="size-4 text-fg-3" aria-hidden />}
                <span className={s.done ? "text-fg-3 line-through" : ""}>{t(s.key)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
