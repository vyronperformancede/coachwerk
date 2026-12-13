import Link from "next/link";
import { BookOpen } from "lucide-react";
import { getT } from "@/i18n/server";
import { parseLinks } from "@/content/ratgeber";

/** Verweis vom Kalorienrechner auf den passenden Ratgeber-Artikel. */
export async function GuideLink() {
  const { t } = await getT();
  return (
    <p className="flex gap-2 text-sm text-fg-2">
      <BookOpen className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
      <span>{parseLinks(t("site.guide.calorieLink")).map((p, i) => p.href
        ? <Link key={i} href={p.href} className="text-gold underline underline-offset-2 hover:text-fg">{p.text}</Link>
        : <span key={i}>{p.text}</span>)}</span>
    </p>
  );
}
