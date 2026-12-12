import Link from "next/link";
import { Plus } from "lucide-react";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import { requireStaff } from "@/server/auth";
import { LIBRARY_KINDS, LIBRARY_STATUSES, loadLibraryFacets, loadLibraryItems, loadReadCounts } from "@/server/library";
import { requestTime } from "@/lib/time";
import { TAG_PATTERN } from "@/lib/library";
import { Card } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { Alert, Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { KindIcon, LibraryStatusBadge } from "@/components/library/library-badges";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("library");

const querySchema = z.object({
  q: z.string().max(80).optional().catch(undefined),
  kategorie: z.string().max(60).optional().catch(undefined),
  art: z.enum(LIBRARY_KINDS as [string, ...string[]]).optional().catch(undefined),
  status: z.enum(LIBRARY_STATUSES as [string, ...string[]]).optional().catch(undefined),
  tag: z.string().regex(TAG_PATTERN).optional().catch(undefined),
  geloescht: z.string().optional().catch(undefined),
});

export default async function LibraryPage({ searchParams }: PageProps<"/app/bibliothek">) {
  const { membership, permissions } = await requireStaff();
  const { t, locale } = await getT();
  const query = querySchema.parse(await searchParams);
  const [items, facets] = await Promise.all([
    loadLibraryItems(membership.organizationId, {
      q: query.q, category: query.kategorie || undefined, tag: query.tag,
      kind: query.art as never, status: query.status as never,
    }),
    loadLibraryFacets(membership.organizationId),
  ]);
  const counts = await loadReadCounts(items.map((i) => i.id));
  const now = new Date(requestTime()).toISOString();
  const filtered = Boolean(query.q || query.kategorie || query.art || query.status || query.tag);
  const canManage = permissions.has("library.manage");

  return (
    <>
      <PageHeader title={t("library.title")} description={t("library.subtitle")}
        actions={canManage && <ButtonLink href="/app/bibliothek/neu"><Plus className="size-4" aria-hidden />{t("library.newItem")}</ButtonLink>} />
      {query.geloescht && <Alert tone="success" className="mb-4">{t("library.deleted")}</Alert>}
      <form className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_180px_160px_160px_auto]" role="search">
        <label className="sr-only" htmlFor="lib-q">{t("library.search")}</label>
        <Input id="lib-q" name="q" type="search" defaultValue={query.q} placeholder={t("library.searchPlaceholder")} />
        <label className="sr-only" htmlFor="lib-cat">{t("library.fields.category")}</label>
        <Select id="lib-cat" name="kategorie" defaultValue={query.kategorie ?? ""}>
          <option value="">{t("library.allCategories")}</option>
          {facets.categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <label className="sr-only" htmlFor="lib-kind">{t("library.fields.kind")}</label>
        <Select id="lib-kind" name="art" defaultValue={query.art ?? ""}>
          <option value="">{t("library.allKinds")}</option>
          {LIBRARY_KINDS.map((k) => <option key={k} value={k}>{t(`library.kinds.${k}`)}</option>)}
        </Select>
        <label className="sr-only" htmlFor="lib-status">{t("library.fields.status")}</label>
        <Select id="lib-status" name="status" defaultValue={query.status ?? ""}>
          <option value="">{t("library.allStatuses")}</option>
          {LIBRARY_STATUSES.map((s) => <option key={s} value={s}>{t(`library.statuses.${s}`)}</option>)}
        </Select>
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses("secondary")}>{t("library.filter")}</button>
          {filtered && <Link href="/app/bibliothek" className={buttonClasses("ghost")}>{t("library.reset")}</Link>}
        </div>
      </form>
      {facets.tags.length > 0 && (
        <nav aria-label={t("library.fields.tags")} className="mb-4 flex flex-wrap gap-2">
          {facets.tags.map((tag) => (
            <Link key={tag} href={query.tag === tag ? "/app/bibliothek" : `/app/bibliothek?tag=${encodeURIComponent(tag)}`}
              aria-current={query.tag === tag ? "true" : undefined}
              className={`rounded-full border px-3 py-1 text-xs ${query.tag === tag ? "border-gold text-gold" : "border-line text-fg-2 hover:border-fg-3"}`}>#{tag}</Link>
          ))}
        </nav>
      )}
      {items.length === 0 ? (
        filtered ? <EmptyState title={t("library.noResults")} /> : <EmptyState title={t("library.empty")} text={t("library.emptyText")} />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {items.map((i) => {
              const c = counts.get(i.id) ?? { read: 0, ack: 0 };
              const scheduled = i.status === "published" && i.available_from && i.available_from > now;
              return (
                <li key={i.id}>
                  <Link href={`/app/bibliothek/${i.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-bg-2">
                    <KindIcon kind={i.kind} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{i.title}</span>
                      <span className="block truncate text-xs text-fg-3">
                        {t(`library.kinds.${i.kind}`)}
                        {i.category ? ` · ${i.category}` : ""}
                        {` · ${t(`library.audiences.${i.audience}`)}`}
                        {` · ${t("library.version", { version: i.version })}`}
                        {i.status === "published" && i.audience !== "team" ? ` · ${i.require_ack ? t("library.reads.summary", { read: c.read, ack: c.ack }) : t("library.reads.summaryNoAck", { read: c.read })}` : ""}
                      </span>
                    </span>
                    {scheduled && <Badge tone="info">{t("library.scheduled", { date: formatDateTime(i.available_from!, locale) })}</Badge>}
                    <LibraryStatusBadge status={i.status} t={t} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
