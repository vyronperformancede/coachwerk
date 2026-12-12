import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { startLiveSessionAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("liveTraining");

const TONE = { in_progress: "gold", completed: "success", abandoned: "neutral" } as const;

export default async function LivePage({ searchParams }: PageProps<"/app/live">) {
  const { membership } = await requirePermission("training.manage");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const supabase = await createClient();
  const org = membership.organizationId;
  const groupId = typeof sp.gruppe === "string" && /^[0-9a-f-]{36}$/.test(sp.gruppe) ? sp.gruppe : "";
  const [{ data: sessions }, { data: clients }, { data: groups }, { data: members }] = await Promise.all([
    supabase.from("live_sessions").select("id, title, status, started_at, workout_sessions(id)").eq("organization_id", org).order("started_at", { ascending: false }).limit(30),
    supabase.from("clients").select("id, first_name, last_name").eq("organization_id", org).in("status", ["active", "onboarding", "paused"]).order("first_name").limit(300),
    supabase.from("client_groups").select("id, name").eq("organization_id", org).order("name"),
    groupId ? supabase.from("client_group_members").select("client_id").eq("group_id", groupId) : Promise.resolve({ data: [] as { client_id: string }[] }),
  ]);
  const preselected = new Set((members ?? []).map((m) => m.client_id));
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date());
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("live.title")} description={t("live.subtitle")} />
      <Card>
        <CardHeader title={t("live.start")} description={t("live.startHint")} />
        <CardBody className="space-y-4">
          {(groups ?? []).length > 0 && (
            <form method="get" className="flex flex-wrap items-end gap-2">
              <Field label={t("live.fromGroup")}>{(p) => (
                <Select {...p} name="gruppe" defaultValue={groupId}>
                  <option value="">{t("live.noGroup")}</option>
                  {(groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </Select>
              )}</Field>
              <Button type="submit" variant="secondary">{t("live.applyGroup")}</Button>
            </form>
          )}
          {(clients ?? []).length === 0 ? <EmptyState title={t("live.noClients")} /> : (
            <ActionForm action={startLiveSessionAction} submitLabel={t("live.startSubmit")} hidden={{ group_id: groupId }}>
              <Field label={t("live.sessionTitle")}>{(p) => <Input {...p} name="title" required maxLength={120} defaultValue={t("live.defaultTitle", { date })} />}</Field>
              <fieldset>
                <legend className="text-sm font-medium">{t("live.athletes")}</legend>
                <p className="text-xs text-fg-3">{t("live.athletesHint")}</p>
                <div className="mt-1 grid gap-x-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="live-athletes">
                  {(clients ?? []).map((c) => <Checkbox key={c.id} name="clients" value={c.id} defaultChecked={preselected.has(c.id)} label={`${c.first_name} ${c.last_name ?? ""}`.trim()} />)}
                </div>
              </fieldset>
            </ActionForm>
          )}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t("live.recent")} />
        <CardBody>
          {(sessions ?? []).length === 0 ? <EmptyState title={t("live.empty")} /> : (
            <ul className="divide-y divide-line">
              {(sessions ?? []).map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <Link href={`/app/live/${s.id}`} className="font-medium text-gold hover:underline">{s.title}</Link>
                    <p className="text-xs text-fg-3">{formatDateTime(s.started_at, locale)} · {t("live.athleteCount", { count: s.workout_sessions.length })}</p>
                  </div>
                  <Badge tone={TONE[s.status as keyof typeof TONE]}>{t(`live.statuses.${s.status}` as MessageKey)}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
