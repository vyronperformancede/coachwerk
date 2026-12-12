import Link from "next/link";
import { GraduationCap, Search } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatMoney } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("courses");

export default async function ClientCoursesPage({ searchParams }: PageProps<"/kunde/kurse">) {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const supabase = await createClient();
  let query = supabase.from("courses").select("id, title, summary, kind, access, price_cents, currency, billing").order("title");
  if (q) query = query.or(`title.ilike.%${q.replace(/[%_,()]/g, "")}%,summary.ilike.%${q.replace(/[%_,()]/g, "")}%`);
  const [{ data: courses }, { data: mine }] = await Promise.all([
    query,
    supabase.from("course_enrollments").select("course_id, status, completed_at, access_until").eq("client_id", clientId),
  ]);
  const now = new Date().getTime();
  const active = new Map((mine ?? []).filter((e) => e.status === "active" && (!e.access_until || new Date(e.access_until).getTime() > now)).map((e) => [e.course_id, e]));
  const own = (courses ?? []).filter((c) => active.has(c.id));
  const available = (courses ?? []).filter((c) => !active.has(c.id));
  const card = (c: NonNullable<typeof courses>[number]) => {
    const e = active.get(c.id);
    return (
      <li key={c.id}>
        <Link href={`/kunde/kurse/${c.id}`} className="block h-full rounded-xl border border-line bg-bg-2 p-4 hover:border-gold/60">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{c.title}</span>
            <Badge tone="gold">{t(`courses.kinds.${c.kind}` as MessageKey)}</Badge>
            {e?.completed_at && <Badge tone="success">{t("courses.completed")}</Badge>}
          </div>
          {c.summary && <p className="mt-2 text-sm text-fg-2">{c.summary}</p>}
          {!e && <p className="mt-2 text-xs text-fg-3">{c.access === "paid" && c.price_cents != null ? `${formatMoney(c.price_cents, locale, c.currency)} ${t(`courses.billingShort.${c.billing}` as MessageKey)}` : t(`courses.access.${c.access}` as MessageKey)}</p>}
        </Link>
      </li>
    );
  };
  return (
    <>
      <PageHeader title={t("courses.clientTitle")} description={t("courses.clientSubtitle")} />
      <form role="search" className="mb-6 flex gap-2">
        <label htmlFor="course-search" className="sr-only">{t("courses.search")}</label>
        <Input id="course-search" name="q" type="search" defaultValue={q} placeholder={t("courses.search")} />
        <Button type="submit" variant="secondary"><Search className="size-4" aria-hidden />{t("courses.searchButton")}</Button>
      </form>
      {!courses?.length ? <EmptyState icon={<GraduationCap className="size-6" aria-hidden />} title={q ? t("courses.noResults") : t("courses.clientEmpty")} /> : (
        <div className="space-y-8">
          {own.length > 0 && <section aria-labelledby="mine" className="space-y-3"><h2 id="mine" className="font-semibold">{t("courses.mine")}</h2><ul className="grid gap-4 sm:grid-cols-2">{own.map(card)}</ul></section>}
          {available.length > 0 && <section aria-labelledby="avail" className="space-y-3"><h2 id="avail" className="font-semibold">{t("courses.available")}</h2><ul className="grid gap-4 sm:grid-cols-2">{available.map(card)}</ul></section>}
        </div>
      )}
    </>
  );
}
