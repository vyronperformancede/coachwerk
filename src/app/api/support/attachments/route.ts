import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { storeSupportAttachment } from "@/server/support-files";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Anhang an eine gerade selbst geschriebene Support-Nachricht hochladen (Rechte prüft RLS). */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) return json({ error: "errors.forbidden" }, 403);
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return json({ error: "errors.forbidden" }, 401);
  if (!rateLimit(`support-upload:${auth.user.id}`, 20, 60_000)) return json({ error: "errors.rateLimited" }, 429);
  const form = await request.formData().catch(() => null);
  const parsed = z.object({ ticketId: z.string().uuid(), messageId: z.string().uuid() })
    .safeParse({ ticketId: form?.get("ticketId"), messageId: form?.get("messageId") });
  const file = form?.get("file");
  if (!parsed.success || !(file instanceof File)) return json({ error: "errors.validation" }, 400);
  const r = await storeSupportAttachment(supabase, auth.user.id, parsed.data.ticketId, parsed.data.messageId, file);
  return r.ok ? json({ id: r.id }) : json({ error: r.error }, 400);
}
