import "server-only";
import { redirect } from "next/navigation";
import { requireClient } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";

/** Ernährungs-Werkzeuge: Selbst-Tracker brauchen ein Abo mit Ernährung (ab Plus); Coach-Kunden sehen, was der Coach freigibt. */
export async function requireNutritionClient() {
  const ctx = await requireClient();
  if (ctx.membership.kind === "personal" && !(await loadOrgFeatures(ctx.membership.organizationId)).has("nutrition")) redirect("/kunde/abo?funktion=nutrition");
  return ctx;
}
