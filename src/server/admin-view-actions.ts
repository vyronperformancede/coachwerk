"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { ACTIVE_ORG_COOKIE, requireSuperAdmin } from "@/server/auth";
import { VIEW_AS_ROLES } from "@/lib/admin-ops/view-as";

const schema = z.object({ role: z.enum(VIEW_AS_ROLES), plan: z.string().regex(/^[a-z_]{2,40}$/) });

/** Super-Admin: eigenen Test-Bereich für Rolle + Tarif anlegen/umstellen und dorthin wechseln. */
export async function openAdminViewAction(form: FormData) {
  await requireSuperAdmin();
  const parsed = schema.safeParse({ role: form.get("role"), plan: form.get("plan") });
  if (!parsed.success) redirect("/admin/ansicht?fehler=1");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_view_as", { p_role: parsed.data.role, p_plan: parsed.data.plan });
  if (error || !data) redirect("/admin/ansicht?fehler=1");
  (await cookies()).set(ACTIVE_ORG_COOKIE, data, { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 30 });
  redirect(parsed.data.role === "coach" ? "/app" : "/kunde");
}

/** Admin-Ansicht verlassen: Auswahl löschen, zurück in den Admin-Bereich. */
export async function leaveAdminViewAction() {
  await requireSuperAdmin();
  (await cookies()).delete(ACTIVE_ORG_COOKIE);
  redirect("/admin");
}
