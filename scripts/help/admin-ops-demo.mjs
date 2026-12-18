// Beispieldaten für Admin-Betrieb (Coach-Gesundheit, Funktions-Pfade, Steuer-Export, Status-Verlauf):
// vier fiktive Coach-Organisationen mit unterschiedlicher Lage. Nur lokal, wiederholbar.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { findUser } from "./together-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();

// [Kennung, Name, aktive Kunden, verlorene Kunden, offene Check-ins (über 3 Tage), Training früh, bezahlt, Zahlungsproblem]
const COACHES = [
  ["nordlicht", "Studio Nordlicht", 9, 0, 0, true, true, false],
  ["deniz", "Coach Deniz Aydin", 5, 4, 3, true, false, false],
  ["mara", "Fit mit Mara", 3, 5, 5, false, false, true],
  ["kraftwerk", "Kraftwerk Coaching", 6, 1, 1, false, false, false],
];

async function coachOrg(sb, { url, anon, password, domain }, label, name) {
  const email = `coach-${label}@${domain}`;
  let u = await findUser(sb, email);
  if (!u) u = must(await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } }), `Konto ${label}`).user;
  else must(await sb.auth.admin.updateUserById(u.id, { password }), `Passwort ${label}`);
  const c = createClient(url, anon, opts);
  must(await c.auth.signInWithPassword({ email, password }), `Anmeldung ${label}`);
  let org = (await sb.from("organizations").select("id").eq("created_by", u.id).eq("kind", "coach").maybeSingle()).data?.id;
  if (!org) org = must(await c.rpc("create_organization", { p_name: name, p_slug: `help-${label}-${randomUUID().slice(0, 4)}` }), `Organisation ${label}`);
  return { userId: u.id, org };
}

export async function seedAdminOps(sb, ctx) {
  for (const [label, name, active, lost, stale, early, paid, payProblem] of COACHES) {
    const { userId, org } = await coachOrg(sb, ctx, label, name);
    const created = ago(40);
    await sb.from("organizations").update({ created_at: created }).eq("id", org);
    await sb.from("clients").delete().eq("organization_id", org);
    await sb.from("billing_invoices").delete().eq("organization_id", org);
    const names = ["Anna", "Ben", "Cem", "Dana", "Elif", "Finn", "Gül", "Hannes", "Ida", "Jonas", "Kaya", "Lars", "Mira", "Nils"];
    const clients = [];
    for (let i = 0; i < active + lost; i++) {
      const id = randomUUID();
      clients.push(id);
      must(await sb.from("clients").insert({ id, organization_id: org, first_name: names[i % names.length], status: i < active ? "active" : "cancelled", created_at: ago(35) }), "Kunde");
    }
    for (let i = 0; i < stale; i++) {
      must(await sb.from("checkins").insert({
        organization_id: org, client_id: clients[i % active], title: "Wochen-Check-in", questions: [{ id: "q1", type: "text", label: "Wie lief die Woche?" }],
        due_date: ago(6 + i).slice(0, 10), status: "submitted", submitted_at: ago(5 + i), created_at: ago(7 + i),
      }), "Check-in");
    }
    if (early) {
      for (let i = 0; i < 3; i++) {
        must(await sb.from("workout_sessions").insert({ id: randomUUID(), organization_id: org, client_id: clients[i], title: "Ganzkörper", status: "completed", started_at: ago(37 - i), created_at: ago(37 - i) }), "Training");
      }
    }
    for (let i = 0; i < Math.min(active, 4) && label !== "mara"; i++) {
      must(await sb.from("workout_sessions").insert({ id: randomUUID(), organization_id: org, client_id: clients[i], title: "Oberkörper", status: "completed", started_at: ago(2 + i), created_at: ago(2 + i) }), "Training aktuell");
    }
    if (paid) {
      must(await sb.from("billing_invoices").insert({
        organization_id: org, stripe_invoice_id: `in_helpdemo${label}`, number: `A1-2026-${label.slice(0, 3).toUpperCase()}`, status: "paid",
        amount_due: 4900, amount_paid: 4900, created_at: ago(12), period_start: ago(12), period_end: ago(-18),
      }), "Rechnung");
    }
    await sb.from("subscriptions").update({ status: payProblem ? "past_due" : paid ? "active" : "trialing" }).eq("organization_id", org);
    void userId;
  }
  // Störungsverlauf für System und Statusseite
  await sb.from("system_incidents").delete().not("id", "is", null);
  const at = (d, min) => ({ started_at: ago(d), last_seen_at: new Date(Date.now() - d * DAY + min * 60000).toISOString(), resolved_at: new Date(Date.now() - d * DAY + min * 60000).toISOString() });
  must(await sb.from("system_incidents").insert({ check_key: "database", severity: "degraded", is_public: true, ...at(12, 25) }), "Störung 1");
  must(await sb.from("system_incidents").insert({ check_key: "auth", severity: "down", is_public: true, ...at(41, 8) }), "Störung 2");
  must(await sb.from("system_incidents").insert({ check_key: "emails", severity: "degraded", is_public: false, detail: { failed: 6, stuck: 0 }, ...at(3, 40) }), "Störung 3");
}
