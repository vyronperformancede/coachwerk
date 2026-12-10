import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { MEASURE_METRICS, validateRow, type ImportEntity, type RowResult } from "@/lib/import";

export interface ImportJob {
  id: string; organization_id: string; entity: ImportEntity; headers: string[]; rows: string[][]; mapping: Record<string, number | null>; skip_duplicates: boolean;
}
export interface Analysis {
  results: RowResult[];
  /** Zeilennummern, die bereits vorhandenen Datensätzen (oder früheren Zeilen der Datei) entsprechen */
  duplicates: Map<number, string>;
  /** Messwerte: Zeile → Kunden-ID */
  clientOf: Map<number, string>;
  valid: number; invalid: number;
}

const key = (s: unknown) => String(s ?? "").trim().toLowerCase();

/** Prüft alle Zeilen, ermittelt Dubletten (Datei und Datenbank) und löst Kunden für Messwerte auf. */
export async function analyzeImport(supabase: SupabaseClient<Database>, job: ImportJob): Promise<Analysis> {
  const results = job.rows.map((cells, i) => validateRow(job.entity, job.mapping, cells, i + 2));
  const duplicates = new Map<number, string>();
  const clientOf = new Map<number, string>();
  const ok = results.filter((r) => r.values);

  if (job.entity === "clients") {
    const { data: existing } = await supabase.from("clients").select("email, first_name, last_name").eq("organization_id", job.organization_id).limit(10000);
    const emails = new Set((existing ?? []).map((c) => key(c.email)).filter(Boolean));
    const names = new Set((existing ?? []).map((c) => key(`${c.first_name} ${c.last_name ?? ""}`)));
    const seenE = new Set<string>(), seenN = new Set<string>();
    for (const r of ok) {
      const e = key(r.values!.email), n = key(`${r.values!.first_name} ${r.values!.last_name ?? ""}`);
      if (e && (emails.has(e) || seenE.has(e))) duplicates.set(r.row, "email");
      else if (!e && (names.has(n) || seenN.has(n))) duplicates.set(r.row, "name");
      if (e) seenE.add(e);
      seenN.add(n);
    }
  }
  if (job.entity === "exercises") {
    const { data: existing } = await supabase.from("exercises").select("name_de").eq("organization_id", job.organization_id).is("archived_at", null).limit(10000);
    const names = new Set((existing ?? []).map((e) => key(e.name_de)));
    const seen = new Set<string>();
    for (const r of ok) {
      const n = key(r.values!.name);
      if (names.has(n) || seen.has(n)) duplicates.set(r.row, "name");
      seen.add(n);
    }
  }
  if (job.entity === "measurements") {
    const { data: clients } = await supabase.from("clients").select("id, email, first_name, last_name").eq("organization_id", job.organization_id).limit(10000);
    const byEmail = new Map<string, string[]>(), byName = new Map<string, string[]>();
    for (const c of clients ?? []) {
      if (c.email) byEmail.set(key(c.email), [...(byEmail.get(key(c.email)) ?? []), c.id]);
      const n = key(`${c.first_name} ${c.last_name ?? ""}`);
      byName.set(n, [...(byName.get(n) ?? []), c.id]);
    }
    for (const r of ok) {
      const ids = r.values!.client_email ? byEmail.get(key(r.values!.client_email)) : byName.get(key(r.values!.client_name));
      if (!ids?.length) { r.errors.push("client:notFound"); r.values = null; continue; }
      if (ids.length > 1) { r.errors.push("client:ambiguous"); r.values = null; continue; }
      clientOf.set(r.row, ids[0]);
    }
    const clientIds = [...new Set(clientOf.values())];
    if (clientIds.length) {
      const { data: have } = await supabase.from("body_measurements").select("client_id, measured_on, metric_key").in("client_id", clientIds).limit(50000);
      const existing = new Set((have ?? []).map((m) => `${m.client_id}|${m.measured_on}|${m.metric_key}`));
      const seen = new Set<string>();
      for (const r of results.filter((x) => x.values)) {
        const c = clientOf.get(r.row)!;
        const keys = MEASURE_METRICS.filter((m) => r.values![m] !== undefined).map((m) => `${c}|${r.values!.date}|${m}`);
        if (keys.some((k) => existing.has(k) || seen.has(k))) duplicates.set(r.row, "measurement");
        keys.forEach((k) => seen.add(k));
      }
    }
  }
  const valid = results.filter((r) => r.values).length;
  return { results, duplicates, clientOf, valid, invalid: results.length - valid };
}
