import Link from "next/link";
import { ClipboardCheck, MessageCircle, Palmtree, ShieldCheck } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireFeature } from "@/server/billing";
import { loadOrgTz } from "@/server/calendar";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";
import { substitutionStatus, type SubstitutionStatus } from "@/lib/substitution";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Button, ButtonLink } from "@/components/ui/button";
import { CreateSubstitutionForm, HandoverForm } from "./forms";
import { endSubstitutionAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("substitution");

const STAFF_ROLES = ["owner", "coach", "assistant_coach", "staff", "nutrition_coach"] as const;
const STATUS_TONE: Record<SubstitutionStatus, "gold" | "success" | "neutral" | "warning"> = { planned: "gold", active: "success", ended: "neutral", cancelled: "warning" };

export default async function SubstitutionPage() {
  const { membership, permissions } = await requireFeature("team");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const canManage = permissions.has("team.manage");
  // Laufende Vertretungen sofort in die Chats aufnehmen (sonst übernimmt das der Systemjob)
  await supabase.rpc("activate_my_substitutions");
  const [tz, { data: memberRows }, { data: subs }] = await Promise.all([
    loadOrgTz(membership.organizationId),
    supabase.from("organization_members").select("id, role, profiles(full_name)")
      .eq("organization_id", membership.organizationId).eq("status", "active").in("role", STAFF_ROLES).order("created_at"),
    supabase.from("coach_substitutions")
      .select("id, absent_member_id, substitute_member_id, starts_at, ends_at, cover_chat, cover_checkins, notify_clients, briefing, handover_note, cancelled_at")
      .eq("organization_id", membership.organizationId).order("starts_at", { ascending: false }).limit(60),
  ]);
  const now = requestTime();
  const today = dayInTz(new Date(now), tz);
  const members = (memberRows ?? []).map((m) => ({ id: m.id, name: m.profiles?.full_name?.trim() || t(`team.roles.${m.role}` as MessageKey) }));
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "–";
  // Letzter Tag inklusive: Ende liegt auf 0:00 des Folgetags
  const fmtFrom = (iso: string) => formatDate(iso, locale, tz);
  const fmtTo = (iso: string) => formatDate(`${dayInTz(new Date(new Date(iso).getTime() - 1000), tz)}T12:00:00Z`, locale, "UTC");

  const rows = (subs ?? []).map((s) => ({ ...s, status: substitutionStatus(s, now) }));
  const current = rows.filter((s) => s.status === "planned" || s.status === "active");
  const past = rows.filter((s) => s.status === "ended" || s.status === "cancelled").slice(0, 20);
  const mine = current.filter((s) => s.substitute_member_id === membership.memberId);
  const mineActive = mine.filter((s) => s.status === "active");
  const covered = await Promise.all(mineActive.map(async (s) => ({
    sub: s,
    clients: ((await supabase.rpc("substitution_clients", { p_id: s.id })).data ?? []),
  })));
  const summaries = new Map(await Promise.all(
    rows.filter((s) => s.status !== "planned" && s.status !== "cancelled").slice(0, 12)
      .map(async (s) => [s.id, (await supabase.rpc("substitution_summary", { p_id: s.id })).data?.[0] ?? null] as const),
  ));
  const others = members.filter((m) => m.id !== membership.memberId);

  const subCard = (s: (typeof rows)[number]) => {
    const sum = summaries.get(s.id);
    const canEnd = (canManage || s.absent_member_id === membership.memberId) && (s.status === "planned" || s.status === "active");
    return (
      <li key={s.id} className="space-y-2 px-5 py-4" data-testid="substitution-row">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{t("substitution.coveredBy", { substitute: nameOf(s.substitute_member_id), coach: nameOf(s.absent_member_id) })}</span>
          <Badge tone={STATUS_TONE[s.status]}>{t(`substitution.status.${s.status}`)}</Badge>
          {s.cover_chat && <Badge><MessageCircle className="mr-1 size-3" aria-hidden />{t("substitution.scopeChat")}</Badge>}
          {s.cover_checkins && <Badge><ClipboardCheck className="mr-1 size-3" aria-hidden />{t("substitution.scopeCheckins")}</Badge>}
          {canEnd && (
            <form action={endSubstitutionAction} className="ml-auto">
              <input type="hidden" name="id" value={s.id} />
              <Button type="submit" size="sm" variant="ghost">{s.status === "planned" ? t("substitution.cancel") : t("substitution.end")}</Button>
            </form>
          )}
        </div>
        <p className="text-sm tabular-nums text-fg-2">{fmtFrom(s.starts_at)} – {fmtTo(s.ends_at)}</p>
        {s.briefing && <p className="whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-sm"><span className="block text-xs text-fg-3">{t("substitution.briefing")}</span>{s.briefing}</p>}
        {sum && <p className="text-sm text-fg-2">{t("substitution.summary", { messages: sum.messages_sent, checkins: sum.checkins_reviewed, feedback: sum.feedback_given })}</p>}
        {s.handover_note && s.substitute_member_id !== membership.memberId && (
          <p className="whitespace-pre-wrap rounded-lg border border-gold/40 px-3 py-2 text-sm"><span className="block text-xs text-gold">{t("substitution.handover")}</span>{s.handover_note}</p>
        )}
        {s.substitute_member_id === membership.memberId && s.status !== "planned" && s.status !== "cancelled"
          && now - new Date(s.ends_at).getTime() < 14 * 86_400_000 && (
          <HandoverForm id={s.id} coach={nameOf(s.absent_member_id)} note={s.handover_note} />
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("substitution.title")} description={t("substitution.subtitle")} />

      {covered.map(({ sub, clients }) => (
        <Card key={sub.id} className="border-gold/50" data-testid="my-cover">
          <CardHeader title={<span className="flex items-center gap-2"><Palmtree className="size-5 text-gold" aria-hidden />{t("substitution.myCoverTitle")}: {t("substitution.myCoverText", { coach: nameOf(sub.absent_member_id), to: fmtTo(sub.ends_at) })}</span>}
            description={sub.cover_checkins ? <Link href="/app/check-ins" className="text-gold hover:underline">{t("substitution.allCheckins")} →</Link> : undefined} />
          <CardBody className="space-y-4">
            {sub.briefing && <p className="whitespace-pre-wrap rounded-lg bg-surface-2 px-3 py-2 text-sm"><span className="block text-xs text-fg-3">{t("substitution.briefing")}</span>{sub.briefing}</p>}
            {!clients.length ? <p className="text-sm text-fg-3">{t("substitution.noClients", { coach: nameOf(sub.absent_member_id) })}</p> : (
              <ul className="divide-y divide-line rounded-lg border border-line" aria-label={t("substitution.clients")}>
                {clients.map((c) => (
                  <li key={c.client_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                    <span className="min-w-0 flex-1 truncate font-medium">{`${c.first_name} ${c.last_name}`.trim()}</span>
                    {c.unread > 0 && <Badge tone="gold">{t("substitution.unread", { count: c.unread })}</Badge>}
                    {c.open_checkins > 0 && <Link href="/app/check-ins" className="text-sm text-gold hover:underline">{t("substitution.openCheckins", { count: c.open_checkins })}</Link>}
                    {sub.cover_chat && (c.conversation_id
                      ? <ButtonLink href={`/app/nachrichten/${c.conversation_id}`} size="sm" variant="secondary"><MessageCircle className="size-4" aria-hidden />{t("substitution.openChat")}</ButtonLink>
                      : <span className="text-xs text-fg-3">{t("substitution.noAccount")}</span>)}
                  </li>
                ))}
              </ul>
            )}
            <HandoverForm id={sub.id} coach={nameOf(sub.absent_member_id)} note={sub.handover_note} />
          </CardBody>
        </Card>
      ))}
      {mine.filter((s) => s.status === "planned").map((s) => (
        <Alert key={s.id} tone="info" title={t("substitution.myCoverTitle")}>
          {t("substitution.plannedCoverText", { coach: nameOf(s.absent_member_id), from: fmtFrom(s.starts_at), to: fmtTo(s.ends_at) })}
          {s.briefing && <span className="mt-1 block whitespace-pre-wrap text-sm">{s.briefing}</span>}
        </Alert>
      ))}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t("substitution.newTitle")} />
          <CardBody>
            {!others.length ? (
              <EmptyState icon={<Palmtree className="size-6" aria-hidden />} title={t("substitution.noTeam")}
                action={<ButtonLink href="/app/team" variant="secondary">{t("substitution.toTeam")}</ButtonLink>} />
            ) : (
              <CreateSubstitutionForm me={membership.memberId} today={today}
                absentOptions={canManage ? members : null} substituteOptions={canManage ? members : others} />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><ShieldCheck className="size-5 text-gold" aria-hidden />{t("substitution.limitedTitle")}</span>} />
          <CardBody><p className="text-sm text-fg-2">{t("substitution.limited")}</p></CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={t("substitution.listTitle")} />
        {!current.length ? <CardBody><p className="text-sm text-fg-3">{t("substitution.empty")}</p></CardBody>
          : <ul className="divide-y divide-line">{current.map(subCard)}</ul>}
      </Card>
      {past.length > 0 && (
        <Card>
          <CardHeader title={t("substitution.pastTitle")} />
          <ul className="divide-y divide-line">{past.map(subCard)}</ul>
        </Card>
      )}
    </div>
  );
}
