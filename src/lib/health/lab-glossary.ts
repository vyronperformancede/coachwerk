/**
 * Kurzerklärungen zu gängigen Laborwerten (Fragezeichen neben dem Messwert).
 * Nur allgemeine Information, was ein Wert misst – keine Bewertung des eigenen Werts. Texte: health.glossary.<key>.
 */
export const LAB_GLOSSARY = [
  ["hemoglobin", /^(hb|h[äa]e?moglobin|hemoglobin|hgb)\b/i],
  ["hematocrit", /^(hk|hkt|hct|h[äa]e?matokrit|hematocrit)\b/i],
  ["erythrocytes", /^(ery|erys|erythrozyten|erythrocytes?|rbc|red blood cells?)\b/i],
  ["leukocytes", /^(leuko|leukos|leukozyten|leukocytes?|wbc|white blood cells?)\b/i],
  ["platelets", /^(thrombo|thrombos|thrombozyten|platelets?|plt)\b/i],
  ["mcv", /^mcv\b/i],
  ["mch", /^mch\b(?!c)/i],
  ["mchc", /^mchc\b/i],
  ["ferritin", /^ferritin/i],
  ["iron", /^(eisen|serum-?eisen|iron|fe)\b/i],
  ["tsat", /(transferrins[äa]ttigung|transferrin.?s[äa]ttigung|transferrin saturation|tsat)/i],
  ["transferrin", /^transferrin\b(?!.*s[äa]ttigung)(?!.*saturation)/i],
  ["b12", /(vitamin\s*b\s*12|cobalamin|holo-?tc|holotranscobalamin)/i],
  ["folate", /^(fols[äa]ure|folat|folate|folic acid)/i],
  ["vitd", /(vitamin\s*d|25-?oh|calcidiol|25\(oh\))/i],
  ["magnesium", /^(magnesium|mg)\b/i],
  ["potassium", /^(kalium|potassium|k)\b/i],
  ["sodium", /^(natrium|sodium|na)\b/i],
  ["calcium", /^(calcium|kalzium|ca)\b/i],
  ["zinc", /^(zink|zinc|zn)\b/i],
  ["selenium", /^(selen|selenium|se)\b/i],
  ["tsh", /^(tsh|basal(es)?\s*tsh)\b/i],
  ["ft3", /^(ft3|freies\s*t3|free\s*t3)\b/i],
  ["ft4", /^(ft4|freies\s*t4|free\s*t4)\b/i],
  ["glucose", /^(glukose|glucose|blutzucker|n[üu]chtern.?glukose|fasting glucose|glikoz)/i],
  ["hba1c", /^(hba1c|hb\s*a1c|langzeit.?zucker)/i],
  ["insulin", /^insulin/i],
  ["cholesterol", /^(gesamt-?cholesterin|cholesterin(\s*gesamt)?|total cholesterol|cholesterol(\s*total)?|kolesterol)\s*$/i],
  ["ldl", /(^ldl|ldl-?chol)/i],
  ["hdl", /(^hdl|hdl-?chol)/i],
  ["triglycerides", /^(triglyzeride|triglyceride|triglycerides|trigliserit)/i],
  ["lpa", /^(lp\s*\(a\)|lipoprotein\s*\(a\)|lipoprotein\s+a\b|lpa\b)/i],
  ["crp", /^(hs-?)?crp\b|c-?reaktives/i],
  ["creatinine", /^(kreatinin|creatinine|kreatinin)\b/i],
  ["egfr", /^(egfr|gfr)\b/i],
  ["urea", /^(harnstoff|urea|bun|üre)\b/i],
  ["uricacid", /^(harns[äa]ure|uric acid|ürik asit)/i],
  ["ast", /^(got|ast|asat)\b/i],
  ["alt", /^(gpt|alt|alat)\b/i],
  ["ggt", /^(gamma-?gt|ggt|γ-?gt)/i],
  ["ck", /^(ck|cpk|kreatinkinase|creatine kinase)\b/i],
  ["testosterone", /^(gesamt-?)?testosteron|^testosterone|^(free|freies)\s*testosteron/i],
  ["estradiol", /^([öo]stradiol|estradiol|e2)\b/i],
  ["shbg", /^shbg\b/i],
  ["cortisol", /^(cortisol|kortisol)/i],
  ["homocysteine", /^homocystein/i],
  ["omega3", /omega-?3/i],
  ["albumin", /^albumin/i],
  ["bilirubin", /^bilirubin/i],
  ["alp", /^(ap|alp|alkalische phosphatase|alkaline phosphatase)\b/i],
  ["ldh", /^ldh\b/i],
] as const satisfies readonly (readonly [string, RegExp])[];

export type LabGlossaryKey = (typeof LAB_GLOSSARY)[number][0];

/** Passenden Eintrag zu einer Messwert-Bezeichnung finden (Groß-/Kleinschreibung egal). */
export function labGlossaryKey(marker: string): LabGlossaryKey | null {
  const m = marker.replace(/\s+/g, " ").trim();
  if (!m) return null;
  return LAB_GLOSSARY.find(([, re]) => re.test(m))?.[0] ?? null;
}
