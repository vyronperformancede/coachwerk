import Link from "next/link";
import { UsersRound } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("groups");

/** Kundenansicht: eigene Coaching-Gruppen, Termine, Anzahl Teilnehmende – nie Namen oder Daten anderer Mitglieder. */
export default async function ClientGroupsPage() {
  const { clientId, membership } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: mine } = await supabase.from("client_group_members").select("group_id").eq("client_id", clientId);
  const ids = (mine ?? []).map((m) => m.group_id);
  const { data: groups } = ids.length
    ? await supabase.from("client_groups").select("id, name, description").in("id", ids).eq("client_visible", true).order("name")
    : { data: [] as { id: string; name: string; description: string | null }[] };
  const visible = groups ?? [];
  const tz = await loadOrgTz(membership.organizationId);
  const [counts, { data: events }, { data: spaces }] = await Promise.all([
    Promise.all(visible.map(async (g) => [g.id, (await supabase.rpc("group_member_count", { p_group: g.id })).data ?? 0] as const)),
    visible.length ? supabase.from("group_events").select("id, group_id, title, description, starts_at, ends_at, location, video_url, cancelled_at")
      .in("group_id", visible.map((g) => g.id)).gte("ends_at", new Date().toISOString()).order("starts_at").limit(100) : Promise.resolve({ data: [] }),
    visible.length ? supabase.from("community_spaces").select("id, name, group_id").in("group_id", visible.map((g) => g.id)).is("archived_at", null) : Promise.resolve({ data: [] }),
  ]);
  const countMap = new Map(counts);

  return (
    <div className="space-y-6">
      <PageHeader title={t("clientGroups.title")} description={t("clientGroups.subtitle")} />
      {!visible.length ? <EmptyState icon={<UsersRound className="size-6" aria-hidden />} title={t("clientGroups.empty")} /> : visible.map((g) => {
        const ev = (events ?? []).filter((e) => e.group_id === g.id);
        const sp = (spaces ?? []).filter((s) => s.group_id === g.id);
        return (
          <Card key={g.id}>
            <CardHeader title={g.name} description={t("clientGroups.memberCount", { count: countMap.get(g.id) ?? 0 })} />
            <CardBody className="space-y-4">
              {g.description && <p className="whitespace-pre-wrap text-sm text-fg-2">{g.description}</p>}
              <div>
                <h3 className="mb-2 text-sm font-medium">{t("clientGroups.events")}</h3>
                {!ev.length ? <p className="text-sm text-fg-3">{t("clientGroups.noEvents")}</p> : (
                  <ul className="divide-y divide-line">
                    {ev.map((e) => (
                      <li key={e.id} className="py-2 text-sm">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className={e.cancelled_at ? "font-medium line-through" : "font-medium"}>{e.title}</span>
                          {e.cancelled_at && <Badge tone="danger">{t("groups.cancelled")}</Badge>}
                        </span>
                        <span className="block text-fg-3">{formatDateTime(e.starts_at, locale, tz)}{e.location ? ` · ${e.location}` : ""}</span>
                        {e.description && <span className="block text-fg-2">{e.description}</span>}
                        {e.video_url && !e.cancelled_at && <a href={e.video_url} target="_blank" rel="noopener noreferrer" className="text-gold underline">{t("clientGroups.joinOnline")}</a>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {sp.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {sp.map((s) => <Link key={s.id} href={`/kunde/community/${s.id}`} className="inline-flex h-11 items-center rounded-lg border border-line px-4 text-sm hover:border-gold/60">{t("groups.toSpace", { name: s.name })}</Link>)}
                </div>
              )}
              <p className="text-xs text-fg-3">{t("clientGroups.privacy")}</p>
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}
