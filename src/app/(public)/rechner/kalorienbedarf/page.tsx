import { CalculatorPage } from "@/components/calculators/calculator-page";
import { CalorieCalculator } from "@/components/calculators/calorie-calculator";
import { pageMetadataFrom } from "@/lib/site-meta";

export const generateMetadata = () => pageMetadataFrom("calculators.meta.calories", "/rechner/kalorienbedarf");

export default function CalorieCalculatorPage() {
  return <CalculatorPage calc="calories"><CalorieCalculator /></CalculatorPage>;
}
