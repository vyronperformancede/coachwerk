import Link from "next/link";
import { z } from "zod";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadClientLibrary } from "@/server/library";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { KindIcon } from "@/components/library/library-badges";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("documents");

const querySchema = z.object({
  q: z.string().max(80).optional().catch(undefined),
  kategorie: z.string().max(60).optional().catch(undefined),
});

export default async function ClientDocumentsPage({ searchParams }: PageProps<"/kunde/dokumente">) {
  const { clientId, membership } = await requireClient();
  const { t } = await getT();
  const query = querySchema.parse(await searchParams);
  const [items, all] = await Promise.all([
    loadClientLibrary(membership.organizationId, clientId, { q: query.q, category: query.kategorie || undefined }),
    loadClientLibrary(membership.organizationId, clientId),
  ]);
  const categories = [...new Set(all.flatMap((i) => (i.category ? [i.category] : [])))].sort((a, b) => a.localeCompare(b, "de"));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("library.client.title")} description={t("library.client.subtitle")} />
      {all.length > 0 && (
        <form className="grid gap-2 sm:grid-cols-[1fr_180px_auto]" role="search">
          <label className="sr-only" htmlFor="doc-q">{t("library.search")}</label>
          <Input id="doc-q" name="q" type="search" defaultValue={query.q} placeholder={t("library.searchPlaceholder")} />
          {categories.length > 0 && (
            <>
              <label className="sr-only" htmlFor="doc-cat">{t("library.fields.category")}</label>
              <Select id="doc-cat" name="kategorie" defaultValue={query.kategorie ?? ""}>
                <option value="">{t("library.allCategories")}</option>
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </>
          )}
          <button type="submit" className={buttonClasses("secondary")}>{t("library.search")}</button>
        </form>
      )}
      {items.length === 0 ? <EmptyState title={all.length ? t("library.noResults") : t("library.client.empty")} /> : (
        <Card>
          <ul className="divide-y divide-line">
            {items.map((i) => (
              <li key={i.id}>
                <Link href={`/kunde/dokumente/${i.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-bg-2">
                  <KindIcon kind={i.kind} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{i.title}</span>
                    <span className="block truncate text-xs text-fg-3">{t(`library.kinds.${i.kind}`)}{i.category ? ` · ${i.category}` : ""}</span>
                  </span>
                  {i.needsAck ? <Badge tone="warning">{t("library.ackRequired")}</Badge> : i.isNew && <Badge tone="gold">{i.version > 1 ? t("library.client.updated") : t("library.client.new")}</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
