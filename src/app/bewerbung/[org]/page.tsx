import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getT } from "@/i18n/server";
import { loadPublicForms } from "@/server/leads";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("application", { robots: { index: false } });

const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

/** Übersicht bzw. Weiterleitung (Empfehlungslinks zeigen auf diese Seite). */
export default async function OrgApplicationsPage({ params, searchParams }: PageProps<"/bewerbung/[org]">) {
  const { org } = await params;
  const sp = await searchParams;
  if (!slugRe.test(org)) notFound();
  const forms = await loadPublicForms(org);
  if (forms.length === 0) notFound();
  const qs = new URLSearchParams();
  for (const k of ["ref", "quelle"] as const) {
    const v = sp[k];
    if (typeof v === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(v)) qs.set(k, v);
  }
  const suffix = qs.size ? `?${qs}` : "";
  if (forms.length === 1) redirect(`/bewerbung/${org}/${forms[0].slug}${suffix}`);
  const { t } = await getT();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t("leads.public.metaTitle")}</h1>
      <ul className="space-y-2">
        {forms.map((f) => (
          <li key={f.slug}><Link href={`/bewerbung/${org}/${f.slug}${suffix}`} className="block rounded-xl border border-line p-4 hover:border-gold/60">{f.title}</Link></li>
        ))}
      </ul>
    </div>
  );
}
