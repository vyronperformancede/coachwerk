import Link from "next/link";
import { Download, Plus, Upload, Users } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { CLIENT_STATUSES, listQuerySchema } from "@/lib/validation/clients";
import { requireStaff } from "@/server/auth";
import { Card } from "@/components/ui/card";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { BulkBar } from "@/components/clients/crm-forms";
import { signAvatars } from "@/server/avatars";
import { Alert, Avatar, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/form";
import { ClientStatusBadge } from "@/components/clients/status-badge";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("clients");
const PAGE_SIZE = 25;

/** Entfernt Zeichen, die in PostgREST-Filtern Bedeutung haben. */
const sanitize = (q: string) => q.replace(/[,()*%\\:"']/g, " ").trim();

export default async function ClientsPage({ searchParams }: PageProps<"/app/kunden">) {
  const { permissions, membership } = await requireStaff();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const query = listQuerySchema.parse(sp);
  const groupFilter = typeof sp.gruppe === "string" && /^[0-9a-f-]{36}$/i.test(sp.gruppe) ? sp.gruppe : undefined;
  const deleted = sp.geloescht === "1";
  const supabase = await createClient();

  let req = supabase
    .from("clients")
    .select("id, client_number, first_name, last_name, email, status, coaching_end, tags, user_id, avatar_file_id", { count: "exact" });
  const { data: groups } = await supabase.from("client_groups").select("id, name").eq("organization_id", membership.organizationId).order("name");
  if (groupFilter) {
    const { data: gm } = await supabase.from("client_group_members").select("client_id").eq("group_id", groupFilter).limit(5000);
    req = req.in("id", (gm ?? []).map((r) => r.client_id));
  }
  if (query.status) req = req.eq("status", query.status);
  else req = req.neq("status", "archived");
  if (query.q) {
    const q = sanitize(query.q);
    if (/^\d+$/.test(q)) req = req.eq("client_number", Number(q));
    else if (q) req = req.or(`first_name.ilike.%${q}%,last_name.ilike.%${q}%,email.ilike.%${q}%`);
  }
  req =
    query.sort === "newest" ? req.order("created_at", { ascending: false })
    : query.sort === "end" ? req.order("coaching_end", { ascending: true, nullsFirst: false })
    : req.order("last_name").order("first_name");
  const from = (query.page - 1) * PAGE_SIZE;
  const { data: clients, count } = await req.range(from, from + PAGE_SIZE - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const avatars = await signAvatars((clients ?? []).map((c) => c.avatar_file_id), supabase);
  const canManage = permissions.has("clients.manage");

  const qs = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { q: query.q, status: query.status, sort: query.sort, page: query.page, gruppe: groupFilter, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
  };

  return (
    <>
      {deleted && <Alert tone="success" className="mb-4">{t("clients.deleted")}</Alert>}
      <PageHeader
        title={t("clients.title")}
        description={t("clients.subtitle")}
        actions={
          <>
            {permissions.has("clients.export") && (
              <a href="/app/kunden/export" download className={buttonClasses("secondary")}><Download className="size-4" aria-hidden />{t("clients.exportCsv")}</a>
            )}
            <ButtonLink href="/app/kunden/gruppen" variant="secondary">{t("clients.groups.title")}</ButtonLink>
            <ButtonLink href="/app/kunden/vergleich" variant="secondary" data-testid="compare-link">{t("coachExtra.compare.open")}</ButtonLink>
            {permissions.has("organization.manage") && <ButtonLink href="/app/kunden/felder" variant="secondary">{t("clients.fields.short")}</ButtonLink>}
            {canManage && <ButtonLink href="/app/kunden/import" variant="secondary"><Upload className="size-4" aria-hidden />{t("clients.importCsv")}</ButtonLink>}
            {canManage && <ButtonLink href="/app/kunden/neu"><Plus className="size-4" aria-hidden />{t("clients.new")}</ButtonLink>}
          </>
        }
      />

      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px_180px_180px_auto]" role="search">
        <label className="sr-only" htmlFor="q">{t("common.search")}</label>
        <Input id="q" name="q" type="search" placeholder={t("clients.searchPlaceholder")} defaultValue={query.q} />
        <label className="sr-only" htmlFor="status">{t("clients.filterStatus")}</label>
        <Select id="status" name="status" defaultValue={query.status ?? ""}>
          <option value="">{t("common.all")}</option>
          {CLIENT_STATUSES.map((s) => <option key={s} value={s}>{t(`clients.statuses.${s}`)}</option>)}
        </Select>
        <label className="sr-only" htmlFor="sort">{t("clients.sort")}</label>
        <Select id="sort" name="sort" defaultValue={query.sort}>
          <option value="name">{t("clients.sortName")}</option>
          <option value="newest">{t("clients.sortNewest")}</option>
          <option value="end">{t("clients.sortEnd")}</option>
        </Select>
        <label className="sr-only" htmlFor="gruppe">{t("clients.groups.filter")}</label>
        <Select id="gruppe" name="gruppe" defaultValue={groupFilter ?? ""}>
          <option value="">{t("clients.groups.all")}</option>
          {(groups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </Select>
        <button type="submit" className={buttonClasses("secondary")}>{t("common.search")}</button>
      </form>

      <Card>
        {!clients?.length ? (
          query.q || query.status || groupFilter ? (
            <EmptyState title={t("clients.noResults")} />
          ) : (
            <EmptyState icon={<Users className="size-5" />} title={t("clients.emptyTitle")} text={t("clients.emptyText")}
              action={canManage ? <ButtonLink href="/app/kunden/neu"><Plus className="size-4" aria-hidden />{t("clients.new")}</ButtonLink> : undefined} />
          )
        ) : (
          <div tabIndex={0} className="overflow-x-auto">
            {canManage && <div className="px-5 pt-4"><BulkBar groups={groups ?? []} /></div>}
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs uppercase tracking-wider text-fg-3">
                <tr>
                  {canManage && <th scope="col" className="w-10 py-3 pl-5"><span className="sr-only">{t("clients.bulk.select")}</span></th>}
                  <th scope="col" className="px-5 py-3 font-medium">{t("clients.name")}</th>
                  <th scope="col" className="hidden px-3 py-3 font-medium md:table-cell">{t("clients.number")}</th>
                  <th scope="col" className="px-3 py-3 font-medium">{t("clients.status")}</th>
                  <th scope="col" className="hidden px-3 py-3 font-medium lg:table-cell">{t("clients.end")}</th>
                  <th scope="col" className="hidden px-5 py-3 font-medium lg:table-cell">{t("clients.tags")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {clients.map((c) => (
                  <tr key={c.id} className="hover:bg-surface-2">
                    {canManage && (
                      <td className="py-3 pl-5">
                        <input type="checkbox" form="bulk" name="ids" value={c.id} className="size-4 accent-[var(--cw-accent)]"
                          aria-label={t("clients.bulk.selectOne", { name: `${c.first_name} ${c.last_name ?? ""}`.trim() })} />
                      </td>
                    )}
                    <td className="px-5 py-3">
                      <Link href={`/app/kunden/${c.id}`} className="flex items-center gap-3 font-medium text-fg hover:text-gold">
                        <Avatar name={`${c.first_name} ${c.last_name}`} src={c.avatar_file_id ? avatars.get(c.avatar_file_id) : null} size={32} />
                        <span className="min-w-0">
                          <span className="block truncate">{c.first_name} {c.last_name}</span>
                          {c.email && <span className="block truncate text-xs font-normal text-fg-3">{c.email}</span>}
                        </span>
                      </Link>
                    </td>
                    <td className="hidden px-3 py-3 tabular-nums text-fg-2 md:table-cell">{c.client_number}</td>
                    <td className="px-3 py-3"><ClientStatusBadge status={c.status} t={t} /></td>
                    <td className="hidden px-3 py-3 text-fg-2 lg:table-cell">{c.coaching_end ? formatDate(c.coaching_end, locale) : "–"}</td>
                    <td className="hidden px-5 py-3 text-fg-2 lg:table-cell">{c.tags.join(", ") || "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {pages > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm text-fg-2" aria-label={t("common.pagination")}>
          {query.page > 1 ? <Link className={buttonClasses("secondary", "sm")} href={`/app/kunden${qs({ page: query.page - 1 })}`}>{t("common.previous")}</Link> : <span />}
          <span>{t("common.page", { page: query.page, pages })}</span>
          {query.page < pages ? <Link className={buttonClasses("secondary", "sm")} href={`/app/kunden${qs({ page: query.page + 1 })}`}>{t("common.next")}</Link> : <span />}
        </nav>
      )}
    </>
  );
}
