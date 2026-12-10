import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * DSGVO Art. 15/20: Export der eigenen personenbezogenen Daten als JSON.
 * Läuft im Nutzerkontext – RLS liefert ausschließlich eigene Daten.
 */
export async function GET() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse("Unauthorized", { status: 401 });
  const uid = auth.user.id;
  const [profile, memberships, consents, privacy, clientRecords] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
    supabase.from("organization_members").select("organization_id, role, status, created_at").eq("user_id", uid),
    supabase.from("consent_records").select("*").eq("user_id", uid),
    supabase.from("privacy_requests").select("*").eq("user_id", uid),
    supabase.from("clients").select("*").eq("user_id", uid),
  ]);
  const clientIds = (clientRecords.data ?? []).map((c) => c.id);
  const [sharedNotes, tasks] = clientIds.length
    ? await Promise.all([
        supabase.from("client_notes").select("body, created_at").in("client_id", clientIds).eq("visibility", "shared"),
        supabase.from("tasks").select("title, status, due_at, created_at").in("client_id", clientIds).eq("audience", "client"),
      ])
    : [{ data: [] }, { data: [] }];
  const payload = {
    exported_at: new Date().toISOString(),
    account: { id: uid, email: auth.user.email, created_at: auth.user.created_at },
    profile: profile.data, memberships: memberships.data, consents: consents.data, privacy_requests: privacy.data,
    client_records: clientRecords.data, shared_notes: sharedNotes.data, tasks: tasks.data,
    note: "Weitere Module (Training, Ernährung, Check-ins …) werden mit ihrer Implementierung in diesen Export aufgenommen.",
  };
  return new NextResponse(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="coachwerk-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
