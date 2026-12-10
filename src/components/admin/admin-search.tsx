import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";

/** GET-Suchformular mit Blätterfunktion (ohne JavaScript nutzbar). */
export function AdminSearch({ action, query, label, submitLabel }: { action: string; query: string; label: string; submitLabel: string }) {
  return (
    <form action={action} method="get" role="search" className="flex gap-2">
      <Input name="q" defaultValue={query} placeholder={label} aria-label={label} maxLength={100} />
      <Button type="submit" variant="secondary">{submitLabel}</Button>
    </form>
  );
}

export function AdminPager({ base, query, page, hasMore, prevLabel, nextLabel, label }: { label: string; base: string; query: string; page: number; hasMore: boolean; prevLabel: string; nextLabel: string }) {
  if (page === 0 && !hasMore) return null;
  const href = (p: number) => `${base}?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(p ? { page: String(p) } : {}) })}`;
  return (
    <nav className="flex justify-between text-sm" aria-label={label}>
      {page > 0 ? <Link className="text-gold hover:underline" href={href(page - 1)}>← {prevLabel}</Link> : <span />}
      {hasMore && <Link className="text-gold hover:underline" href={href(page + 1)}>{nextLabel} →</Link>}
    </nav>
  );
}
