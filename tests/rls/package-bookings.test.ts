import { beforeAll, describe, expect, it } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { admin, createUser, slug, type TestUser } from "./helpers";

/** „Jetzt buchen“ auf der Coach-Website: Sichtbarkeit, Freischaltung, Buchung, automatische Anlage nach Zahlung. */
let owner: TestUser, coach: TestUser, client: TestUser, outsider: TestUser;
let org: string, orgSlug: string, pkg: string, pkgNoPrice: string;
const anon = () => createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
const RUN = randomUUID().replace(/-/g, "").slice(0, 10);
const hex = () => createHash("sha256").update(randomUUID()).digest("hex");

const start = (email: string, over: Record<string, unknown> = {}) => admin().rpc("start_package_booking", {
  p_slug: orgSlug, p_package: pkg, p_first_name: "Mia", p_last_name: "Muster", p_email: email, p_phone: "", p_locale: "de",
  p_privacy: true, p_terms: true, p_adult: true, p_early_start: true, p_contract_body: "Vertrag Mia", p_secret_hash: hex(), ...over,
});

beforeAll(async () => {
  [owner, coach, client, outsider] = await Promise.all(["pb-owner", "pb-coach", "pb-client", "pb-out"].map(createUser));
  orgSlug = slug("pb");
  org = (await owner.client.rpc("create_organization", { p_name: "PB Coaching", p_slug: orgSlug })).data as string;
  await outsider.client.rpc("create_organization", { p_name: "PB X", p_slug: slug("pbx") });
  await admin().from("organization_members").insert([
    { organization_id: org, user_id: coach.id, role: "coach" },
    { organization_id: org, user_id: client.id, role: "client" },
  ]);
  pkg = randomUUID(); pkgNoPrice = randomUUID();
  const ins = await admin().from("coaching_packages").insert([
    { id: pkg, organization_id: org, name: "Online-Coaching", price_cents: 14900, billing: "monthly", duration_months: 3, min_term_months: 3, services: ["Trainingsplan"] },
    { id: pkgNoPrice, organization_id: org, name: "Individuell", price_cents: null, billing: "monthly", duration_months: null, min_term_months: 0, services: [] },
  ]);
  if (ins.error) throw new Error(JSON.stringify(ins.error));
  const site = await admin().from("coach_sites").insert({ organization_id: org, headline: "Kraft", package_ids: [pkg, pkgNoPrice], imprint: "Max Muster\nStraße 1", published: true });
  if (site.error) throw new Error(JSON.stringify(site.error));
});

describe("Online-Buchung von Paketen", () => {
  it("nur Pakete mit festem Preis können online buchbar sein; nur das Team mit Vertragsrecht schaltet es", async () => {
    expect((await owner.client.from("coaching_packages").update({ online_booking: true }).eq("id", pkgNoPrice)).error?.message).toContain("online_booking_price");
    expect((await client.client.from("coaching_packages").update({ online_booking: true }).eq("id", pkg).select("id")).data ?? []).toEqual([]);
    expect((await owner.client.from("coaching_packages").update({ online_booking: true }).eq("id", pkg)).error).toBeNull();
  });

  it("„buchbar“ erst mit Zahlungsfunktion im Tarif und freigeschaltetem Stripe-Konto des Coaches", async () => {
    const bookable = async () => ((await anon().rpc("public_coach_site", { p_slug: orgSlug })).data as { packages: { id: string; bookable: boolean }[] })
      .packages.find((p) => p.id === pkg)!.bookable;
    expect(await bookable()).toBe(false);
    expect((await start("mia@example.com")).error?.message).toContain("not_bookable");
    await admin().from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: ["payments"] });
    await admin().from("payment_accounts").insert({ organization_id: org, stripe_account_id: `acct_PB${randomUUID().slice(0, 8)}`, charges_enabled: false });
    expect(await bookable()).toBe(false);
    await admin().from("payment_accounts").update({ charges_enabled: true }).eq("organization_id", org);
    expect(await bookable()).toBe(true);
    // ohne sichtbare Preise nicht buchbar
    await admin().from("coach_sites").update({ show_prices: false }).eq("organization_id", org);
    expect(await bookable()).toBe(false);
    await admin().from("coach_sites").update({ show_prices: true }).eq("organization_id", org);
  });

  it("Buchung beginnen und abschließen nur serverseitig (nicht anonym, nicht als Nutzer)", async () => {
    const args = { p_slug: orgSlug, p_package: pkg, p_first_name: "X", p_last_name: "Y", p_email: "x@example.com", p_phone: "", p_locale: "de",
      p_privacy: true, p_terms: true, p_adult: true, p_early_start: false, p_contract_body: "x", p_secret_hash: hex() };
    expect((await anon().rpc("start_package_booking", args)).error).not.toBeNull();
    expect((await outsider.client.rpc("start_package_booking", args)).error).not.toBeNull();
    expect((await anon().rpc("bookable_package", { p_slug: orgSlug, p_package: pkg })).error).not.toBeNull();
    expect((await client.client.rpc("provision_package_booking", { p_booking: randomUUID(), p_session: "cs_x", p_amount_cents: 1, p_invite_hash: hex() })).error).not.toBeNull();
  });

  it("verlangt Einwilligungen und gültige E-Mail", async () => {
    expect((await start("mia@example.com", { p_terms: false })).error?.message).toContain("consent_required");
    expect((await start("mia@example.com", { p_adult: false })).error?.message).toContain("consent_required");
    expect((await start("keine-mail")).error?.message).toContain("invalid_email");
  });

  it("nach bestätigter Zahlung: Kunde, aktiver Vertrag mit Text, bezahlte Zahlung, Einladung und Hinweis ans Team", async () => {
    const { data: id, error } = await start("Mia@Example.com");
    expect(error).toBeNull();
    const { data: b } = await admin().from("package_bookings").select("status, email, amount_cents, contract_sha256").eq("id", id).single();
    expect(b).toEqual(expect.objectContaining({ status: "pending", email: "mia@example.com", amount_cents: 14900 }));
    await admin().from("package_bookings").update({ stripe_checkout_session_id: `cs_test_pb1${RUN}` }).eq("id", id);
    const invite = hex();
    // Betrag oder Session passen nicht → abgelehnt
    expect((await admin().rpc("provision_package_booking", { p_booking: id, p_session: `cs_test_pb1${RUN}`, p_amount_cents: 100, p_invite_hash: invite })).error?.message).toContain("amount_mismatch");
    expect((await admin().rpc("provision_package_booking", { p_booking: id, p_session: `cs_test_other${RUN}`, p_amount_cents: 14900, p_invite_hash: invite })).error?.message).toContain("session_mismatch");
    const r = await admin().rpc("provision_package_booking", {
      p_booking: id, p_session: `cs_test_pb1${RUN}`, p_amount_cents: 14900, p_invite_hash: invite, p_subscription: `sub_TestPb1${RUN}`, p_invoice: `in_TestPb1${RUN}`,
    });
    expect(r.error).toBeNull();
    const res = r.data as { client_id: string; contract_id: string; invite: boolean };
    expect(res.invite).toBe(true);
    const { data: c } = await admin().from("clients").select("status, email, package_id, coaching_start").eq("id", res.client_id).single();
    expect(c).toEqual(expect.objectContaining({ status: "invited", email: "mia@example.com", package_id: pkg }));
    const { data: k } = await admin().from("coaching_contracts").select("status, body, body_sha256, accepted_at, stripe_subscription_id, end_date, min_term_end, services").eq("id", res.contract_id).single();
    expect(k).toEqual(expect.objectContaining({ status: "active", body: "Vertrag Mia", body_sha256: b!.contract_sha256, stripe_subscription_id: `sub_TestPb1${RUN}`, services: ["Trainingsplan"] }));
    expect(k!.accepted_at).not.toBeNull(); expect(k!.end_date).not.toBeNull(); expect(k!.min_term_end).not.toBeNull();
    const { data: pays } = await admin().from("coaching_payments").select("status, method, amount_cents, stripe_invoice_id").eq("contract_id", res.contract_id);
    expect(pays).toEqual([expect.objectContaining({ status: "paid", method: "stripe", amount_cents: 14900, stripe_invoice_id: `in_TestPb1${RUN}` })]);
    const { data: inv } = await admin().from("invitations").select("email, role, token_hash").eq("client_id", res.client_id);
    expect(inv).toEqual([expect.objectContaining({ email: "mia@example.com", role: "client", token_hash: invite })]);
    const { data: n } = await admin().from("notifications").select("type_key").eq("user_id", owner.id).eq("type_key", "coach.package_booked");
    expect(n?.length).toBe(1);
    // Idempotent: zweiter Aufruf legt nichts doppelt an
    const again = await admin().rpc("provision_package_booking", { p_booking: id, p_session: `cs_test_pb1${RUN}`, p_amount_cents: 14900, p_invite_hash: invite });
    expect((again.data as { already: boolean }).already).toBe(true);
    expect((await admin().from("coaching_contracts").select("id").eq("client_id", res.client_id)).data?.length).toBe(1);
    // Gleiches Paket mit derselben Adresse nicht erneut buchbar
    expect((await start("mia@example.com")).error?.message).toContain("already_booked");
  });

  it("Buchungen sieht nur das Team mit Zahlungs- oder Vertragsrecht; geschützte Stripe-Felder nicht änderbar", async () => {
    expect(((await owner.client.from("package_bookings").select("id")).data ?? []).length).toBeGreaterThan(0);
    expect((await client.client.from("package_bookings").select("id")).data).toEqual([]);
    expect((await outsider.client.from("package_bookings").select("id")).data).toEqual([]);
    expect((await anon().from("package_bookings").select("id")).data ?? []).toEqual([]);
    expect((await owner.client.from("package_bookings").update({ status: "provisioned" }).eq("organization_id", org).select("id")).data ?? []).toEqual([]);
    const { data: k } = await admin().from("coaching_contracts").select("id").eq("stripe_subscription_id", `sub_TestPb1${RUN}`).single();
    expect((await owner.client.from("coaching_contracts").update({ stripe_subscription_id: `sub_Other${RUN}` }).eq("id", k!.id)).error).not.toBeNull();
    const { data: cl } = await admin().from("clients").select("id").eq("organization_id", org).eq("email", "mia@example.com").single();
    expect((await owner.client.from("coaching_payments").insert({ organization_id: org, client_id: cl!.id, description: "x", amount_cents: 100, stripe_invoice_id: `in_Fake${RUN}` })).error).not.toBeNull();
  });

  it("Paket-Kapazität wird vor der Zahlung geprüft", async () => {
    await owner.client.from("coaching_packages").update({ max_clients: 1 }).eq("id", pkg);
    expect((await start("neu@example.com")).error?.message).toContain("package_full");
    await owner.client.from("coaching_packages").update({ max_clients: null }).eq("id", pkg);
  });

  it("vorhandener Kunde mit Konto wird verbunden statt doppelt angelegt (keine Einladung)", async () => {
    const pkg2 = randomUUID();
    await admin().from("coaching_packages").insert({ id: pkg2, organization_id: org, name: "Einmal-Check", price_cents: 4900, billing: "one_time", online_booking: true });
    await admin().from("coach_sites").update({ package_ids: [pkg, pkgNoPrice, pkg2] }).eq("organization_id", org);
    const existing = (await admin().from("clients").insert({ organization_id: org, user_id: client.id, status: "active", first_name: "Kim", email: client.email }).select("id").single()).data!.id;
    const { data: id } = await start(client.email, { p_package: pkg2 });
    await admin().from("package_bookings").update({ stripe_checkout_session_id: `cs_test_pb2${RUN}` }).eq("id", id);
    const r = await admin().rpc("provision_package_booking", { p_booking: id, p_session: `cs_test_pb2${RUN}`, p_amount_cents: 4900, p_invite_hash: hex(), p_payment_intent: `pi_TestPb2${RUN}` });
    expect(r.error).toBeNull();
    expect((r.data as { client_id: string; invite: boolean })).toEqual(expect.objectContaining({ client_id: existing, invite: false }));
    expect((await admin().from("invitations").select("id").eq("client_id", existing)).data).toEqual([]);
  });
});
