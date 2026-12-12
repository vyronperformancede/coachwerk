import Link from "next/link";
import { Film, MonitorPlay } from "lucide-react";
import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { loadEntitlements } from "@/server/billing";
import { formatBytes } from "@/lib/format-bytes";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("videos");
const TABS = ["analysen", "aufnahmen", "speicher"] as const;
type Tab = (typeof TABS)[number];
const name = (c: unknown) => { const x = c as { first_name: string; last_name: string | null } | null; return x ? `${x.first_name} ${x.last_name ?? ""}`.trim() : "–"; };

export default async function VideosPage({ searchParams }: PageProps<"/app/videos">) {
  const { membership, permissions } = await requireStaff();
  const sp = await searchParams;
  const tab: Tab = TABS.includes(sp.tab as Tab) ? (sp.tab as Tab) : "analysen";
  const { t, locale } = await getT();
  const supabase = await createClient();
  const canAnalyse = permissions.has("training.manage");

  const nav = (
    <nav aria-label={t("videos.title")} className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
      {TABS.map((k) => (
        <Link key={k} href={`/app/videos?tab=${k}`} aria-current={tab === k ? "page" : undefined}
          className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
          {t(`videos.tabs.${k}` as MessageKey)}
        </Link>
      ))}
    </nav>
  );
  const header = (
    <PageHeader title={t("videos.title")} description={t("videos.subtitle")} actions={<>
      {canAnalyse && <ButtonLink href="/app/videoanalyse/neu" variant="secondary">{t("videoAnalysis.new")}</ButtonLink>}
      <ButtonLink href="/app/videos/aufnahme">{t("recorder.new")}</ButtonLink>
    </>} />
  );

  if (tab === "aufnahmen") {
    const { data: rows } = await supabase.from("screen_recordings").select("id, title, status, sent_at, seen_at, created_at, duration_s, clients(first_name, last_name)").order("created_at", { ascending: false }).limit(200);
    return (
      <>{header}{nav}
        {!rows?.length ? <EmptyState icon={<MonitorPlay className="size-6" aria-hidden />} title={t("recorder.empty")} text={t("recorder.emptyText")} /> : (
          <Card><ul className="divide-y divide-line" data-testid="recording-list">
            {rows.map((r) => (
              <li key={r.id}><Link href={`/app/videos/aufnahme/${r.id}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface-2">
                <span className="min-w-40 flex-1 font-medium">{r.title}</span>
                <span className="text-sm text-fg-2">{name(r.clients)}</span>
                <span className="text-sm tabular-nums text-fg-3">{formatDate(r.created_at, locale)}</span>
                <Badge tone={r.status === "sent" ? (r.seen_at ? "success" : "gold") : "neutral"}>{r.status === "sent" ? (r.seen_at ? t("videos.seen") : t("videos.sent")) : t("videos.draft")}</Badge>
              </Link></li>
            ))}
          </ul></Card>
        )}
      </>
    );
  }

  if (tab === "speicher") {
    const [ent, { data: files }] = await Promise.all([
      loadEntitlements(membership.organizationId),
      supabase.from("files").select("id, purpose, size_bytes, created_at, client_id, clients(first_name, last_name)").in("purpose", ["video_analysis", "screen_recording"]).eq("status", "ready").order("size_bytes", { ascending: false }).limit(500),
    ]);
    const sum = (p: string) => (files ?? []).filter((f) => f.purpose === p).reduce((a, f) => a + f.size_bytes, 0);
    const limitMb = ent?.unlimitedStorage ? null : ent?.storageMb ?? null;
    return (
      <>{header}{nav}
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          <StatCard label={t("videos.storage.analyses")} value={formatBytes(sum("video_analysis"))} />
          <StatCard label={t("videos.storage.recordings")} value={formatBytes(sum("screen_recording"))} />
          <StatCard label={t("videos.storage.org")} value={formatBytes(ent?.usage.storageBytes ?? 0)} hint={limitMb != null ? t("videos.storage.of", { limit: formatBytes(limitMb * 1024 * 1024) }) : t("videos.storage.unlimited")} />
        </div>
        <Alert className="mb-4">{t("videos.storage.hint")}</Alert>
        <Card><CardHeader title={t("videos.storage.largest")} />
          {!files?.length ? <CardBody><p className="text-sm text-fg-3">{t("videos.storage.none")}</p></CardBody> : (
            <ul className="divide-y divide-line">
              {files.slice(0, 50).map((f) => (
                <li key={f.id} className="flex flex-wrap items-center gap-x-4 px-5 py-2 text-sm">
                  <span className="flex-1">{name(f.clients)}</span>
                  <span className="text-fg-3">{t(`videos.storage.purpose.${f.purpose}` as MessageKey)}</span>
                  <span className="text-fg-3">{formatDate(f.created_at, locale)}</span>
                  <span className="w-20 text-right tabular-nums">{formatBytes(f.size_bytes)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </>
    );
  }

  const { data: rows } = canAnalyse
    ? await supabase.from("video_analyses").select("id, title, status, shared_at, seen_at, created_at, clients(first_name, last_name)").order("created_at", { ascending: false }).limit(200)
    : { data: [] };
  const sorted = [...(rows ?? [])].sort((a, b) => Number(b.status === "requested") - Number(a.status === "requested"));
  return (
    <>{header}{nav}
      <Alert className="mb-4">{t("videoAnalysis.disclaimer")}</Alert>
      {!sorted.length ? <EmptyState icon={<Film className="size-6" aria-hidden />} title={t("videoAnalysis.empty")} text={t("videoAnalysis.emptyText")} /> : (
        <Card><ul className="divide-y divide-line" data-testid="analysis-list">
          {sorted.map((r) => (
            <li key={r.id}><Link href={`/app/videoanalyse/${r.id}`} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface-2">
              <span className="min-w-40 flex-1 font-medium">{r.title}</span>
              <span className="text-sm text-fg-2">{name(r.clients)}</span>
              <span className="text-sm tabular-nums text-fg-3">{formatDate(r.created_at, locale)}</span>
              <Badge tone={r.status === "requested" ? "warning" : r.status === "shared" ? (r.seen_at ? "success" : "gold") : "neutral"}>{t(`videoAnalysis.status.${r.status}` as MessageKey)}</Badge>
            </Link></li>
          ))}
        </ul></Card>
      )}
    </>
  );
}
