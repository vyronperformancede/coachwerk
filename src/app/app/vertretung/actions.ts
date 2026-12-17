"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { demoBlocked } from "@/server/demo";
import { createClient } from "@/lib/supabase/server";
import { requireFeature } from "@/server/billing";
import { dictionaries } from "@/i18n/dictionaries";
import { createTranslator } from "@/i18n/translate";
import { locales } from "@/i18n/config";
import { formatDate } from "@/i18n/format";
import { addDaysIso, zonedToUtc } from "@/lib/calendar";
import { loadOrgTz } from "@/server/calendar";
import type { ActionState } from "@/lib/action-state";

const KNOWN_ERRORS = ["overlap", "invalid_period", "substitute_lacks_permission", "substitute_absent", "invalid_scope"] as const;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function createSubstitutionAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  const { membership, permissions } = await requireFeature("team");
  const parsed = z.object({
    absent: z.string().uuid(),
    substitute: z.string().uuid(),
    from: isoDate,
    to: isoDate,
    chat: z.boolean(),
    checkins: z.boolean(),
    notify: z.boolean(),
    briefing: z.string().trim().max(2000),
  }).safeParse({
    absent: form.get("absent") ?? membership.memberId,
    substitute: form.get("substitute"),
    from: form.get("from"),
    to: form.get("to"),
    chat: form.get("chat") === "on",
    checkins: form.get("checkins") === "on",
    notify: form.get("notify") === "on",
    briefing: form.get("briefing") ?? "",
  });
  if (!parsed.success) return { error: "errors.validation" };
  const d = parsed.data;
  // Fremde Abwesenheiten nur mit Teamverwaltung (zusätzlich in der RPC geprüft)
  if (d.absent !== membership.memberId && !permissions.has("team.manage")) return { error: "errors.forbidden" };
  if (d.to < d.from) return { error: "substitution.errors.invalid_period" };

  const supabase = await createClient();
  const [tz, { data: members }] = await Promise.all([
    loadOrgTz(membership.organizationId),
    supabase.from("organization_members").select("id, profiles(full_name)").eq("organization_id", membership.organizationId).in("id", [d.absent, d.substitute]),
  ]);
  const startsAt = zonedToUtc(`${d.from}T00:00`, tz);
  const endsAt = zonedToUtc(`${addDaysIso(d.to, 1)}T00:00`, tz);
  if (!startsAt || !endsAt) return { error: "substitution.errors.invalid_period" };
  const name = (id: string) => members?.find((m) => m.id === id)?.profiles?.full_name?.trim() || "";

  // Hinweis an die Kunden in jeder App-Sprache (die Datenbank wählt je Kunde die passende)
  const notice = Object.fromEntries(locales.map((l) => {
    const t = createTranslator(dictionaries[l]);
    // Datumsangaben als Kalendertage (UTC-Mittag vermeidet Verschiebungen durch Zeitzonen)
    return [l, t("substitution.notice", {
      from: formatDate(`${d.from}T12:00:00Z`, l, "UTC"), to: formatDate(`${d.to}T12:00:00Z`, l, "UTC"),
      substitute: name(d.substitute) || t("substitution.substitute"), coach: name(d.absent) || t("substitution.absent"),
    })];
  }));

  const { error } = await supabase.rpc("create_substitution", {
    p_org: membership.organizationId, p_absent_member: d.absent, p_substitute_member: d.substitute,
    p_starts_at: startsAt.toISOString(), p_ends_at: endsAt.toISOString(),
    p_cover_chat: d.chat, p_cover_checkins: d.checkins, p_notify_clients: d.notify,
    p_briefing: d.briefing, p_notice: notice,
  });
  if (error) {
    const known = KNOWN_ERRORS.find((k) => error.message.includes(k));
    return { error: known ? `substitution.errors.${known}` : "errors.generic" };
  }
  revalidatePath("/app/vertretung");
  return { ok: true, message: "substitution.created" };
}

export async function endSubstitutionAction(form: FormData) {
  if (await demoBlocked()) return;
  await requireFeature("team");
  const id = z.string().uuid().parse(form.get("id"));
  const supabase = await createClient();
  await supabase.rpc("end_substitution", { p_id: id });
  revalidatePath("/app/vertretung");
}

export async function saveHandoverAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const demo = await demoBlocked();
  if (demo) return demo;
  await requireFeature("team");
  const parsed = z.object({ id: z.string().uuid(), note: z.string().trim().max(4000) })
    .safeParse({ id: form.get("id"), note: form.get("note") ?? "" });
  if (!parsed.success) return { error: "errors.validation" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_substitution_handover", { p_id: parsed.data.id, p_note: parsed.data.note });
  if (error) return { error: "errors.generic" };
  revalidatePath("/app/vertretung");
  return { ok: true, message: "substitution.handoverSaved" };
}
