import Link from "next/link";
import { Megaphone } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadOrgTimezone } from "@/server/messaging";
import { cancelBroadcastAction, createBroadcastAction } from "@/server/broadcast-actions";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader, type BadgeTone } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("broadcasts");

const TONE: Record<string, BadgeTone> = { scheduled: "info", sending: "warning", sent: "success", cancelled: "neutral", failed: "danger" };

export default async function BroadcastsPage() {
  const { membership } = await requirePermission("messages.use");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const [tz, groups, list, count] = await Promise.all([
    loadOrgTimezone(membership.organizationId),
    supabase.from("client_groups").select("id, name").eq("organization_id", membership.organizationId).order("name").then((r) => r.data ?? []),
    supabase.from("message_broadcasts").select("id, body, audience, group_id, scheduled_at, status, recipient_count, skipped_count, sent_at, created_at")
      .eq("organization_id", membership.organizationId).order("created_at", { ascending: false }).limit(50).then((r) => r.data ?? []),
    supabase.rpc("broadcast_recipient_count", { p_org: membership.organizationId, p_audience: "all", p_group: null as unknown as string }).then((r) => r.data ?? 0),
  ]);
  const groupName = new Map(groups.map((g) => [g.id, g.name]));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/nachrichten" className="text-sm text-fg-2 hover:text-gold">← {t("messages.title")}</Link>
      <PageHeader title={t("broadcasts.title")} description={t("broadcasts.subtitle")} />

      <Card><CardBody className="space-y-3">
        <h2 className="text-base font-semibold">{t("broadcasts.newTitle")}</h2>
        <p className="text-sm text-fg-2" data-testid="broadcast-count">{t("broadcasts.recipientsInfo", { count })}</p>
        <ActionForm action={createBroadcastAction} submitLabel={t("broadcasts.submit")} resetOnSuccess>
          <Field label={t("broadcasts.body")} hint={t("broadcasts.bodyHint")}>{(p) => <Textarea {...p} name="body" required maxLength={4000} className="min-h-32" />}</Field>
          <Field label={t("broadcasts.audience")} hint={groups.length ? undefined : t("broadcasts.noGroups")}>{(p) => (
            <Select {...p} name="audience" defaultValue="all">
              <option value="all">{t("broadcasts.audienceAll")}</option>
              {groups.length > 0 && (
                <optgroup label={t("broadcasts.audienceGroup")}>
                  {groups.map((g) => <option key={g.id} value={`group:${g.id}`}>{g.name}</option>)}
                </optgroup>
              )}
            </Select>
          )}</Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("broadcasts.when")}>{(p) => (
              <Select {...p} name="when" defaultValue="now">
                <option value="now">{t("broadcasts.now")}</option>
                <option value="later">{t("broadcasts.later")}</option>
              </Select>
            )}</Field>
            <Field label={t("broadcasts.scheduledAt")} hint={`${t("broadcasts.laterHint")} ${t("broadcasts.tzHint", { tz })}`}>
              {(p) => <Input {...p} type="datetime-local" name="scheduledAt" />}
            </Field>
          </div>
        </ActionForm>
      </CardBody></Card>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t("broadcasts.history")}</h2>
        {list.length === 0 ? (
          <Card><EmptyState icon={<Megaphone className="size-6" aria-hidden />} title={t("broadcasts.empty")} /></Card>
        ) : list.map((b) => (
          <Card key={b.id} data-testid="broadcast-item"><CardBody className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-fg-3">
              <Badge tone={TONE[b.status] ?? "neutral"}>{t(`broadcasts.status.${b.status}` as MessageKey)}</Badge>
              <span>{b.audience === "all" ? t("broadcasts.allClients")
                : b.group_id && groupName.has(b.group_id) ? t("broadcasts.groupName", { name: groupName.get(b.group_id)! }) : t("broadcasts.unknownGroup")}</span>
              <span>·</span>
              <span>{b.status === "sent" && b.sent_at ? t("broadcasts.sentAt", { date: formatDateTime(b.sent_at, locale, tz) })
                : t("broadcasts.plannedFor", { date: formatDateTime(b.scheduled_at, locale, tz) })}</span>
              {b.status === "sent" && <span>· {t("broadcasts.recipients", { count: b.recipient_count })}</span>}
              {b.skipped_count > 0 && <span>· {t("broadcasts.skipped", { count: b.skipped_count })}</span>}
            </div>
            <p className="whitespace-pre-wrap break-words text-sm">{b.body}</p>
            {b.status === "scheduled" && (
              <form action={cancelBroadcastAction}>
                <input type="hidden" name="id" value={b.id} />
                <Button type="submit" variant="ghost" size="sm">{t("broadcasts.cancel")}</Button>
              </form>
            )}
          </CardBody></Card>
        ))}
      </section>
    </div>
  );
}
