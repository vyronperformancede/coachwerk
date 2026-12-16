import { describe, expect, it } from "vitest";
import { pseudonymize, restore } from "@/lib/ai/guard";
import {
  buildChatReplyContext, chatReplyOutputSchema, chatReplySystemPrompt, hasClientMessage, historyText, normalizeChatReply, pickSamples, trimHistory,
  type ChatLine,
} from "./chat-reply-prompt";

const line = (role: ChatLine["role"], text: string | null, kind: ChatLine["kind"] = "text"): ChatLine => ({ role, text, kind, at: "2026-12-16T09:30:00Z" });

describe("chat reply prompt", () => {
  it("picks samples: skips short, duplicate and prohibited texts, keeps order, respects max", () => {
    const out = pickSamples(["Hey!", "Super gemacht heute, weiter so! 💪", "super gemacht heute, weiter so! 💪", null, "Nimm 5 mg Dosis pro Tag", "Morgen Beine, denk an genug Schlaf.", "Dritter langer Beispieltext hier"], 2);
    expect(out).toEqual(["Super gemacht heute, weiter so! 💪", "Morgen Beine, denk an genug Schlaf."]);
  });

  it("trims history, drops system messages, keeps newest", () => {
    const lines = [line("coach", "a"), line("client", null, "system"), ...Array.from({ length: 25 }, (_, i) => line("client", `m${i}`))];
    const out = trimHistory(lines, 20);
    expect(out).toHaveLength(20);
    expect(out.at(-1)?.text).toBe("m24");
    expect(out.some((l) => l.kind === "system")).toBe(false);
  });

  it("needs a client message to answer", () => {
    expect(hasClientMessage([line("coach", "Hallo")])).toBe(false);
    expect(hasClientMessage([line("coach", "Hallo"), line("client", null, "voice")])).toBe(true);
  });

  it("never sends attachment content, only the kind", () => {
    const text = historyText([line("client", null, "voice"), line("client", "Mein Essen", "image")]);
    expect(text).toContain("[Sprachnachricht");
    expect(text).toContain("[Foto] Mein Essen");
  });

  it("builds context with style notes, samples, address and roles; names are pseudonymized afterwards", () => {
    const ctx = buildChatReplyContext({
      locale: "de", addressName: "Lena", styleNotes: "kurz, Du-Form", samples: ["Stark, Tom! Weiter so 💪"],
      history: [line("client", "Hi, Lena hier – kann ich heute statt Beine Oberkörper machen?"), line("coach", "Klar!")],
    });
    expect(ctx).toContain("<stil_hinweise_des_coaches>");
    expect(ctx).toContain("<beispiel>Stark, Tom! Weiter so 💪</beispiel>");
    expect(ctx).toContain("Kunde (2026-12-16 09:30): Hi, Lena hier");
    expect(ctx).toContain("Coach (ich)");
    const p = pseudonymize(ctx, ["Lena", "Tom"]);
    expect(p.text).not.toMatch(/Lena|Tom/);
    expect(restore("Hey [PERSON_1], klar!", p.map, "Lena")).toMatch(/Hey (Lena|Tom), klar!/);
  });

  it("system prompt is stable per locale and names the output language", () => {
    expect(chatReplySystemPrompt("de")).toBe(chatReplySystemPrompt("de"));
    expect(chatReplySystemPrompt("tr")).toContain("Türkçe");
    expect(chatReplySystemPrompt("en")).toContain("niemals deren Inhalte");
  });

  it("normalizes output: restores placeholders, drops empty, max 3, empty caution -> null", () => {
    const raw = chatReplyOutputSchema.parse({
      suggestions: [{ label: "Kurz", text: "Klar [PERSON_1]!" }, { label: "Leer", text: " " }, { label: "A", text: "x" }, { label: "B", text: "y" }, { label: "C", text: "z" }],
      caution: "",
    });
    const out = normalizeChatReply(raw, (s) => restore(s, { "[PERSON_1]": "Lena" }, "Lena"));
    expect(out.suggestions).toHaveLength(3);
    expect(out.suggestions[0].text).toBe("Klar Lena!");
    expect(out.caution).toBeNull();
  });

  it("unknown placeholders from the model never leak", () => {
    const raw = chatReplyOutputSchema.parse({ suggestions: [{ label: "x", text: "Hi [PERSON_9], schreib an [EMAIL_3]" }], caution: "" });
    const out = normalizeChatReply(raw, (s) => restore(s, {}, "Lena"));
    expect(out.suggestions[0].text).toBe("Hi Lena, schreib an");
  });
});
