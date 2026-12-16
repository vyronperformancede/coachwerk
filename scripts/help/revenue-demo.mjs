// Beispieldaten fürs Umsatz-Cockpit (Hilfe-Screenshots, Funktionsvideos): fiktive Pakete, Verträge und
// 12 Monate Zahlungsverlauf in der Demo-Organisation. Nur lokal, wiederholbar (feste IDs, alte Beispieldaten werden ersetzt).

// Einzeln einfügen: Mehrzeilen-Inserts setzen fehlende Spalten auf NULL statt auf den Standardwert
const insertEach = async (sb, table, rows, what) => { for (const r of rows) must(await sb.from(table).insert(r), what); };
const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const TZ = "Europe/Berlin";
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const addMonths = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  const f = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 0)).getUTCDate();
  f.setUTCDate(Math.min(d, last));
  return f.toISOString().slice(0, 10);
};
const id = (n) => `5e7e0000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const PKG = { basis: id(1), premium: id(2), elite: id(3) };
const EXTRA = [
  { id: id(11), first_name: "Anna", last_name: "Berger", months: 9 },
  { id: id(12), first_name: "Markus", last_name: "Weber", months: 11 },
  { id: id(13), first_name: "Sophie", last_name: "Wagner", months: 5 },
  { id: id(14), first_name: "David", last_name: "Klein", months: 7 },
  { id: id(15), first_name: "Julia", last_name: "Hoffmann", months: 0 },
  { id: id(16), first_name: "Elif", last_name: "Yilmaz", months: 1 },
  { id: id(17), first_name: "Paul", last_name: "Richter", months: 12 },
];

export async function seedRevenue(sb, { org }) {
  const t = today();
  const owner = must(await sb.from("organization_members").select("id, user_id").eq("organization_id", org).eq("role", "owner").limit(1).single(), "Inhaber");
  const lena = must(await sb.from("clients").select("id").eq("organization_id", org).eq("first_name", "Lena").single(), "Lena");
  const tom = must(await sb.from("clients").select("id").eq("organization_id", org).eq("first_name", "Tom").single(), "Tom");

  // Aufräumen (Zahlungen vor Verträgen wegen Rechnungs-Sperren: nur Beispieldaten ohne Rechnung)
  const ids = [lena.id, tom.id, ...EXTRA.map((c) => c.id)];
  await sb.from("coaching_payments").delete().in("client_id", ids).is("invoice_number", null).neq("description", "Coaching");
  await sb.from("coaching_contracts").delete().in("client_id", ids);
  await sb.from("coaching_packages").delete().in("id", Object.values(PKG));
  await sb.from("clients").delete().in("id", EXTRA.map((c) => c.id));

  await insertEach(sb, "coaching_packages", [
    { id: PKG.basis, organization_id: org, name: "Basis", billing: "monthly", price_cents: 9900, notice_days: 30 },
    { id: PKG.premium, organization_id: org, name: "Premium", billing: "monthly", price_cents: 14900, notice_days: 30, min_term_months: 3 },
    { id: PKG.elite, organization_id: org, name: "Elite", billing: "quarterly", price_cents: 49900, notice_days: 30 },
  ], "Pakete");

  const since = (months) => addMonths(t, -months).slice(0, 8) + "05";
  must(await sb.from("clients").insert(EXTRA.map((c) => ({
    id: c.id, organization_id: org, first_name: c.first_name, last_name: c.last_name, status: c.months ? "active" : "onboarding", is_demo: true,
    coaching_start: since(c.months), created_at: `${since(c.months)}T09:00:00Z`,
  }))), "Kunden");
  must(await sb.from("coach_client_assignments").insert(EXTRA.map((c) => ({ organization_id: org, client_id: c.id, member_id: owner.id }))), "Zuordnung");
  await sb.from("clients").update({ last_activity_at: new Date(Date.now() - 0.3 * DAY).toISOString() }).in("id", EXTRA.map((c) => c.id));

  const base = { organization_id: org, status: "active", notice_days: 30, currency: "EUR", created_by: owner.user_id };
  const contracts = [
    // Lena: Basis seit 2 Monaten, engagiert → Upgrade auf Premium
    { ...base, id: id(101), client_id: lena.id, package_id: PKG.basis, title: "Basis", billing: "monthly", price_cents: 9900, start_date: addMonths(t, -2).slice(0, 8) + "01" },
    // Tom: Premium, hohes Abbruchrisiko (Abbruch-Radar)
    { ...base, id: id(102), client_id: tom.id, package_id: PKG.premium, title: "Premium", billing: "monthly", price_cents: 14900, start_date: addDays(since(1), -10) },
    // Anna: Premium seit 9 Monaten → Upgrade auf Elite
    { ...base, id: id(103), client_id: EXTRA[0].id, package_id: PKG.premium, title: "Premium", billing: "monthly", price_cents: 14900, start_date: since(9), min_term_end: addMonths(since(9), 3) },
    // Markus: Elite quartalsweise, Verlängerung um 12 Monate
    { ...base, id: id(104), client_id: EXTRA[1].id, package_id: PKG.elite, title: "Elite", billing: "quarterly", price_cents: 49900, start_date: since(11), end_date: addMonths(since(11), 12), auto_renew: true, renewal_months: 12 },
    // Sophie: feste Laufzeit 6 Monate, endet bald → Verlängerung anbieten
    { ...base, id: id(105), client_id: EXTRA[2].id, package_id: PKG.basis, title: "Basis 6 Monate", billing: "monthly", price_cents: 9900, start_date: since(5), end_date: addDays(addMonths(since(5), 6), -1) },
    // David: gekündigt zum nächsten Monat
    { ...base, id: id(106), client_id: EXTRA[3].id, package_id: PKG.premium, title: "Premium", billing: "monthly", price_cents: 14900, start_date: since(7), status: "cancelled", cancelled_at: new Date(Date.now() - 5 * DAY).toISOString(), cancel_effective_date: addDays(t, 26) },
    // Julia: Angebot seit 6 Tagen offen
    { ...base, id: id(107), client_id: EXTRA[4].id, package_id: PKG.premium, title: "Premium", billing: "monthly", price_cents: 14900, start_date: addDays(t, 5), status: "pending", sent_at: new Date(Date.now() - 6 * DAY).toISOString() },
    // Paul: Premium seit einem Jahr, Mindestlaufzeit bis Mitte nächsten Jahres
    { ...base, id: id(108), client_id: EXTRA[6].id, package_id: PKG.premium, title: "Premium", billing: "monthly", price_cents: 14900, start_date: since(12), min_term_end: addMonths(since(12), 18) },
  ];
  await insertEach(sb, "coaching_contracts", contracts, "Verträge");

  // Bezahlte Raten bis heute (zum Abbuchungstag), dazu Einzelzahlungen
  const pays = [];
  const add = (c, date, amount, description) => pays.push({
    organization_id: org, client_id: c, contract_id: null, description, amount_cents: amount, currency: "EUR", due_date: date,
    status: "paid", method: "bank_transfer", paid_at: `${date}T10:00:00Z`, created_by: owner.user_id,
  });
  for (const c of contracts) {
    if (c.status === "pending") continue;
    const step = c.billing === "quarterly" ? 3 : 1;
    for (let k = 0; k < 40; k++) {
      const d = addMonths(c.start_date, k * step);
      if (d > t) break;
      add(c.client_id, d, c.price_cents, c.title);
      pays.at(-1).contract_id = c.id;
    }
  }
  // Ehemalige Kundinnen und Einzelleistungen für einen realistischen Verlauf
  for (let m = 12; m >= 2; m--) add(EXTRA[5].id, addMonths(t, -m).slice(0, 8) + "12", 14900, "Premium");
  add(EXTRA[5].id, addMonths(t, -4).slice(0, 8) + "20", 7900, "Ernährungsplan");
  add(EXTRA[0].id, addMonths(t, -6).slice(0, 8) + "08", 12000, "Workshop");
  must(await sb.from("coaching_payments").insert(pays), "Zahlungen");
  // Offene Einzelzahlung im nächsten Monat (Elif ohne Vertrag)
  must(await sb.from("coaching_payments").insert({
    organization_id: org, client_id: EXTRA[5].id, description: "Ernährungsplan", amount_cents: 7900, currency: "EUR",
    due_date: addMonths(t, 1).slice(0, 8) + "10", status: "open", created_by: owner.user_id,
  }), "Offene Zahlung");
  return { contracts: contracts.length, payments: pays.length + 1 };
}

// Direkt ausführbar: node scripts/help/revenue-demo.mjs
if (import.meta.url === `file://${process.argv[1]}`) {
  const { createClient } = await import("@supabase/supabase-js");
  const { readFileSync } = await import("node:fs");
  const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
  const cfg = JSON.parse(readFileSync(".help-shots.json", "utf8"));
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  console.log(await seedRevenue(sb, { org: cfg.demoOrg }));
}
