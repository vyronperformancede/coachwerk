import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";

// A/B-Test der Startseite: zählt Aufrufe und Klicks je Variante. Keine Cookies, keine gespeicherten Personen- oder Gerätedaten.
const schema = z.object({ key: z.string().regex(/^[a-z0-9_]{2,40}$/), variant: z.enum(["a", "b"]), event: z.enum(["view", "click"]) });

export async function POST(req: Request) {
  // Grobe Missbrauchsbremse pro Verbindung (nur im Speicher, wird nicht protokolliert)
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`ab:${ip}`, 30, 60_000)) return new Response(null, { status: 429 });
  let body: unknown;
  try { body = JSON.parse(await req.text()); } catch { return new Response(null, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return new Response(null, { status: 400 });
  const supabase = await createClient();
  await supabase.rpc("ab_track", { p_key: parsed.data.key, p_variant: parsed.data.variant, p_event: parsed.data.event });
  return new Response(null, { status: 204 });
}
