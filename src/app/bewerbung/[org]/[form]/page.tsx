import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { loadPublicForm } from "@/server/leads";
import { PublicApplication } from "@/components/leads/public-application";
import { dayInTz } from "@/lib/calendar";
import { requestTime } from "@/lib/time";

const slugRe = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;

async function load(params: PageProps<"/bewerbung/[org]/[form]">["params"]) {
  const { org, form } = await params;
  if (!slugRe.test(org) || !slugRe.test(form)) return null;
  return { org, form, def: await loadPublicForm(org, form) };
}

export async function generateMetadata({ params }: PageProps<"/bewerbung/[org]/[form]">): Promise<Metadata> {
  const r = await load(params);
  return { title: r?.def ? `${r.def.title} · ${r.def.organization}` : (await getT()).t("pageTitles.application"), robots: { index: false } };
}

export default async function ApplicationPage({ params, searchParams }: PageProps<"/bewerbung/[org]/[form]">) {
  const { t } = await getT();
  const r = await load(params);
  if (!r?.def) {
    return <p className="rounded-xl border border-line p-6 text-center text-fg-2">{t("leads.public.notFound")}</p>;
  }
  const sp = await searchParams;
  const pick = (k: string, re: RegExp) => (typeof sp[k] === "string" && re.test(sp[k] as string) ? (sp[k] as string) : "");
  const { def } = r;
  const tz = def.timezone || "Europe/Berlin";
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm uppercase tracking-wider text-gold">{def.organization}</p>
        <h1 className="text-2xl font-semibold sm:text-3xl">{def.title}</h1>
        {def.intro && <p className="whitespace-pre-line text-fg-2">{def.intro}</p>}
      </header>
      <PublicApplication org={r.org} form={r.form} questions={def.questions} waitlist={def.waitlist} booking={def.booking}
        tz={tz} today={dayInTz(new Date(requestTime()), tz)} source={pick("quelle", /^[a-z0-9_-]{1,40}$/)} referral={pick("ref", /^[A-Za-z0-9-]{3,24}$/).toUpperCase()} />
    </div>
  );
}
