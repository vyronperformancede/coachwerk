import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { requireStaff } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { loadLibraryAudience, loadLibraryFacets, loadLibraryItem, loadLibraryVersions, loadTargetOptions } from "@/server/library";
import { utcToZonedInput } from "@/lib/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { LibraryFileUpload, LibraryItemForm } from "@/components/library/library-forms";
import { LibraryContent } from "@/components/library/library-content";
import { LibraryStatusBadge } from "@/components/library/library-badges";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("libraryItem");

const ACCEPT = {
  file: "application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/mp4,audio/ogg,audio/webm,video/mp4,video/webm,video/quicktime",
  video: "video/mp4,video/webm,video/quicktime",
} as const;

export default async function LibraryItemPage({ params, searchParams }: PageProps<"/app/bibliothek/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { membership, permissions } = await requireStaff();
  const { t, locale } = await getT();
  const item = await loadLibraryItem(id);
  if (!item || item.organization_id !== membership.organizationId) notFound();
  const canManage = permissions.has("library.manage");
  const [audience, versions, tz, options, facets] = await Promise.all([
    loadLibraryAudience(item),
    loadLibraryVersions(item.id),
    loadOrgTz(membership.organizationId),
    canManage ? loadTargetOptions(membership.organizationId) : Promise.resolve({ clients: [], groups: [] }),
    canManage ? loadLibraryFacets(membership.organizationId) : Promise.resolve({ categories: [], tags: [] }),
  ]);
  const usesFile = item.kind === "file" || item.kind === "video";

  return (
    <>
      <Link href="/app/bibliothek" className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm text-fg-2 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden />{t("library.back")}
      </Link>
      <PageHeader title={item.title} description={`${t(`library.kinds.${item.kind}`)} · ${t("library.version", { version: item.version })}`}
        actions={<LibraryStatusBadge status={item.status} t={t} />} />
      {sp.gespeichert && <Alert tone="success" className="mb-4">{t("library.saved")}</Alert>}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {canManage ? (
            <Card>
              <CardBody>
                <LibraryItemForm clients={options.clients} groups={options.groups} categories={facets.categories}
                  initial={{
                    id: item.id, kind: item.kind, title: item.title, description: item.description ?? "", category: item.category ?? "",
                    tags: item.tags.join(", "), body: item.body ?? "", url: item.url ?? "", status: item.status, audience: item.audience,
                    availableFrom: item.available_from ? utcToZonedInput(new Date(item.available_from), tz) : "",
                    requireAck: item.require_ack, targetClients: audience.targets.clients, targetGroups: audience.targets.groups,
                  }} />
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardBody className="space-y-4">
                <Alert tone="info">{t("library.readOnly")}</Alert>
                {item.description && <p className="text-sm text-fg-2">{item.description}</p>}
                <LibraryContent item={item} t={t} />
              </CardBody>
            </Card>
          )}
          {usesFile && canManage && (
            <Card>
              <CardHeader title={t("library.file.title")} />
              <CardBody className="space-y-4">
                {item.file_id ? <LibraryContent item={{ ...item, kind: "file", url: null, body: null }} t={t} /> : <p className="text-sm text-fg-3">{t("library.file.none")}</p>}
                <LibraryFileUpload itemId={item.id} hasFile={Boolean(item.file_id)} accept={ACCEPT[item.kind as "file" | "video"]} />
              </CardBody>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title={t("library.reads.title")} />
            <CardBody>
              {item.audience === "team" ? <p className="text-sm text-fg-3">{t("library.reads.teamOnly")}</p>
                : audience.recipients.length === 0 ? <p className="text-sm text-fg-3">{t("library.reads.none")}</p> : (
                <ul className="divide-y divide-line text-sm" data-testid="library-reads">
                  {audience.recipients.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
                      <span className="min-w-0 flex-1 truncate">{r.name}</span>
                      {item.require_ack
                        ? <Badge tone={r.ackCurrent ? "success" : "neutral"}>{r.ackCurrent ? t("library.reads.acknowledged") : t("library.reads.notAcknowledged")}</Badge>
                        : <Badge tone={r.readCurrent ? "success" : r.readAt ? "warning" : "neutral"}>{r.readCurrent ? t("library.reads.read") : r.readAt ? t("library.reads.outdated") : t("library.reads.unread")}</Badge>}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title={t("library.versions.title")} description={t("library.versions.hint")} />
            <CardBody>
              <ul className="space-y-2 text-sm">
                <li className="font-medium">{t("library.versions.current", { version: item.version })}</li>
                {versions.length === 0 && <li className="text-fg-3">{t("library.versions.none")}</li>}
                {versions.map((v) => (
                  <li key={v.id} className="flex flex-wrap items-center gap-2 text-fg-2">
                    <span className="flex-1">{t("library.versions.item", { version: v.version })} · {formatDateTime(v.created_at, locale)}</span>
                    {v.file_id && <a href={`/api/files/${v.file_id}`} target="_blank" rel="noopener" className="text-gold hover:underline">{t("library.file.open")}</a>}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
