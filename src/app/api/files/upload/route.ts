import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getPermissions } from "@/server/auth";
import { storeClientFile, type FilePurpose } from "@/server/files";
import { rateLimit } from "@/lib/rate-limit";
import type { FileKind } from "@/lib/files/sniff";

/** Welche Rolle welchen Zweck mit welchen Dateiarten hochladen darf. */
const RULES: Record<string, { who: "client" | "staff" | "member"; permission?: string; allow: FileKind[] }> = {
  checkin_image: { who: "client", allow: ["image"] },
  progress_photo: { who: "client", allow: ["image"] },
  checkin_file: { who: "client", allow: ["image", "pdf"] },
  checkin_feedback_audio: { who: "staff", permission: "checkins.manage", allow: ["audio"] },
  checkin_feedback_video: { who: "staff", permission: "checkins.manage", allow: ["video"] },
  // Chat-Anhänge: Mitgliedschaft/Schreibrecht in der Unterhaltung prüft RLS (files_insert → can_post_message)
  message_image: { who: "member", allow: ["image"] },
  message_file: { who: "member", allow: ["pdf", "image"] },
  message_audio: { who: "member", allow: ["audio"] },
  message_video: { who: "member", allow: ["video"] },
};
const PURPOSE: Record<string, FilePurpose> = {
  checkin_image: "checkin", progress_photo: "progress_photo", checkin_file: "checkin", checkin_feedback_audio: "checkin_feedback", checkin_feedback_video: "checkin_feedback",
  message_image: "message", message_file: "message", message_audio: "message", message_video: "message",
};

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  // CSRF-Schutz: nur Same-Origin-Anfragen
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return json({ error: "errors.forbidden" }, 403);

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "errors.forbidden" }, 401);
  if (!rateLimit(`upload:${auth.user.id}`, 30, 60_000)) return json({ error: "errors.rateLimited" }, 429);

  const form = await request.formData().catch(() => null);
  if (!form) return json({ error: "errors.validation" }, 400);
  const parsed = z.object({ scope: z.enum(Object.keys(RULES) as [string, ...string[]]), clientId: z.string().uuid().optional(), conversationId: z.string().uuid().optional() })
    .safeParse({ scope: form.get("scope"), clientId: form.get("clientId") ?? undefined, conversationId: form.get("conversationId") ?? undefined });
  const file = form.get("file");
  if (!parsed.success || !(file instanceof File)) return json({ error: "errors.validation" }, 400);
  const rule = RULES[parsed.data.scope];

  if (rule.who === "member") {
    const { data: conv } = await supabase.from("conversations").select("id, organization_id").eq("id", parsed.data.conversationId ?? "").maybeSingle();
    if (!conv) return json({ error: "errors.forbidden" }, 403);
    const result = await storeClientFile({
      supabase, userId: auth.user.id, organizationId: conv.organization_id, conversationId: conv.id,
      purpose: "message", file, allow: rule.allow,
    });
    return result.ok ? json({ id: result.id, mime: result.mime }) : json({ error: result.error }, 400);
  }

  const membership = await getActiveMembership(rule.who);
  if (!membership) return json({ error: "errors.forbidden" }, 403);
  let clientId: string | undefined;
  if (rule.who === "client") {
    const { data: me } = await supabase.from("clients").select("id").eq("organization_id", membership.organizationId).eq("user_id", auth.user.id).maybeSingle();
    clientId = me?.id;
  } else {
    if (rule.permission && !(await getPermissions(membership.organizationId)).has(rule.permission)) return json({ error: "errors.forbidden" }, 403);
    // Zugriff auf den Kunden prüft RLS (Sichtbarkeit der Kundenakte)
    const { data: c } = await supabase.from("clients").select("id").eq("id", parsed.data.clientId ?? "").eq("organization_id", membership.organizationId).maybeSingle();
    clientId = c?.id;
  }
  if (!clientId) return json({ error: "errors.forbidden" }, 403);

  const result = await storeClientFile({
    supabase, userId: auth.user.id, organizationId: membership.organizationId, clientId,
    purpose: PURPOSE[parsed.data.scope], file, allow: rule.allow,
  });
  return result.ok ? json({ id: result.id, mime: result.mime }) : json({ error: result.error }, 400);
}
