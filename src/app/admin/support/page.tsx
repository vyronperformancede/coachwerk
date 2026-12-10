import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Card, CardBody } from "@/components/ui/card";
import { statusTone } from "@/components/support/ticket-thread";
import { TICKET_STATUSES } from "@/lib/support";

export default async function AdminSupportPage({ searchParams }: PageProps<"/admin/support">) {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const status = typeof sp.status === "string" && (TICKET_STATUSES as readonly string[]).includes(sp.status) ? sp.status : null;
  const supabase = await createClient();
  let q = supabase.from("support_tickets").select("id, subject, status, priority, category, last_reply_at, last_reply_by_staff");
  q = status ? q.eq("status", status) : q.neq("status", "closed");
  const { data } = await q.order("last_reply_at", { ascending: false }).limit(200);
  const rows = data ?? [];
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader title={t("admin.support.title")} description={t("admin.support.hint")} />
      <nav aria-label={t("support.status")} className="flex flex-wrap gap-2 text-sm">
        <Link href="/admin/support" className={!status ? "text-gold" : "text-fg-2 hover:text-gold"}>{t("admin.support.notClosed")}</Link>
        {TICKET_STATUSES.map((s) => <Link key={s} href={`/admin/support?status=${s}`} className={status === s ? "text-gold" : "text-fg-2 hover:text-gold"}>{t(`support.statuses.${s}`)}</Link>)}
      </nav>
      {rows.length === 0 ? <EmptyState title={t("support.empty")} /> : (
        <Card><CardBody>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <Link href={`/admin/support/${r.id}`} className="font-medium text-fg hover:text-gold">{r.subject}</Link>
                  <p className="text-xs text-fg-3">{t(`support.categories.${r.category}` as MessageKey)} · {t(`support.priorities.${r.priority}` as MessageKey)} · {formatDateTime(r.last_reply_at, locale)}{!r.last_reply_by_staff ? ` · ${t("admin.support.awaiting")}` : ""}</p>
                </div>
                <Badge tone={statusTone[r.status] ?? "neutral"}>{t(`support.statuses.${r.status}` as MessageKey)}</Badge>
              </li>
            ))}
          </ul>
        </CardBody></Card>
      )}
    </div>
  );
}
