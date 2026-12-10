"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/server/auth";

export async function markAllNotificationsReadAction() {
  await requireUser();
  const supabase = await createClient();
  await supabase.rpc("mark_all_notifications_read");
  revalidatePath("/", "layout");
}

/** Als gelesen markieren und zum Ziel weiterleiten (nur relative Pfade aus der DB). */
export async function openNotificationAction(form: FormData) {
  await requireUser();
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id.data).is("read_at", null).select("link");
  const { data: n } = data?.length ? { data: data[0] } : await supabase.from("notifications").select("link").eq("id", id.data).maybeSingle();
  revalidatePath("/", "layout");
  if (n?.link && n.link.startsWith("/") && !n.link.startsWith("//")) redirect(n.link);
}
