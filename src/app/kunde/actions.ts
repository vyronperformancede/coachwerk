"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth";

/** Kunde hakt eigene Aufgabe ab (RLS + Trigger erlauben nur Statusänderung). */
export async function toggleOwnTaskAction(form: FormData) {
  await requireUser();
  const id = z.string().uuid().parse(form.get("id"));
  const done = form.get("done") === "1";
  const supabase = await createClient();
  await supabase.from("tasks").update({ status: done ? "done" : "open", completed_at: done ? new Date().toISOString() : null }).eq("id", id);
  revalidatePath("/kunde");
  revalidatePath("/kunde/aufgaben");
}
