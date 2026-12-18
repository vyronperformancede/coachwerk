// Beispieldaten für Admin-Wachstum (gezielte Banner, Wunschliste, Rückgewinnung, Partner, A/B-Test).
// Nutzt die fiktiven Coach-Organisationen aus admin-ops-demo.mjs. Nur lokal, wiederholbar.
import { randomUUID } from "node:crypto";
import { findUser } from "./together-demo.mjs";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();
const month = (back) => { const d = new Date(); d.setUTCDate(15); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString(); };

export async function seedAdminGrowth(sb, { domain, selfUserId }) {
  const coach = await findUser(sb, "coach@demo.coachwerk.invalid");
  const fake = {};
  for (const l of ["nordlicht", "deniz", "mara", "kraftwerk"]) {
    const u = await findUser(sb, `coach-${l}@${domain}`);
    fake[l] = { user: u?.id, org: u ? (await sb.from("organizations").select("id").eq("created_by", u.id).eq("kind", "coach").maybeSingle()).data?.id : null };
  }

  // Gezielte Banner
  const BANNERS = ["Neu für Professional: Kalender-Abo für Google, Apple und Outlook.", "Neu: In der Wunschliste kannst du Funktionen vorschlagen."];
  await sb.from("system_banners").delete().in("message", BANNERS);
  must(await sb.from("system_banners").insert([
    { message: "Neu für Professional: Kalender-Abo für Google, Apple und Outlook.", tone: "success", audiences: ["coach"], plans: ["professional", "business"], ends_at: ago(-20) },
    { message: "Neu: In der Wunschliste kannst du Funktionen vorschlagen.", tone: "info", audiences: ["client", "self"], plans: [], ends_at: ago(-5) },
  ]), "Banner");

  // Wunschliste: Coach- und Nutzer-Wünsche in allen Stufen
  const owners = [coach?.id, fake.nordlicht.user, fake.deniz.user, fake.kraftwerk.user].filter(Boolean);
  await sb.from("feature_wishes").delete().in("user_id", [...owners, selfUserId]);
  const wishes = [
    ["coach", owners[1], "Check-in-Vorlage für Wettkampf-Vorbereitung", "Mit Fragen zu Peak Week, Wasser und Schlaf.", "open", 23, null],
    ["coach", owners[2], "Rechnungen als Sammel-PDF pro Monat", null, "planned", 17, "Ist für Januar eingeplant."],
    ["coach", owners[3], "Gruppen-Chat für Challenges", "Damit sich die Teilnehmer gegenseitig anfeuern.", "open", 11, null],
    ["coach", owners[0], "Trainingsplan als Kalender-Termine", null, "done", 31, "Fertig: Kalender-Abo unter Einstellungen."],
    ["coach", owners[0], "Notizen direkt im Trainingsplan pro Übung", null, "new", 0, null],
  ];
  must(await sb.from("feature_wishes").insert(wishes.map(([audience, user_id, title, body, status, votes, admin_note], i) => ({
    id: randomUUID(), audience, user_id, title, body, status, votes, admin_note, created_at: ago(30 - i * 3),
  }))), "Wünsche");

  await seedSelfWishes(sb, { selfUserId, others: owners.slice(1, 3), locale: "de" });

  // Rückgewinnung: Kraftwerk hat gekündigt (war zahlend), Mara nach Testphase
  for (const [l, reason, paid] of [["kraftwerk", "too_expensive", true], ["mara", "missing_feature", false]]) {
    const org = fake[l].org; if (!org) continue;
    await sb.from("subscriptions").update({ status: "canceled", canceled_at: ago(l === "mara" ? 9 : 21) }).eq("organization_id", org);
    await sb.from("subscription_cancellations").delete().eq("organization_id", org);
    must(await sb.from("subscription_cancellations").insert({ organization_id: org, audience: "coach", reason, outcome: "cancelled", created_at: ago(21) }), "Kündigung");
    if (paid) await sb.from("billing_invoices").upsert({ organization_id: org, stripe_invoice_id: `in_helpwin${l}`, number: `A1-2026-W${l.slice(0, 2).toUpperCase()}`, status: "paid", amount_due: 4900, amount_paid: 4900, created_at: ago(50) }, { onConflict: "stripe_invoice_id" });
  }
  await sb.from("winback_mails").delete().in("organization_id", [fake.kraftwerk.org, fake.mara.org].filter(Boolean));

  // Partner: Demo-Coach bekommt einen Code; Nordlicht und Deniz haben ihn eingelöst
  if (coach) {
    await sb.from("promo_codes").delete().eq("code", "LENA10");
    const code = randomUUID();
    must(await sb.from("promo_codes").insert({ id: code, code: "LENA10", audience: "coach", campaign: "partner-demo", duration: "repeating", duration_months: 3, livemode: false,
      percent_off: 10, stripe_coupon_id: "co_helpdemo", stripe_promotion_code_id: "promo_helpdemo", partner_user_id: coach.id, commission_pct: 20, created_at: ago(120) }), "Partner-Code");
    for (const [i, l] of ["nordlicht", "deniz"].entries()) {
      const org = fake[l].org; if (!org) continue;
      must(await sb.from("promo_code_redemptions").insert({ promo_code_id: code, organization_id: org, stripe_checkout_session_id: `cs_helpdemo${l}`, stripe_subscription_id: `sub_helpdemo${l}`, amount_discount_cents: 490, created_at: ago(100 - i * 30) }), "Einlösung");
      await sb.from("billing_invoices").delete().like("stripe_invoice_id", `in_helppartner${l}%`);
      for (let m = 0; m < 3 - i; m++) {
        must(await sb.from("billing_invoices").insert({ organization_id: org, stripe_invoice_id: `in_helppartner${l}${m}`, number: `A1-P-${l.slice(0, 2).toUpperCase()}${m}`, status: "paid", amount_due: 4410, amount_paid: 4410, created_at: month(m) }), "Partner-Rechnung");
      }
    }
    await sb.from("subscriptions").update({ stripe_subscription_id: "sub_helpdemonordlicht", status: "active" }).eq("organization_id", fake.nordlicht.org);
    await sb.from("partner_payouts").delete().eq("partner_user_id", coach.id);
    const d = new Date(); d.setUTCMonth(d.getUTCMonth() - 2);
    must(await sb.from("partner_payouts").insert({ partner_user_id: coach.id, month: d.toISOString().slice(0, 7), amount_cents: 882, paid_at: ago(40) }), "Auszahlung");
  }

  // Selbst-Trackerin Jana ist ebenfalls Partnerin (eigener Code, eine zahlende Einlösung über Kraftwerk)
  if (selfUserId && fake.kraftwerk.org) {
    await sb.from("promo_codes").delete().eq("code", "JANA5");
    const code = randomUUID();
    must(await sb.from("promo_codes").insert({ id: code, code: "JANA5", audience: "coach", campaign: "partner-demo", duration: "once", livemode: false,
      percent_off: 5, stripe_coupon_id: "co_helpdemojana", stripe_promotion_code_id: "promo_helpdemojana", partner_user_id: selfUserId, commission_pct: 15, created_at: ago(90) }), "Partner-Code Jana");
    must(await sb.from("promo_code_redemptions").insert({ promo_code_id: code, organization_id: fake.kraftwerk.org, stripe_checkout_session_id: "cs_helpdemojana", amount_discount_cents: 245, created_at: ago(60) }), "Einlösung Jana");
  }

  // A/B-Test: ein abgeschlossener Test mit Ergebnis und ein Entwurf (kein aktiver Test, die Startseite bleibt unverändert)
  await sb.from("ab_experiments").delete().like("key", "helpdemo%");
  must(await sb.from("ab_experiments").insert([
    { key: "helpdemo1", name: "Überschrift: Zeit sparen", active: false, started_at: ago(30), ended_at: ago(2), created_at: ago(31),
      variant_b: { de: { title: "Spar dir 10 Stunden Verwaltung pro Woche.", subtitle: "Pläne, Check-ins, Chat und Zahlungen in einer App." }, en: { title: "Save 10 hours of admin every week." }, tr: { title: "Her hafta 10 saat yönetim işinden tasarruf et." } } },
    { key: "helpdemo2", name: "Überschrift: Selbst-Tracker", active: false, created_at: ago(1),
      variant_b: { de: { title: "Training, Ernährung und Fortschritt. Alles in einer App." } } },
  ]), "A/B-Tests");
  const stats = [];
  for (let i = 0; i < 28; i++) {
    const day = ago(30 - i).slice(0, 10);
    stats.push({ experiment_key: "helpdemo1", variant: "a", day, views: 24 + (i % 5), clicks: 1 + (i % 3 === 0 ? 1 : 0) });
    stats.push({ experiment_key: "helpdemo1", variant: "b", day, views: 23 + (i % 4), clicks: 2 + (i % 2) });
  }
  must(await sb.from("ab_stats").insert(stats), "A/B-Zahlen");
}

const USER_WISHES = {
  de: [["Erinnerung ans Wiegen am Montag", null, "open", 14], ["Dunkelmodus für die Einkaufsliste", null, "planned", 9], ["Fasten-Timer auf dem Sperrbildschirm", null, "open", 6], ["Barcode-Scanner für Getränke", "Ist jetzt im Ernährungstagebuch.", "done", 19]],
  en: [["Reminder to weigh in on Monday", null, "open", 14], ["Dark mode for the shopping list", null, "planned", 9], ["Fasting timer on the lock screen", null, "open", 6], ["Barcode scanner for drinks", "Now in the food diary.", "done", 19]],
  tr: [["Pazartesi tartılma hatırlatıcısı", null, "open", 14], ["Alışveriş listesi için karanlık mod", null, "planned", 9], ["Kilit ekranında oruç zamanlayıcısı", null, "open", 6], ["İçecekler için barkod tarayıcı", "Artık beslenme günlüğünde.", "done", 19]],
};

/** Nutzer-Wünsche (Selbst-Tracker-Ansicht) in der gewünschten Sprache neu anlegen. */
export async function seedSelfWishes(sb, { selfUserId, others, locale }) {
  const users = [selfUserId, ...others].filter(Boolean);
  await sb.from("feature_wishes").delete().eq("audience", "user").in("user_id", users);
  const by = [selfUserId, others[0] ?? selfUserId, others[1] ?? selfUserId, selfUserId];
  must(await sb.from("feature_wishes").insert((USER_WISHES[locale] ?? USER_WISHES.de).map(([title, admin_note, status, votes], i) => ({
    id: randomUUID(), audience: "user", user_id: by[i], title, admin_note, status, votes, created_at: ago(20 - i * 4),
  }))), "Nutzer-Wünsche");
  await sb.from("feature_wish_votes").delete().eq("user_id", selfUserId);
}

/** Für Videos: Selbst-Tracker-Wünsche je Sprache (Mitstreiter aus der Coach-Demo). */
export async function prepareSelfWishes(sb, { selfUserId, domain, locale }) {
  const others = [];
  for (const l of ["nordlicht", "deniz"]) { const u = await findUser(sb, `coach-${l}@${domain}`); if (u) others.push(u.id); }
  await seedSelfWishes(sb, { selfUserId, others, locale });
  // Der Demo-Banner ist deutsch: in englischen und türkischen Aufnahmen ausblenden
  const msg = "Neu: In der Wunschliste kannst du Funktionen vorschlagen.";
  await sb.from("system_banners").delete().eq("message", msg);
  if (locale === "de") must(await sb.from("system_banners").insert({ message: msg, tone: "info", audiences: ["client", "self"], plans: [], ends_at: ago(-5) }), "Banner");
}
