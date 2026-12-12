import { CalculatorPage } from "@/components/calculators/calculator-page";
import { MacroCalculator } from "@/components/calculators/macro-calculator";
import { goals, parseInput, type Goal } from "@/lib/calculators";
import { pageMetadataFrom } from "@/lib/site-meta";

export const generateMetadata = () => pageMetadataFrom("calculators.meta.macros", "/rechner/makros");

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** Startwerte aus dem Kalorienrechner (?kcal=&kg=&ziel=), nur gültige Werte. */
export default async function MacroCalculatorPage({ searchParams }: PageProps<"/rechner/makros">) {
  const sp = await searchParams;
  const kcal = parseInput(one(sp.kcal), "kcal");
  const kg = parseInput(one(sp.kg), "weightKg");
  const ziel = one(sp.ziel);
  const goal = (goals as readonly string[]).includes(ziel ?? "") ? (ziel as Goal) : undefined;
  return (
    <CalculatorPage calc="macros">
      <MacroCalculator initial={{ kcal: kcal ? String(kcal) : undefined, kg: kg ? String(kg) : undefined, goal }} />
    </CalculatorPage>
  );
}
