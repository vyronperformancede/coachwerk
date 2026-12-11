import { describe, expect, it } from "vitest";
import { requiredPlanFor } from "./plan-features";

const plans = [
  { key: "business", name: "Business", features: ["core", "nutrition", "crm", "payments"], sort: 30 },
  { key: "starter", name: "Starter", features: ["core"], sort: 10 },
  { key: "professional", name: "Professional", features: ["core", "nutrition", "crm"], sort: 20 },
];

describe("requiredPlanFor", () => {
  it("liefert den kleinsten Tarif mit der Funktion", () => {
    expect(requiredPlanFor("nutrition", plans)).toEqual({ key: "professional", name: "Professional" });
    expect(requiredPlanFor("payments", plans)).toEqual({ key: "business", name: "Business" });
  });
  it("liefert null, wenn kein Tarif die Funktion enthält", () => {
    expect(requiredPlanFor("integrations", plans)).toBeNull();
  });
});
