import Link from "next/link";
import { LibraryBig } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireFeature } from "@/server/billing";
import { nutritionTemplates, trainingTemplates } from "@/content/templates";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { cn } from "@/components/ui/cn";
import { pageMetadata } from "@/lib/page-meta";
import { TemplateBadges } from "./template-badges";

export const generateMetadata = () => pageMetadata("templateLibrary");

const TABS = ["training", "nutrition"] as const;

export default async function TemplateLibraryPage({ searchParams }: PageProps<"/app/vorlagen">) {
  await requireFeature("templates");
  const { t, locale } = await getT();
  const sp = await searchParams;
  const tab = sp.tab === "nutrition" ? "nutrition" : "training";
  const list = tab === "nutrition" ? nutritionTemplates : trainingTemplates;

  return (
    <>
      <PageHeader title={t("templateLibrary.title")} description={t("templateLibrary.subtitle")} />
      <nav aria-label={t("templateLibrary.title")} className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((k) => (
          <Link key={k} href={k === "training" ? "/app/vorlagen" : "/app/vorlagen?tab=nutrition"} aria-current={tab === k ? "page" : undefined}
            className={cn("min-h-11 whitespace-nowrap border-b-2 px-4 py-3 text-sm", tab === k ? "border-gold text-fg" : "border-transparent text-fg-3 hover:text-fg")}>
            {t(`templateLibrary.tabs.${k}`)}
          </Link>
        ))}
      </nav>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="template-library">
        {list.map((tpl) => (
          <li key={tpl.slug}>
            <Link href={`/app/vorlagen/${tpl.slug}`} className="block h-full rounded-xl focus-visible:outline-2 focus-visible:outline-gold">
              <Card className="flex h-full flex-col gap-3 p-4 transition-colors hover:border-gold/50">
                <div className="flex items-start gap-3">
                  <LibraryBig className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
                  <h2 className="font-semibold text-fg">{tpl.name[locale]}</h2>
                </div>
                <p className="text-sm text-fg-2">{tpl.summary[locale]}</p>
                <div className="mt-auto"><TemplateBadges tpl={tpl} t={t} locale={locale} /></div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
