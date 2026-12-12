import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, MessagesSquare, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import {
  assignGroupProgramAction, cancelGroupEventAction, createGroupChatAction, createGroupEventAction, createGroupSpaceAction,
  groupCheckinScheduleAction, groupTaskAction, saveGroupSettingsAction, setGroupMembersAction,
} from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("group");

const INACTIVE = ["archived", "cancelled", "prospect"];

export default async function GroupDetailPage({ params }: PageProps<"/app/gruppen/[id]">) {
  const { id } = await params;
  const { membership, permissions } = await requireStaff();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: group } = await supabase.from("client_groups").select("id, name, description, client_visible").eq("id", id).maybeSingle();
  if (!group) notFound();
  const tz = await loadOrgTz(membership.organizationId);
  const canManage = permissions.has("clients.manage");
  const nowMs = new Date().getTime();
  const since = new Date(nowMs - 30 * 86_400_000).toISOString();

  const [{ data: memberRows }, { data: allClients }, { data: events }, { data: programs }, { data: templates }, { data: spaces }] = await Promise.all([
    supabase.from("client_group_members").select("client_id, clients!inner(id, first_name, last_name, status, last_activity_at, archived_at)").eq("group_id", id),
    canManage ? supabase.from("clients").select("id, first_name, last_name, status").is("archived_at", null).not("status", "in", `(${INACTIVE.join(",")})`).order("last_name").limit(500) : Promise.resolve({ data: [] as { id: string; first_name: string; last_name: string; status: string }[] }),
    supabase.from("group_events").select("id, title, starts_at, ends_at, location, video_url, cancelled_at").eq("group_id", id).gte("ends_at", new Date().toISOString()).order("starts_at").limit(50),
    supabase.from("workout_programs").select("id, name").is("archived_at", null).is("client_id", null).eq("is_template", false).order("name").limit(200),
    supabase.from("checkin_templates").select("id, name").is("archived_at", null).order("name").limit(200),
    supabase.from("community_spaces").select("id, name").eq("group_id", id).is("archived_at", null),
  ]);
  type M = { id: string; first_name: string; last_name: string; status: string; last_activity_at: string | null; archived_at: string | null };
  const members = (memberRows ?? []).map((m) => m.clients as unknown as M).sort((a, b) => a.last_name.localeCompare(b.last_name));
  const memberSet = new Set(members.map((m) => m.id));
  const activeMembers = members.filter((m) => !m.archived_at && !INACTIVE.includes(m.status));

  // Kennzahlen nur für das Team: abgeschlossene Trainingseinheiten der letzten 30 Tage je Mitglied
  const { data: sessions } = activeMembers.length
    ? await supabase.from("workout_sessions").select("client_id").eq("status", "completed").gte("finished_at", since).in("client_id", activeMembers.map((m) => m.id))
    : { data: [] as { client_id: string }[] };
  const perClient = new Map<string, number>();
  for (const s of sessions ?? []) perClient.set(s.client_id, (perClient.get(s.client_id) ?? 0) + 1);
  const activeLast7 = activeMembers.filter((m) => m.last_activity_at && Date.parse(m.last_activity_at) > nowMs - 7 * 86_400_000).length;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-6">
      <Link href="/app/kunden/gruppen" className="text-sm text-fg-2 hover:text-gold">← {t("clients.groups.title")}</Link>
      <PageHeader title={group.name} description={group.description ?? t("groups.subtitle")}
        actions={<span className="flex flex-wrap gap-2">
          {group.client_visible ? <Badge tone="gold">{t("groups.visible")}</Badge> : <Badge>{t("groups.hidden")}</Badge>}
        </span>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t("groups.statMembers")} value={activeMembers.length} icon={<Users className="size-5" aria-hidden />} />
        <StatCard label={t("groups.statActive7")} value={activeLast7} />
        <StatCard label={t("groups.statSessions30")} value={[...perClient.values()].reduce((a, b) => a + b, 0)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader title={t("groups.memberOverview")} description={t("groups.memberOverviewHint")} />
          <CardBody>
            {members.length === 0 ? <EmptyState title={t("groups.noMembers")} /> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-fg-3"><th className="py-2 pr-3 font-medium">{t("groups.colName")}</th><th className="py-2 pr-3 font-medium">{t("groups.colLastActivity")}</th><th className="py-2 font-medium">{t("groups.colSessions")}</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {members.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2 pr-3"><Link href={`/app/kunden/${m.id}`} className="hover:text-gold">{m.first_name} {m.last_name}</Link></td>
                        <td className="py-2 pr-3 text-fg-2">{m.last_activity_at ? formatDate(m.last_activity_at, locale, tz) : "–"}</td>
                        <td className="py-2 text-fg-2">{perClient.get(m.id) ?? 0}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        <Card className="min-w-0">
          <CardHeader title={t("groups.events")} description={t("groups.eventsHint")} />
          <CardBody className="space-y-4">
            {!events?.length ? <p className="text-sm text-fg-3">{t("groups.noEvents")}</p> : (
              <ul className="divide-y divide-line">
                {events.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className={e.cancelled_at ? "block font-medium line-through" : "block font-medium"}>{e.title}</span>
                      <span className="text-xs text-fg-3">{formatDateTime(e.starts_at, locale, tz)}{e.location ? ` · ${e.location}` : ""}</span>
                    </span>
                    {e.cancelled_at ? <Badge tone="danger">{t("groups.cancelled")}</Badge> : (
                      <form action={cancelGroupEventAction}>
                        <input type="hidden" name="id" value={e.id} /><input type="hidden" name="groupId" value={id} />
                        <Button type="submit" variant="ghost" size="sm">{t("groups.cancelEvent")}</Button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <details className="rounded-lg border border-line p-3">
              <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium"><CalendarPlus className="size-4" aria-hidden />{t("groups.newEvent")}</summary>
              <ActionForm action={createGroupEventAction} submitLabel={t("groups.createEvent")} hidden={{ id }} resetOnSuccess className="mt-3">
                <Field label={t("groups.eventTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} />}</Field>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label={t("groups.date")}>{(p) => <Input {...p} type="date" name="date" required min={today} />}</Field>
                  <Field label={t("groups.time")}>{(p) => <Input {...p} type="time" name="time" required defaultValue="18:00" />}</Field>
                  <Field label={t("groups.duration")}>{(p) => <Input {...p} type="number" name="duration" min={10} max={720} defaultValue={60} required />}</Field>
                </div>
                <Field label={t("groups.location")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="location" maxLength={200} />}</Field>
                <Field label={t("groups.videoUrl")} optionalLabel={t("common.optional")} hint={t("groups.videoUrlHint")}>{(p) => <Input {...p} type="url" name="video_url" maxLength={500} pattern="https://.*" />}</Field>
                <Field label={t("groups.eventDescription")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" maxLength={2000} />}</Field>
              </ActionForm>
            </details>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("groups.bulkTitle")} description={t("groups.bulkHint")} />
        <CardBody className="grid gap-6 lg:grid-cols-3">
          {permissions.has("training.manage") && (
            <div className="min-w-0">
              <h3 className="mb-2 font-medium">{t("groups.bulkProgram")}</h3>
              {!programs?.length ? <p className="text-sm text-fg-3">{t("groups.noPrograms")}</p> : (
                <ActionForm action={assignGroupProgramAction} submitLabel={t("groups.assign")} hidden={{ id }} variant="secondary">
                  <Field label={t("groups.program")}>{(p) => <Select {...p} name="programId" required>{programs.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}</Select>}</Field>
                  <Field label={t("groups.startDate")}>{(p) => <Input {...p} type="date" name="start_date" required defaultValue={today} />}</Field>
                </ActionForm>
              )}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="mb-2 font-medium">{t("groups.bulkTask")}</h3>
            <ActionForm action={groupTaskAction} submitLabel={t("groups.sendTask")} hidden={{ id }} variant="secondary" resetOnSuccess>
              <Field label={t("groups.taskTitle")}>{(p) => <Input {...p} name="title" required maxLength={200} />}</Field>
              <Field label={t("groups.taskDue")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="date" name="due" min={today} />}</Field>
              <Field label={t("groups.taskDescription")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="description" maxLength={2000} />}</Field>
            </ActionForm>
          </div>
          {permissions.has("checkins.manage") && (
            <div className="min-w-0">
              <h3 className="mb-2 font-medium">{t("groups.bulkCheckin")}</h3>
              {!templates?.length ? <p className="text-sm text-fg-3">{t("groups.noTemplates")}</p> : (
                <ActionForm action={groupCheckinScheduleAction} submitLabel={t("groups.schedule")} hidden={{ id }} variant="secondary">
                  <Field label={t("groups.template")}>{(p) => <Select {...p} name="templateId" required>{templates.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}</Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("groups.intervalDays")}>{(p) => <Input {...p} type="number" name="interval" min={1} max={120} defaultValue={7} required />}</Field>
                    <Field label={t("groups.startDate")}>{(p) => <Input {...p} type="date" name="start_date" required defaultValue={today} />}</Field>
                  </div>
                </ActionForm>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t("groups.communication")} description={t("groups.communicationHint")} />
        <CardBody className="flex flex-wrap gap-3">
          {permissions.has("messages.use") && (
            <form action={createGroupChatAction}>
              <input type="hidden" name="id" value={id} />
              <Button type="submit" variant="secondary"><MessagesSquare className="size-4" aria-hidden />{t("groups.openChat")}</Button>
            </form>
          )}
          {spaces?.length ? spaces.map((s) => (
            <Link key={s.id} href={`/app/community/${s.id}`} className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-sm hover:border-gold/60">{t("groups.toSpace", { name: s.name })}</Link>
          )) : canManage && (
            <form action={createGroupSpaceAction}>
              <input type="hidden" name="id" value={id} />
              <Button type="submit" variant="secondary">{t("groups.createSpace")}</Button>
            </form>
          )}
        </CardBody>
      </Card>

      {canManage && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="min-w-0">
            <CardHeader title={t("groups.settings")} />
            <CardBody>
              <ActionForm action={saveGroupSettingsAction} submitLabel={t("common.save")} hidden={{ id }}>
                <Field label={t("clients.groups.name")}>{(p) => <Input {...p} name="name" required maxLength={80} defaultValue={group.name} />}</Field>
                <Field label={t("groups.description")} optionalLabel={t("common.optional")} hint={t("groups.descriptionHint")}>{(p) => <Textarea {...p} name="description" maxLength={2000} defaultValue={group.description ?? ""} />}</Field>
                <Checkbox name="client_visible" defaultChecked={group.client_visible} label={t("groups.clientVisible")} />
              </ActionForm>
            </CardBody>
          </Card>
          <Card className="min-w-0">
            <CardHeader title={t("groups.membersTitle")} description={t("groups.membersHint")} />
            <CardBody>
              <ActionForm action={setGroupMembersAction} submitLabel={t("groups.saveMembers")} hidden={{ id }}>
                <div className="max-h-80 overflow-y-auto rounded-lg border border-line px-3">
                  {(allClients ?? []).map((c) => (
                    <Checkbox key={c.id} name="clientIds" value={c.id} defaultChecked={memberSet.has(c.id)} label={`${c.first_name} ${c.last_name}`} />
                  ))}
                </div>
                {/* Archivierte/inaktive Mitglieder bleiben unverändert in der Gruppe */}
                {members.filter((m) => !(allClients ?? []).some((c) => c.id === m.id)).map((m) => <input key={m.id} type="hidden" name="clientIds" value={m.id} />)}
              </ActionForm>
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
