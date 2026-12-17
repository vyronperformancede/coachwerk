// Beispieldaten für die Urlaubsvertretung (Hilfe-Screenshots, Funktionsvideos): fiktive Kollegin „Mara Klein“ im
// Demo-Team, eine laufende und eine vergangene Vertretung mit Übergabe-Notiz. Nur lokal, wiederholbar.
import { randomBytes } from "node:crypto";

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const DAY = 86_400_000;
const EMAIL = "kollegin@demo.coachwerk.invalid";
const PAST = "5b5b0017-0000-4000-8000-00000000b001";
const ACTIVE = "5b5b0017-0000-4000-8000-00000000b002";

const TEXT = {
  de: { briefing: "Lena: Knie schonen, keine Sprünge. Tom antwortet am liebsten abends.", handover: "Lena hatte zwei gute Wochen, Gewicht leicht runter. Tom möchte ab Januar 4 statt 3 Trainingstage.",
    notice: (f, t) => `Kurzer Hinweis: Vom ${f} bis ${t} kümmert sich Mara Klein um deine Nachrichten und Check-ins, während Alex Demo nicht da ist. Schreib einfach wie gewohnt hier.`,
    msgs: ["Hallo Lena, ich bin diese Woche für dich da. Wie lief das Training?", "Super, danke für den Check-in! Weiter so.", "Ich gebe Alex alles weiter, schönes Wochenende!"] },
  en: { briefing: "Lena: go easy on the knee, no jumps. Tom prefers replies in the evening.", handover: "Lena had two good weeks, weight slightly down. Tom wants 4 instead of 3 training days from January.",
    notice: (f, t) => `Quick note: from ${f} to ${t}, Mara Klein will look after your messages and check-ins while Alex Demo is away. Just keep writing here as usual.`,
    msgs: ["Hi Lena, I'm here for you this week. How did training go?", "Great, thanks for the check-in! Keep it up.", "I'll pass everything on to Alex, have a nice weekend!"] },
  tr: { briefing: "Lena: dizini koru, sıçrama yok. Tom akşamları yanıt almayı tercih ediyor.", handover: "Lena'nın iki iyi haftası oldu, kilo biraz düştü. Tom ocaktan itibaren 3 yerine 4 antrenman günü istiyor.",
    notice: (f, t) => `Kısa bir not: ${f} – ${t} arasında Alex Demo yokken mesajların ve check-in'lerinle Mara Klein ilgilenecek. Buraya her zamanki gibi yazabilirsin.`,
    msgs: ["Merhaba Lena, bu hafta senin için buradayım. Antrenman nasıl geçti?", "Harika, check-in için teşekkürler! Böyle devam.", "Her şeyi Alex'e ileteceğim, iyi hafta sonları!"] },
};
const tag = (l) => (l === "de" ? "de-DE" : l === "tr" ? "tr-TR" : "en-GB");
const day = (ms, l) => new Intl.DateTimeFormat(tag(l), { dateStyle: "medium", timeZone: "Europe/Berlin" }).format(new Date(ms));

/** Kollegin im Demo-Team sicherstellen; gibt ihre Mitgliedschafts-ID zurück. */
export async function ensureColleague(sb, { org }) {
  const users = (await sb.auth.admin.listUsers({ perPage: 1000 })).data.users;
  let uid = users.find((u) => u.email === EMAIL)?.id;
  if (!uid) {
    uid = must(await sb.auth.admin.createUser({ email: EMAIL, password: `Demo-${randomBytes(9).toString("base64url")}`, email_confirm: true,
      user_metadata: { full_name: "Mara Klein" } }), "Kollegin").user.id;
  }
  await sb.from("profiles").update({ full_name: "Mara Klein" }).eq("id", uid);
  const cur = (await sb.from("organization_members").select("id").eq("organization_id", org).eq("user_id", uid).maybeSingle()).data;
  if (cur) return cur.id;
  return must(await sb.from("organization_members").insert({ organization_id: org, user_id: uid, role: "coach" }).select("id").single(), "Mitgliedschaft").id;
}

/** Alle Vertretungen und Vertretungs-Hinweise der Demo entfernen (für Aufnahmen, die eine neue anlegen). */
export async function clearSubstitutions(sb, { org }) {
  await sb.from("coach_substitutions").delete().eq("organization_id", org);
  await sb.from("messages").delete().eq("organization_id", org).eq("system_key", "substitute");
  const uid = (await sb.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === EMAIL)?.id;
  if (uid) {
    await sb.from("messages").delete().eq("organization_id", org).eq("sender_id", uid);
    await sb.from("conversation_members").delete().eq("organization_id", org).eq("user_id", uid);
  }
}

/** Laufende Vertretung (Mara vertritt Alex) und eine vergangene mit Übergabe-Notiz und Nachrichten in Lenas Chat. */
export async function seedSubstitution(sb, { org, locale = "de" }) {
  const t = TEXT[locale] ?? TEXT.de;
  const colleague = await ensureColleague(sb, { org });
  await clearSubstitutions(sb, { org });
  const owner = must(await sb.from("organization_members").select("id, user_id").eq("organization_id", org).eq("role", "owner").limit(1).single(), "Inhaber");
  const mara = must(await sb.from("organization_members").select("user_id").eq("id", colleague).single(), "Kollegin").user_id;
  const start = new Date(); start.setUTCHours(0, 0, 0, 0);
  const pastFrom = start.getTime() - 40 * DAY, pastTo = start.getTime() - 26 * DAY;
  const activeFrom = start.getTime() - 2 * DAY, activeTo = start.getTime() + 12 * DAY;
  must(await sb.from("coach_substitutions").insert([
    { id: PAST, organization_id: org, absent_member_id: owner.id, substitute_member_id: colleague, starts_at: new Date(pastFrom).toISOString(),
      ends_at: new Date(pastTo).toISOString(), briefing: t.briefing, handover_note: t.handover, chats_joined_at: new Date(pastFrom).toISOString(),
      closed_at: new Date(pastTo).toISOString(), created_by: owner.user_id, created_at: new Date(pastFrom - 5 * DAY).toISOString() },
    { id: ACTIVE, organization_id: org, absent_member_id: owner.id, substitute_member_id: colleague, starts_at: new Date(activeFrom).toISOString(),
      ends_at: new Date(activeTo).toISOString(), briefing: t.briefing, created_by: owner.user_id, created_at: new Date(activeFrom - 3 * DAY).toISOString() },
  ]), "Vertretungen");
  // Hinweis im Chat und Nachrichten der Kollegin in Lenas Direktchat (vergangene Vertretung)
  const lena = must(await sb.from("clients").select("id").eq("organization_id", org).eq("first_name", "Lena").single(), "Lena");
  const conv = (await sb.from("conversations").select("id").eq("client_id", lena.id).eq("kind", "direct").maybeSingle()).data;
  if (conv) {
    await sb.from("conversation_members").upsert({ conversation_id: conv.id, user_id: mara, organization_id: org, role: "admin", display_name: "Mara Klein" });
    must(await sb.from("messages").insert([
      { id: crypto.randomUUID(), conversation_id: conv.id, organization_id: org, sender_id: null, kind: "system", system_key: "substitute",
        body: t.notice(day(activeFrom, locale), day(activeTo - 1000, locale)), created_at: new Date(activeFrom - 3 * DAY).toISOString() },
      ...t.msgs.map((body, i) => ({ id: crypto.randomUUID(), conversation_id: conv.id, organization_id: org, sender_id: mara, kind: "text", body,
        created_at: new Date(pastFrom + (2 + i * 4) * DAY).toISOString() })),
    ]), "Nachrichten");
  }
  return { colleague, active: ACTIVE };
}
