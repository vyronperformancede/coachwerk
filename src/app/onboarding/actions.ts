"use server";

import { demoBlocked } from "@/server/demo";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { orgSchema } from "@/lib/validation/auth";
import { requireUser } from "@/server/auth";
import type { ActionState } from "@/lib/action-state";

export async function createOrganizationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  await requireUser();
  const raw = {
    name: form.get("name"),
    slug: form.get("slug"),
    focus: form.getAll("focus"),
    timezone: form.get("timezone"),
    locale: form.get("locale"),
  };
  const parsed = orgSchema.safeParse(raw);
  const data = { name: String(raw.name ?? ""), slug: String(raw.slug ?? "") };
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) {
      const f = String(i.path[0]);
      fieldErrors[f] = f === "slug" ? "errors.slugInvalid" : f === "name" ? "errors.nameRequired" : "errors.validation";
    }
    return { error: "errors.validation", fieldErrors, data };
  }
  const supabase = await createClient();
  const { data: orgId, error } = await supabase.rpc("create_organization", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_focus: parsed.data.focus,
    p_timezone: parsed.data.timezone,
    p_locale: parsed.data.locale,
  });
  if (error) {
    if (error.code === "23505") return { fieldErrors: { slug: "errors.slugTaken" }, error: "errors.validation", data };
    return { error: "errors.generic", data };
  }
  (await cookies()).set("cw_org", orgId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  redirect("/app");
}
