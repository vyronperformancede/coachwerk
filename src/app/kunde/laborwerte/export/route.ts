import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // CSV-Injection verhindern und Trennzeichen maskieren
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Datenexport der eigenen Laborwerte (CSV, Semikolon-getrennt). */
export async function GET() {
  const membership = await getActiveMembership("client");
  if (!membership || !(await loadOrgFeatures(membership.organizationId)).has("lab_values")) return new NextResponse(null, { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: me } = await supabase.from("clients").select("id").eq("organization_id", membership.organizationId).eq("user_id", user!.id).maybeSingle();
  if (!me) return new NextResponse(null, { status: 404 });
  const { data } = await supabase.from("lab_results").select("measured_on, marker, value, value_text, unit, ref_low, ref_high, ref_text, lab_name, source, notes")
    .eq("client_id", me.id).order("marker").order("measured_on");
  const header = ["Datum", "Messwert", "Wert", "Wert (Text)", "Einheit", "Referenz von", "Referenz bis", "Referenz (Text)", "Labor", "Quelle", "Notizen"];
  const rows = (data ?? []).map((r) => [r.measured_on, r.marker, r.value, r.value_text, r.unit, r.ref_low, r.ref_high, r.ref_text, r.lab_name, r.source, r.notes].map(cell).join(";"));
  return new NextResponse("﻿" + [header.join(";"), ...rows].join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="laborwerte.csv"', "Cache-Control": "no-store" },
  });
}
