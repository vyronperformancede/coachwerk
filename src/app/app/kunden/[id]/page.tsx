import { notFound, redirect } from "next/navigation";
import { LivePulseBadge } from "@/components/recovery/live-pulse-badge";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { CLIENT_STATUSES } from "@/lib/validation/clients";
import { requireStaff } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Avatar, Badge, EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { ButtonLink, Button } from "@/components/ui/button";
import { ClientForm } from "@/components/clients/client-form";
import { ClientStatusBadge } from "@/components/clients/status-badge";
import { TaskList } from "@/components/tasks/task-list";
import { NewTaskForm } from "@/components/tasks/new-task-form";
import { openStaffChatAction } from "@/server/messaging-actions";
import { deleteNoteAction, setClientStatusAction, updateClientAction } from "../actions";
import { NoteForm } from "./note-form";
import { DeleteClientForm } from "./danger-zone";
import { InvitePanel } from "./invite-panel";
import { HandoverPanel } from "./handover";
import { ClientGroupsForm, CustomValuesForm } from "@/components/clients/crm-forms";
import { AnamnesisView } from "@/components/clients/anamnesis-view";
import { ClientTrainingPanel } from "@/components/training/client-training-panel";
import { ClientNutritionPanel } from "@/components/nutrition/client-nutrition-panel";
import { ClientCheckinPanel } from "@/components/checkins/client-checkin-panel";
import { ClientDailyPanel } from "@/components/daily/client-daily-panel";
import { ClientContractPanel } from "@/components/contracts/client-contract-panel";
import { ClientPaymentsPanel } from "@/components/payments/client-payments-panel";
import { loadOrgFeatures } from "@/server/billing";
import { loadOrgTz } from "@/server/calendar";
import { GoalForecastSummary } from "@/components/progress/goal-forecast-summary";
import { ClientTwinsPanel } from "@/components/coach/client-twins-panel";
import { ClientClothingGoals } from "@/components/coach/client-clothing-goals";
import { ContractFileLink } from "@/components/goal-contract/contract-file-link";
import { ClientAchievementsPanel } from "@/components/achievements/client-achievements-panel";
import { DailyCheckHistory } from "@/components/loyalty/daily-check-history";
import { isoDateInTz } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { ClientTestimonialPanel } from "@/components/loyalty/client-testimonial-panel";
import { ClientSocialPostPanel } from "@/components/social-post/client-social-panel";
import { pageMetadata } from "@/lib/page-meta";
import { AvatarEditor } from "@/components/clients/avatar-editor";
import { signAvatar } from "@/server/avatars";
import { aiPlanStatus } from "@/server/ai-plan";
import { Sparkles } from "lucide-react";
import { ClientQuestionsPanel } from "@/components/coach-tools/client-questions-panel";
import { ClientMemoryPanel } from "@/components/coach-tools/client-memory-panel";

export const generateMetadata = () => pageMetadata("client");

export default async function ClientDetailPage({ params, searchParams }: PageProps<"/app/kunden/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { permissions, user, membership } = await requireStaff();
  const features = await loadOrgFeatures(membership.organizationId);
  const { t, locale } = await getT();
  const supabase = await createClient();

  const { data: client } = await supabase.from("clients").select("*").eq("id", id).maybeSingle();
  if (!client) notFound();
  // Urlaubsvertretung: nur Chat und Check-ins, keine Kundenakte
  if (client.user_id !== user.id && (await supabase.rpc("client_access_mode", { p_client: id })).data === "cover") redirect("/app/vertretung");

  const canManage = permissions.has("clients.manage");
  const canReassign = permissions.has("clients.reassign");
  const [{ data: notes }, { data: tasks }, { data: assignments }, { data: openInvite }, { data: team }, { data: anamnesis }, { data: groups }, { data: groupMembers }, { data: fieldDefs }] = await Promise.all([
    supabase.from("client_notes").select("id, body, visibility, created_at, author_id").eq("client_id", id).order("created_at", { ascending: false }).limit(50),
    supabase.from("tasks").select("id, title, status, due_at, priority, audience, client_id").eq("client_id", id).order("status").order("due_at", { nullsFirst: false }).limit(50),
    supabase.from("coach_client_assignments").select("member_id, is_primary, organization_members(user_id, profiles(full_name))").eq("client_id", id).order("created_at"),
    supabase.from("invitations").select("expires_at").eq("client_id", id).is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()).maybeSingle(),
    canReassign
      ? supabase.from("organization_members").select("id, role, profiles(full_name)").eq("organization_id", membership.organizationId).eq("status", "active").not("role", "in", "(client,prospect)")
      : Promise.resolve({ data: [] as { id: string; role: string; profiles: { full_name: string } | null }[] }),
    supabase.from("onboarding_responses").select("*").eq("client_id", id).maybeSingle(),
    supabase.from("client_groups").select("id, name").eq("organization_id", membership.organizationId).order("name"),
    supabase.from("client_group_members").select("group_id").eq("client_id", id),
    supabase.from("custom_field_definitions").select("key, label, field_type, options").eq("organization_id", membership.organizationId).eq("entity", "client").order("sort_order"),
  ]);
  const assignedCoaches = (assignments ?? []).map((a) => ({
    memberId: a.member_id,
    primary: a.is_primary,
    name: (a.organization_members as unknown as { profiles: { full_name: string } | null } | null)?.profiles?.full_name ?? "",
  }));
  const teamOptions = (team ?? []).map((m) => ({ memberId: m.id, name: (m.profiles as unknown as { full_name: string } | null)?.full_name ?? "" }));
  const sp = await searchParams;
  const created = sp.created === "1";
  const limitHit = sp.limit === "1";
  const coachNames = (assignments ?? [])
    .map((a) => (a.organization_members as unknown as { profiles: { full_name: string } | null } | null)?.profiles?.full_name)
    .filter(Boolean);

  const avatarSrc = await signAvatar(client.avatar_file_id);
  const orgTz = await loadOrgTz(membership.organizationId);
  const { count: healthShares } = await supabase.from("health_shares").select("id", { count: "exact", head: true }).eq("client_id", client.id);
  const aiPlan = permissions.has("training.manage") || permissions.has("nutrition.manage") ? await aiPlanStatus(client.id) : "off";
  return (
    <div className="space-y-6">
      {created && <Alert tone="success">{t("clients.created")}</Alert>}
      {limitHit && <Alert tone="warning">{t("billing.errors.limitClients")}</Alert>}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {canManage
            ? <AvatarEditor clientId={client.id} name={`${client.first_name} ${client.last_name}`} src={avatarSrc} compact />
            : <Avatar name={`${client.first_name} ${client.last_name}`} src={avatarSrc} size={56} />}
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{client.first_name} {client.last_name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-fg-2">
              <span className="tabular-nums">#{client.client_number}</span>
              <ClientStatusBadge status={client.status} t={t} />
              <LivePulseBadge clientId={client.id} />
              <Badge tone={client.user_id ? "success" : "neutral"}>{client.user_id ? t("clients.linked") : t("clients.notLinked")}</Badge>
              {coachNames.length > 0 && <span>{t("clients.coach")}: {coachNames.join(", ")}</span>}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
        {permissions.has("messages.use") && client.user_id && (
          <form action={openStaffChatAction}>
            <input type="hidden" name="clientId" value={client.id} />
            <Button type="submit" variant="secondary">{t("messages.openChat")}</Button>
          </form>
        )}
        {aiPlan !== "off" && aiPlan !== "trial" && <ButtonLink href={`/app/kunden/${client.id}/ki-plan`} variant="secondary"><Sparkles className="size-4" aria-hidden />{t("aiPlan.open")}</ButtonLink>}
        {permissions.has("calendar.manage") && <ButtonLink href={`/app/kalender/neu?kunde=${client.id}`} variant="secondary">{t("calendar.newAppointment")}</ButtonLink>}
        {permissions.has("progress.view") && <ButtonLink href={`/app/kunden/${client.id}/fortschritt`} variant="secondary">{t("progress.open")}</ButtonLink>}
        {permissions.has("progress.view") && features.has("reports") && <ButtonLink href={`/app/kunden/${client.id}/bericht`} variant="secondary">{t("reports.client.link")}</ButtonLink>}
        {permissions.has("progress.view") && <ButtonLink href={`/app/kunden/${client.id}/abschluss`} variant="secondary">{t("coachTools.closing.link")}</ButtonLink>}
        <ButtonLink href={`/app/kunden/${client.id}/roadmap`} variant="secondary">{t("nav.roadmap")}</ButtonLink>
        {permissions.has("progress.view") && <ButtonLink href={`/app/kunden/${client.id}/laufen`} variant="secondary">{t("running.open")}</ButtonLink>}
        {permissions.has("progress.view") && <ButtonLink href={`/app/berichte/neu?kunde=${client.id}`} variant="secondary">{t("weeklyReports.new")}</ButtonLink>}
        {(permissions.has("training.manage") || permissions.has("progress.view")) && <ButtonLink href={`/app/kunden/${client.id}/assessments`} variant="secondary">{t("nav.assessments")}</ButtonLink>}
        {permissions.has("training.manage") && <ButtonLink href={`/app/videoanalyse/neu?kunde=${client.id}`} variant="secondary">{t("videoAnalysis.new")}</ButtonLink>}
        {client.user_id && <ButtonLink href={`/app/videos/aufnahme?kunde=${client.id}`} variant="secondary">{t("recorder.new")}</ButtonLink>}
        {!!healthShares && <ButtonLink href={`/app/kunden/${client.id}/gesundheit`} variant="secondary">{t("health.staffLink")}</ButtonLink>}
        {canManage && (
          <form action={setClientStatusAction} className="flex gap-2">
            <input type="hidden" name="id" value={client.id} />
            <label htmlFor="status" className="sr-only">{t("clients.status")}</label>
            <Select id="status" name="status" defaultValue={client.status} className="w-44">
              {CLIENT_STATUSES.map((s) => <option key={s} value={s}>{t(`clients.statuses.${s}`)}</option>)}
            </Select>
            <Button type="submit" variant="secondary">{t("common.save")}</Button>
          </form>
        )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader title={t("clients.profile")} />
            <CardBody>
              {canManage ? (
                <ClientForm action={updateClientAction} submitLabel={t("common.save")} initial={client} />
              ) : (
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <div><dt className="text-fg-3">{t("clients.email")}</dt><dd>{client.email ?? "–"}</dd></div>
                  <div><dt className="text-fg-3">{t("clients.phone")}</dt><dd>{client.phone ?? "–"}</dd></div>
                  <div className="sm:col-span-2"><dt className="text-fg-3">{t("clients.goals")}</dt><dd className="whitespace-pre-wrap">{client.goals ?? "–"}</dd></div>
                </dl>
              )}
            </CardBody>
          </Card>

          {(permissions.has("training.manage") || permissions.has("progress.view")) && (
            <ClientTrainingPanel clientId={client.id} canManage={permissions.has("training.manage")} />
          )}
          {(permissions.has("nutrition.manage") || permissions.has("progress.view")) && (
            <ClientNutritionPanel clientId={client.id} canManage={permissions.has("nutrition.manage")} />
          )}
          {permissions.has("checkins.manage") && <ClientCheckinPanel clientId={client.id} />}
          {(permissions.has("training.manage") || permissions.has("nutrition.manage") || permissions.has("checkins.manage") || permissions.has("progress.view")) && (
            <ClientDailyPanel clientId={client.id} canEdit={permissions.has("training.manage") || permissions.has("nutrition.manage") || permissions.has("checkins.manage")} />
          )}
          {(permissions.has("training.manage") || permissions.has("progress.view")) && (
            <DailyCheckHistory clientId={client.id} today={isoDateInTz(new Date(requestTime()), orgTz)} forCoach />
          )}

          <Card>
            <CardHeader title={t("clients.notes")} />
            <CardBody className="space-y-4">
              <NoteForm clientId={client.id} canInternal={permissions.has("clients.notes_internal")} />
              {!notes?.length ? (
                <p className="text-sm text-fg-3">{t("clients.noNotes")}</p>
              ) : (
                <ul className="space-y-3">
                  {notes.map((n) => (
                    <li key={n.id} className="rounded-lg border border-line bg-bg-2 p-3">
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-fg-3">
                        <span className="flex items-center gap-2">
                          <Badge tone={n.visibility === "internal" ? "warning" : "info"}>
                            {n.visibility === "internal" ? t("clients.internalNote") : t("clients.sharedNote")}
                          </Badge>
                          {formatDateTime(n.created_at, locale)}
                        </span>
                        {n.author_id === user.id && (
                          <form action={deleteNoteAction}>
                            <input type="hidden" name="id" value={n.id} />
                            <input type="hidden" name="clientId" value={client.id} />
                            <button type="submit" className="min-h-9 px-2 text-fg-3 hover:text-danger">{t("common.delete")}</button>
                          </form>
                        )}
                      </div>
                      <p className="whitespace-pre-wrap text-sm">{n.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          {client.user_id && <ClientQuestionsPanel clientId={client.id} today={isoDateInTz(new Date(requestTime()), orgTz)} />}
          <ClientMemoryPanel clientId={client.id} today={isoDateInTz(new Date(requestTime()), orgTz)} />
          {permissions.has("progress.view") && (
            <GoalForecastSummary clientId={client.id} orgId={membership.organizationId} today={isoDateInTz(new Date(requestTime()), orgTz)} basePath={`/app/kunden/${client.id}/fortschritt`} mode="coach" />
          )}
          {permissions.has("progress.view") && <ClientAchievementsPanel clientId={client.id} tz={orgTz} />}
          {permissions.has("progress.view") && <ContractFileLink clientId={client.id} today={isoDateInTz(new Date(requestTime()), orgTz)} />}
          {permissions.has("progress.view") && <ClientClothingGoals clientId={client.id} />}
          {permissions.has("progress.view") && <ClientTwinsPanel clientId={client.id} today={isoDateInTz(new Date(requestTime()), orgTz)} />}
          <ClientTestimonialPanel clientId={client.id} linked={Boolean(client.user_id)} tz={orgTz} />
          {permissions.has("progress.view") && membership.kind !== "personal" && <ClientSocialPostPanel clientId={client.id} tz={orgTz} />}
          {canManage && (
            <Card>
              <CardHeader title={t("clients.invite")} />
              <CardBody>
                <InvitePanel clientId={client.id} hasEmail={Boolean(client.email)} linked={Boolean(client.user_id)}
                  openUntil={openInvite ? formatDateTime(openInvite.expires_at, locale) : null} />
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title={t("clients.handover.title")} />
            <CardBody><HandoverPanel clientId={client.id} assigned={assignedCoaches} team={teamOptions} canReassign={canReassign} /></CardBody>
          </Card>
          {!!groups?.length && (
            <Card>
              <CardHeader title={t("clients.groups.title")} />
              <CardBody>
                {canManage ? <ClientGroupsForm clientId={client.id} groups={groups} selected={(groupMembers ?? []).map((g) => g.group_id)} />
                  : <p className="text-sm text-fg-2">{groups.filter((g) => groupMembers?.some((m) => m.group_id === g.id)).map((g) => g.name).join(", ") || "–"}</p>}
              </CardBody>
            </Card>
          )}
          {!!fieldDefs?.length && (
            <Card>
              <CardHeader title={t("clients.fields.title")} />
              <CardBody><CustomValuesForm clientId={client.id} defs={fieldDefs} values={(client.custom_fields as Record<string, unknown>) ?? {}} canEdit={canManage} /></CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title={t("anamnesis.title")} />
            <CardBody><AnamnesisView data={anamnesis} /></CardBody>
          </Card>
          {permissions.has("contracts.manage") && features.has("crm") && <ClientContractPanel clientId={client.id} />}
          {permissions.has("payments.view") && features.has("payments") && <ClientPaymentsPanel clientId={client.id} canManage={permissions.has("payments.manage")} />}
          {(permissions.has("clients.export") || permissions.has("clients.delete")) && (
            <Card>
              <CardHeader title={t("clients.dataTitle")} description={t("clients.dataText")} />
              <CardBody className="space-y-3">
                {permissions.has("clients.export") && (
                  <a href={`/app/kunden/${client.id}/export`} className="inline-flex h-11 items-center rounded-lg border border-line bg-surface px-4 text-sm hover:border-gold/60">{t("clients.exportData")}</a>
                )}
                {permissions.has("clients.delete") && <DeleteClientForm clientId={client.id} name={`${client.first_name} ${client.last_name ?? ""}`.trim()} />}
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title={t("clients.tasks")} />
            <CardBody className="space-y-4">
              <NewTaskForm clientId={client.id} />
              {tasks?.length ? <TaskList tasks={tasks} /> : <EmptyState title={t("tasks.empty")} />}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
