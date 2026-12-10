import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { exportAccountData, exportClientData, jsonDownload } from "@/server/privacy";
import { rateLimit } from "@/lib/rate-limit";

/**
 * DSGVO Art. 15/20: Export der eigenen personenbezogenen Daten als JSON.
 * Läuft im Nutzerkontext – RLS liefert ausschließlich eigene bzw. für den Kunden freigegebene Daten.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Unauthorized", { status: 401 });
  if (!rateLimit(`export:${auth.user.id}`, 5, 10 * 60_000)) return new NextResponse("Too Many Requests", { status: 429 });
  const account = await exportAccountData(supabase, auth.user.id);
  const clientIds = (account.client_records as { id: string }[]).map((c) => c.id);
  const coaching = await exportClientData(supabase, clientIds, { includeInternalNotes: false });
  return jsonDownload({
    exported_at: new Date().toISOString(),
    account: { id: auth.user.id, email: auth.user.email, created_at: auth.user.created_at },
    ...account,
    coaching,
    note: "Dateien (Fotos, Anhänge) sind über ihre ID unter /api/files/<id> abrufbar, solange du angemeldet bist.",
  }, "export");
}
