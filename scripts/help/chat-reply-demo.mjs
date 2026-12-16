// Beispieldaten für KI-Antwortvorschläge im Chat (Hilfe-Screenshots, Funktionsvideos): Lenas Chat mit dem Demo-Coach in der
// Aufnahmesprache, Einwilligung von Lena und Tom, Stil-Hinweise, Funktion freigeschaltet. Nur lokal, wiederholbar.
// Vorschläge liefert der lokale KI-Ersatz (node tests/e2e/support/fake-anthropic.mjs 4010).

const must = (r, what) => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };
const MIN = 60_000;
const ago = (m) => new Date(Date.now() - m * MIN).toISOString();
const IDS = { lena1: "c4a2d0e1-0000-4000-8000-0000000c4a01", lena2: "c4a2d0e1-0000-4000-8000-0000000c4a02", lena3: "c4a2d0e1-0000-4000-8000-0000000c4a03", tom: "c4a2d0e1-0000-4000-8000-0000000c4a04" };

const TEXT = {
  de: {
    lena: ["Hey Lena, wie fühlen sich die Beine nach Samstag an?", "Noch ziemlich Muskelkater 😅", "Kann ich heute statt Beine Oberkörper machen? Donnerstag hätte ich wieder Zeit."],
    tom: "Stark, Tom! Genau so 💪 Morgen locker Cardio, dann sind die Beine wieder fit. Du packst das!",
    style: "Ich duze, schreibe kurz und locker, Emojis nur ab und zu. Ich ende oft mit „Du packst das!“",
  },
  en: {
    lena: ["Hey Lena, how do your legs feel after Saturday?", "Still pretty sore 😅", "Can I do upper body today instead of legs? I'd have time again on Thursday."],
    tom: "Strong work, Tom! Exactly like that 💪 Easy cardio tomorrow, then your legs will be fresh again. You've got this!",
    style: "Casual and short, emojis now and then. I often end with “You've got this!”",
  },
  tr: {
    lena: ["Selam Lena, cumartesiden sonra bacakların nasıl?", "Hâlâ epey kas ağrısı var 😅", "Bugün bacak yerine üst vücut yapabilir miyim? Perşembe yine vaktim olur."],
    tom: "Harika Tom! Aynen böyle 💪 Yarın hafif kardiyo, sonra bacaklar yine zinde. Sen yaparsın!",
    style: "Samimi ve kısa yazarım, emojiyi ara sıra kullanırım. Sık sık „Sen yaparsın!“ diye bitiririm.",
  },
};

/** Freischaltung + Lenas Chat in der Aufnahmesprache. Gibt die ID von Lenas Unterhaltung zurück. */
export async function prepareChatReply(sb, { org, locale = "de" }) {
  const t = TEXT[locale] ?? TEXT.de;
  must(await sb.from("feature_flags").update({ enabled: true }).eq("key", "module.ai_chat_reply"), "Schalter");
  const ov = (await sb.from("organization_entitlement_overrides").select("extra_features").eq("organization_id", org).maybeSingle()).data;
  const extra = [...new Set([...(ov?.extra_features ?? []), "ai_chat_reply"])];
  must(await sb.from("organization_entitlement_overrides").upsert({ organization_id: org, extra_features: extra }), "Freischaltung");
  const owner = must(await sb.from("organization_members").select("user_id").eq("organization_id", org).eq("role", "owner").limit(1).single(), "Inhaber");
  const settings = (await sb.from("organization_ai_settings").select("organization_id").eq("organization_id", org).maybeSingle()).data;
  must(settings
    ? await sb.from("organization_ai_settings").update({ chat_replies_enabled: true, changed_by: owner.user_id }).eq("organization_id", org)
    : await sb.from("organization_ai_settings").insert({ organization_id: org, chat_replies_enabled: true, changed_by: owner.user_id }), "Aktivierung");
  must(await sb.from("coach_reply_styles").upsert({ organization_id: org, user_id: owner.user_id, notes: t.style }), "Stil");

  const lena = must(await sb.from("clients").select("id, user_id").eq("organization_id", org).eq("first_name", "Lena").single(), "Lena");
  const tom = must(await sb.from("clients").select("id, user_id").eq("organization_id", org).eq("first_name", "Tom").single(), "Tom");
  const doc = must(await sb.from("consent_documents").select("id").is("organization_id", null).eq("kind", "ai_chat_reply").single(), "Einwilligungstext");
  for (const c of [lena, tom]) {
    const has = (await sb.from("consent_records").select("id").eq("user_id", c.user_id).eq("consent_document_id", doc.id).is("withdrawn_at", null).limit(1)).data?.length;
    if (!has) must(await sb.from("consent_records").insert({ user_id: c.user_id, consent_document_id: doc.id, granted: true, source: "web" }), "Einwilligung");
  }

  const conv = async (clientId) => must(await sb.from("conversations").select("id").eq("organization_id", org).eq("kind", "direct").eq("client_id", clientId).limit(1).single(), "Unterhaltung").id;
  const [lenaConv, tomConv] = [await conv(lena.id), await conv(tom.id)];
  // Lenas Chat: nur die drei Beispielnachrichten (ältere Demo-Nachrichten wären in der falschen Sprache)
  await sb.from("messages").delete().eq("conversation_id", lenaConv);
  await sb.from("messages").delete().eq("id", IDS.tom);
  const msg = (id, c, sender, body, at) => ({ id, conversation_id: c, organization_id: org, sender_id: sender, kind: "text", body, created_at: at });
  must(await sb.from("messages").insert([
    msg(IDS.tom, tomConv, owner.user_id, t.tom, ago(60 * 26)),
    msg(IDS.lena1, lenaConv, owner.user_id, t.lena[0], ago(95)),
    msg(IDS.lena2, lenaConv, lena.user_id, t.lena[1], ago(14)),
    msg(IDS.lena3, lenaConv, lena.user_id, t.lena[2], ago(13)),
  ]), "Nachrichten");
  // Ungelesen-Zähler und Lesestand: alles gelesen, damit keine Hinweise das Bild stören
  await sb.from("conversation_reads").upsert([{ conversation_id: lenaConv, user_id: owner.user_id, last_read_at: new Date().toISOString() }]).then(() => {}, () => {});
  return lenaConv;
}
