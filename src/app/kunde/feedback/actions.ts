"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";
import type { Json } from "@/lib/supabase/database.types";
import { validateAnswers, type SurveyQuestion } from "@/lib/surveys";

const uuid = z.string().uuid();

export async function answerSurveyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { clientId } = await requireClient();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { data: req } = await supabase.from("survey_requests").select("id, questions, responded_at, declined_at")
    .eq("id", id.data).eq("client_id", clientId).maybeSingle();
  if (!req || req.responded_at || req.declined_at) return { error: "feedback.alreadyDone" };
  const result = validateAnswers(req.questions as unknown as SurveyQuestion[], Object.fromEntries(form));
  if (!result.ok) return { error: "feedback.missing", fieldErrors: Object.fromEntries(result.missing.map((k) => [k, "feedback.required"])) };
  const { error } = await supabase.from("survey_requests").update({ answers: result.answers as Json }).eq("id", req.id);
  if (error) return { error: "errors.generic" };
  revalidatePath("/kunde/feedback");
  redirect(`/kunde/feedback/${req.id}`);
}

export async function declineSurveyAction(form: FormData) {
  const { clientId } = await requireClient();
  const id = uuid.parse(form.get("id"));
  const supabase = await createClient();
  await supabase.from("survey_requests").update({ declined_at: new Date().toISOString() }).eq("id", id).eq("client_id", clientId);
  revalidatePath("/kunde/feedback");
  redirect("/kunde/feedback");
}
