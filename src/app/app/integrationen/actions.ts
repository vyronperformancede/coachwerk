"use server";

import { demoBlocked, isDemoSession } from "@/server/demo";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { requireFeature } from "@/server/billing";
import { API_SCOPES, WEBHOOK_EVENTS, generateApiKey, generateWebhookSecret } from "@/lib/api/keys";
import { checkWebhookUrl } from "@/lib/api/ssrf";
import type { ActionState } from "@/lib/action-state";

async function manage() {
  await requireFeature("integrations");
  return requirePermission("organization.manage");
}

const uuid = z.string().uuid();

export async function createApiKeyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership } = await manage();
  const parsed = z.object({
    name: z.string().trim().min(1).max(80),
    mode: z.enum(["live", "test"]),
    scopes: z.array(z.enum(API_SCOPES)).min(1),
    expires: z.enum(["0", "30", "90", "365"]),
    rate: z.coerce.number().int().min(10).max(600),
  }).safeParse({ name: form.get("name"), mode: form.get("mode"), scopes: form.getAll("scopes"), expires: form.get("expires") ?? "0", rate: form.get("rate") ?? "120" });
  if (!parsed.success) return { error: parsed.error.issues.some((i) => i.path[0] === "scopes") ? "integrations.errors.scopes" : "errors.validation" };
  const { key, prefix, hash } = generateApiKey(parsed.data.mode);
  const days = Number(parsed.data.expires);
  const { error } = await (await createClient()).from("api_keys").insert({
    organization_id: membership.organizationId, name: parsed.data.name, prefix, key_hash: hash, mode: parsed.data.mode, scopes: parsed.data.scopes,
    rate_limit_per_min: parsed.data.rate, expires_at: days ? new Date(Date.now() + days * 86_400_000).toISOString() : null,
  });
  if (error) return { error: error.message.includes("plan_feature") ? "integrations.errors.plan" : "errors.generic" };
  revalidatePath("/app/integrationen");
  // Der Klartext-Schlüssel wird nur dieses eine Mal zurückgegeben und nirgends gespeichert.
  return { ok: true, message: "integrations.keys.created", data: { secret: key } };
}

export async function revokeApiKeyAction(form: FormData) {
  await manage();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  await (await createClient()).from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id.data).is("revoked_at", null);
  revalidatePath("/app/integrationen");
}

function readEvents(form: FormData) {
  return z.array(z.enum(WEBHOOK_EVENTS)).min(1).safeParse(form.getAll("events"));
}

export async function createWebhookAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership } = await manage();
  const url = String(form.get("url") ?? "").trim();
  const urlError = checkWebhookUrl(url);
  if (urlError) return { error: `integrations.errors.url_${urlError}` };
  const events = readEvents(form);
  if (!events.success) return { error: "integrations.errors.events" };
  const mode = z.enum(["live", "test"]).safeParse(form.get("mode"));
  const description = z.string().trim().max(200).safeParse(form.get("description") ?? "");
  if (!mode.success || !description.success) return { error: "errors.validation" };
  const id = crypto.randomUUID();
  const { error } = await (await createClient()).from("webhook_endpoints").insert({
    id, organization_id: membership.organizationId, url, description: description.data || null, events: events.data, mode: mode.data, secret: generateWebhookSecret(),
  });
  if (error) return { error: error.message.includes("too_many") ? "integrations.errors.tooMany" : error.message.includes("plan_feature") ? "integrations.errors.plan" : "errors.generic" };
  revalidatePath("/app/integrationen");
  redirect(`/app/integrationen/webhooks/${id}?neu=1`);
}

export async function updateWebhookAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  await manage();
  const id = uuid.safeParse(form.get("id"));
  const url = String(form.get("url") ?? "").trim();
  const urlError = checkWebhookUrl(url);
  if (urlError) return { error: `integrations.errors.url_${urlError}` };
  const events = readEvents(form);
  if (!id.success || !events.success) return { error: "integrations.errors.events" };
  const description = z.string().trim().max(200).safeParse(form.get("description") ?? "");
  if (!description.success) return { error: "errors.validation" };
  const { data, error } = await (await createClient()).from("webhook_endpoints")
    .update({ url, events: events.data, description: description.data || null, enabled: form.get("enabled") === "on" }).eq("id", id.data).select("id");
  if (error || !data?.length) return { error: "errors.generic" };
  revalidatePath(`/app/integrationen/webhooks/${id.data}`);
  return { ok: true, message: "common.savedSuccess" };
}

export async function sendWebhookTestAction(form: FormData) {
  if (await isDemoSession()) return;
  await manage();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  await (await createClient()).rpc("send_webhook_test", { p_endpoint: id.data });
  revalidatePath(`/app/integrationen/webhooks/${id.data}`);
  redirect(`/app/integrationen/webhooks/${id.data}?test=1`);
}

export async function deleteWebhookAction(form: FormData) {
  await manage();
  const id = uuid.safeParse(form.get("id"));
  if (!id.success) return;
  await (await createClient()).from("webhook_endpoints").delete().eq("id", id.data);
  revalidatePath("/app/integrationen");
  redirect("/app/integrationen");
}
