"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { getT } from "@/i18n/server";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { customKey, PRESET_TESTS, testsSchema, UNITS, type AssessmentTest } from "@/lib/assessments";

const uuid = z.string().uuid();

export async function saveAssessmentTemplateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { membership, user } = await requirePermission("training.manage");
  const meta = z.object({
    id: z.preprocess((v) => (v ? v : null), uuid.nullable()),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).optional(),
  }).safeParse(Object.fromEntries(form));
  if (!meta.success) return { error: "errors.validation" };
  const { t } = await getT();
  const presetKeys = new Set(form.getAll("presets").map(String));
  const tests: AssessmentTest[] = PRESET_TESTS.filter((p) => presetKeys.has(p.key)).map((p) => ({
    ...p,
    label: t(`assessments.presets.${p.key}.label` as never),
    instructions: t(`assessments.presets.${p.key}.how` as never),
  }));
  // Bestehende eigene Tests (beim Bearbeiten) behalten, sofern weiter angehakt
  const keep = new Set(form.getAll("keep").map(String));
  const existing = z.array(z.any()).safeParse(JSON.parse(String(form.get("existing") || "[]")));
  for (const e of existing.success ? existing.data : []) if (keep.has(e.key) && !presetKeys.has(e.key)) tests.push(e);
  const taken = new Set(tests.map((x) => x.key));
  const labels = form.getAll("customLabel").map(String), units = form.getAll("customUnit").map(String), dirs = form.getAll("customDir").map(String);
  labels.forEach((label, i) => {
    if (!label.trim()) return;
    tests.push({ key: customKey(label, taken), label: label.trim(), category: "custom", unit: (UNITS as readonly string[]).includes(units[i]) ? units[i] : "reps", higher_is_better: dirs[i] !== "lower" });
  });
  const parsed = testsSchema.safeParse(tests);
  if (!parsed.success) return { error: "assessments.errors.noTests" };
  const supabase = await createClient();
  const row = { name: meta.data.name, description: meta.data.description || null, tests: parsed.data as unknown as NonNullable<Json> };
  const { error } = meta.data.id
    ? await supabase.from("assessment_templates").update(row).eq("id", meta.data.id)
    : await supabase.from("assessment_templates").insert({ ...row, organization_id: membership.organizationId, created_by: user.id });
  if (error) return { error: "errors.forbidden" };
  revalidatePath("/app/assessments");
  return { ok: true, message: "assessments.templateSaved" };
}

export async function archiveAssessmentTemplateAction(form: FormData) {
  await requirePermission("training.manage");
  const supabase = await createClient();
  await supabase.from("assessment_templates").update({ archived_at: new Date().toISOString() }).eq("id", uuid.parse(form.get("id")));
  revalidatePath("/app/assessments");
}
