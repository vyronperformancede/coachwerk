import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

describe("Sicherheitshärtung (Phase 31)", () => {
  it("anon kann interne RPCs nicht ausführen", async () => {
    const a = anon();
    const id = randomUUID();
    const calls = [
      a.rpc("request_checkin", { p_client: id, p_template: id, p_due: "2026-01-01" }),
      a.rpc("save_checkin_template", { p_org: id, p_template: null, p_name: "x", p_description: "", p_questions: [] }),
      a.rpc("submit_checkin", { p_checkin: id, p_answers: {}, p_note: "", p_call_requested: false, p_final: false }),
      a.rpc("sync_due_checkins", { p_client: id }),
      a.rpc("delete_client", { p_client: id }),
      a.rpc("audit_client_export", { p_client: id }),
      a.rpc("run_retention"),
      a.rpc("claim_stale_pending_files", { p_limit: 1 }),
    ];
    for (const r of await Promise.all(calls)) expect(r.error?.code).toBe("42501");
  });

  it("anon kann die Funktionen der Erweiterung nicht ausführen (kein EXECUTE für PUBLIC)", async () => {
    const a = anon();
    const id = randomUUID();
    const calls = [
      a.rpc("book_class", { p_class: id }),
      a.rpc("class_spots", { p_classes: [id] }),
      a.rpc("studio_stats", { p_org: id, p_days: 30 }),
      a.rpc("course_outline", { p_course: id }),
      a.rpc("enroll_free_course", { p_course: id }),
      a.rpc("delete_cycle_data"),
      a.rpc("health_share_candidates", { p_client: id }),
      a.rpc("checkout_price", { p_org: id, p_plan: "starter", p_interval: "month" }),
    ];
    for (const r of await Promise.all(calls)) expect(r.error?.code).toBe("42501");
  });

  it("anon liest keine Mandanten- oder Personendaten", async () => {
    const a = anon();
    for (const t of ["profiles", "organizations", "organization_members", "clients", "client_notes", "files", "messages", "consent_records", "privacy_requests", "audit_logs", "coaching_payments", "body_measurements", "checkins"]) {
      const { data } = await a.from(t).select("*").limit(1);
      expect(data ?? [], t).toEqual([]);
    }
  });
});
