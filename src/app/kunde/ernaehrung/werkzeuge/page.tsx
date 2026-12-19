import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Beef, ChevronRight, Coffee, CookingPot, Euro, Package, ScanText, Siren, Swords, Timer } from "lucide-react";
import { getT } from "@/i18n/server";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { isoDateInTz } from "@/server/training";
import { loadFrequentFoods, loadRemaining } from "@/server/nutri-tools";
import { macroPuzzle } from "@/lib/nutrition/tools";
import { pageMetadata } from "@/lib/page-meta";
import { PuzzleCard, SwapCard } from "./tool-cards";

export const generateMetadata = () => pageMetadata("nutriTools");

export default async function NutritionToolsPage() {
  const { clientId, user, membership } = await requireClient();
  if (membership.kind === "personal" && !(await loadOrgFeatures(membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  const { t } = await getT();
  const today = isoDateInTz(new Date());
  const [foods, remaining] = await Promise.all([loadFrequentFoods(clientId, user.id, today), loadRemaining(clientId, today)]);
  const results = remaining ? macroPuzzle(remaining, foods) : [];
  const links = [
    { href: "/kunde/ernaehrung/etikett", icon: ScanText, title: t("sNutrition.links.label"), text: t("sNutrition.links.labelText"), id: "link-label" },
    { href: "/kunde/ernaehrung/rezepte", icon: CookingPot, title: t("sNutrition.links.recipes"), text: t("sNutrition.links.recipesText"), id: "link-recipes" },
    { href: "/kunde/ernaehrung/protein-preis", icon: Euro, title: t("sNutrition.links.price"), text: t("sNutrition.links.priceText"), id: "link-price" },
    { href: "/kunde/ernaehrung/rund-ums-training", icon: Timer, title: t("sNutrition.links.window"), text: t("sNutrition.links.windowText"), id: "link-window" },
    { href: "/kunde/ernaehrung/duell", icon: Swords, title: t("nutriExtra.links.duel"), text: t("nutriExtra.links.duelText"), id: "link-duel" },
    { href: "/kunde/ernaehrung/protein", icon: Beef, title: t("nutriExtra.links.protein"), text: t("nutriExtra.links.proteinText"), id: "link-protein" },
    { href: "/kunde/ernaehrung/koffein", icon: Coffee, title: t("nutriExtra.links.caffeine"), text: t("nutriExtra.links.caffeineText"), id: "link-caffeine" },
    { href: "/kunde/ernaehrung/heisshunger", icon: Siren, title: t("nutriTools.sos.title"), text: t("nutriTools.sos.lead"), id: "link-sos" },
    { href: "/kunde/ernaehrung/vorrat", icon: Package, title: t("nutriTools.pantry.title"), text: t("nutriTools.pantry.lead"), id: "link-pantry" },
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/ernaehrung" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-3 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("diary.title")}</Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("nutriTools.hub.title")}</h1>
        <p className="mt-1 text-sm text-fg-2">{t("nutriTools.hub.lead")}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {links.map((l) => (
          <Link key={l.href} href={l.href} data-testid={l.id} className="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 hover:border-gold">
            <l.icon className="size-5 shrink-0 text-gold" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{l.title}</span>
              <span className="line-clamp-2 block text-xs text-fg-3">{l.text}</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-fg-3" aria-hidden />
          </Link>
        ))}
      </div>
      <PuzzleCard remaining={remaining} results={results} hasFoods={foods.length > 0} date={today} />
      <SwapCard foods={foods} />
    </div>
  );
}
