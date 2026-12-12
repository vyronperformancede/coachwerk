import { CalculatorPage, MeasureHowTo } from "@/components/calculators/calculator-page";
import { BodyFatCalculator } from "@/components/calculators/body-fat-calculator";
import { pageMetadataFrom } from "@/lib/site-meta";

export const generateMetadata = () => pageMetadataFrom("calculators.meta.bodyFat", "/rechner/koerperfett");

export default function BodyFatCalculatorPage() {
  return <CalculatorPage calc="bodyFat" extra={<MeasureHowTo />}><BodyFatCalculator /></CalculatorPage>;
}
