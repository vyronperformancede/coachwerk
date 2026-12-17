// Lokaler Ersatz für die Anthropic-API (nur E2E): liefert einen festen, strukturierten Entwurf und merkt sich die letzte
// Anfrage, damit der Test prüfen kann, was übertragen worden wäre. Start: node tests/e2e/support/fake-anthropic.mjs 4010
import { createServer } from "node:http";
import { menuAiResponse } from "./menu-demo.mjs";
import { fridgeAiResponse } from "./fridge-demo.mjs";
import { planAiResponse } from "./plan-demo.mjs";
import { voiceAiResponse } from "./voice-demo.mjs";

let last = null;
const port = Number(process.argv[2] ?? 4010);
createServer((req, res) => {
  if (req.method === "GET" && req.url === "/last") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(last)); return; }
  let body = "";
  req.on("data", (c) => { body += c; });
  req.on("end", () => {
    last = { url: req.url, headers: { "anthropic-beta": req.headers["anthropic-beta"] ?? null }, body: JSON.parse(body || "{}") };
    const text = JSON.stringify(last.body.messages ?? []);
    // Speisekarten-Scanner: feste, fiktive Karte; Sprache aus dem Systemprompt
    const system = JSON.stringify(last.body.system ?? "");
    // KI-Planentwurf: fester, fiktiver Plan; Umfang aus dem Ausgabeschema, Sprache aus dem Systemprompt
    if (system.includes("Übungsliste")) {
      const locale = system.includes("Schreibe alle Texte auf English") ? "en" : system.includes("Schreibe alle Texte auf Türkçe") ? "tr" : "de";
      const props = last.body.output_config?.format?.schema?.properties ?? {};
      const mode = props.training && props.nutrition ? "both" : props.training ? "training" : "nutrition";
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_fake_plan" });
      res.end(JSON.stringify({
        id: "msg_fake_plan", type: "message", role: "assistant", model: last.body.model, stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: JSON.stringify(planAiResponse(locale, mode)) }], usage: { input_tokens: 12400, output_tokens: 4200 },
      }));
      return;
    }
    // Kühlschrank-Rezept: fester, fiktiver Kühlschrank; Sprache aus dem Systemprompt
    if (system.includes("Kühlschrank")) {
      const locale = system.includes("auf English") ? "en" : system.includes("auf Türkçe") ? "tr" : "de";
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_fake_fridge" });
      res.end(JSON.stringify({
        id: "msg_fake_fridge", type: "message", role: "assistant", model: last.body.model, stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: JSON.stringify(fridgeAiResponse(locale)) }], usage: { input_tokens: 5200, output_tokens: 2600 },
      }));
      return;
    }
    if (system.includes("Speisekarte")) {
      const locale = system.includes("English") ? "en" : system.includes("Türkçe") ? "tr" : "de";
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_fake_menu" });
      res.end(JSON.stringify({
        id: "msg_fake_menu", type: "message", role: "assistant", model: last.body.model, stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: JSON.stringify(menuAiResponse(locale)) }], usage: { input_tokens: 3900, output_tokens: 1700 },
      }));
      return;
    }
    // Check-in per Sprache: feste, fiktive Antworten zu den Fragen im Kontext; Sprache aus dem Systemprompt
    if (system.includes("wöchentlichen Check-in auszufüllen")) {
      const locale = system.includes("points auf English") ? "en" : system.includes("points auf Türkçe") ? "tr" : "de";
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_fake_voice" });
      res.end(JSON.stringify({
        id: "msg_fake_voice", type: "message", role: "assistant", model: last.body.model, stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: JSON.stringify(voiceAiResponse(locale, JSON.parse(text)[0]?.content ?? "")) }], usage: { input_tokens: 2100, output_tokens: 520 },
      }));
      return;
    }
    // Chat-Antwortvorschläge: drei feste Vorschläge im „Coach-Stil“; Sprache aus dem Systemprompt
    if (system.includes("Antwortvorschläge in der Ich-Form")) {
      const locale = system.includes("im Zweifel auf English") ? "en" : system.includes("im Zweifel auf Türkçe") ? "tr" : "de";
      const p = text.match(/Anrede der Person: (\[PERSON_\d+\])/)?.[1] ?? "";
      const out = {
        de: { suggestions: [
          { label: "Kurz", text: `Klar ${p}, mach heute Oberkörper und schieb Beine auf Donnerstag 💪` },
          { label: "Ausführlich", text: `Hey ${p}, guter Plan! Wenn die Beine noch vom Samstag ziehen, ist Oberkörper heute die bessere Wahl. Mach die Einheit wie im Plan und lass die Beine am Donnerstag nachholen. Schreib mir danach kurz, wie es lief. Du packst das! 💪` },
          { label: "Rückfrage", text: `Klar ${p}! Kurze Frage vorher: Ist es nur Muskelkater oder zieht es irgendwo im Knie? Dann passe ich die Woche direkt an.` },
        ], caution: "" },
        en: { suggestions: [
          { label: "Short", text: `Sure ${p}, do upper body today and move legs to Thursday 💪` },
          { label: "Detailed", text: `Hey ${p}, good call! If your legs are still sore from Saturday, upper body is the better choice today. Do the session as planned and catch up on legs on Thursday. Drop me a quick note afterwards. You've got this! 💪` },
          { label: "Question", text: `Sure ${p}! Quick question first: is it just soreness, or do you feel it somewhere in the knee? Then I'll adjust the week right away.` },
        ], caution: "" },
        tr: { suggestions: [
          { label: "Kısa", text: `Tabii ${p}, bugün üst vücut yap, bacakları perşembeye kaydır 💪` },
          { label: "Detaylı", text: `Selam ${p}, iyi fikir! Bacaklar cumartesiden hâlâ ağrıyorsa bugün üst vücut daha iyi. Antrenmanı plandaki gibi yap, bacakları perşembe telafi ederiz. Sonra nasıl geçtiğini kısaca yaz. Sen yaparsın! 💪` },
          { label: "Soru", text: `Tabii ${p}! Önce kısa bir soru: Sadece kas ağrısı mı, yoksa dizde bir yerde mi hissediyorsun? Ona göre haftayı hemen ayarlarım.` },
        ], caution: "" },
      }[locale];
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_fake_chat" });
      res.end(JSON.stringify({
        id: "msg_fake_chat", type: "message", role: "assistant", model: last.body.model, stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: JSON.stringify(out) }], usage: { input_tokens: 3200, output_tokens: 450 },
      }));
      return;
    }
    // Laborbefund auslesen: feste Messwerte (eine bewusst „verlesene“ Zahl, die der Test im Prüfschritt korrigiert)
    if (JSON.stringify(last.body.system ?? "").includes("Laborbefunde")) {
      const lab = {
        is_lab_report: true, measured_on: "2026-12-03", lab_name: "Labor Nord",
        results: [
          { marker: "Ferritin", value: 24, value_text: null, unit: "ng/ml", ref_low: 30, ref_high: 400, ref_text: null },
          { marker: "Hämoglobin", value: 14.2, value_text: null, unit: "g/dl", ref_low: 13.5, ref_high: 17.5, ref_text: null },
          { marker: "TSH", value: 2.1, value_text: null, unit: "mU/l", ref_low: 0.4, ref_high: 4.0, ref_text: null },
          { marker: "Vitamin D (25-OH)", value: 18, value_text: null, unit: "ng/ml", ref_low: 30, ref_high: 100, ref_text: null },
          { marker: "CRP", value: null, value_text: "<0,5", unit: "mg/l", ref_low: null, ref_high: null, ref_text: "< 5,0" },
        ],
      };
      res.writeHead(200, { "content-type": "application/json", "request-id": "req_fake_lab" });
      res.end(JSON.stringify({
        id: "msg_fake_lab", type: "message", role: "assistant", model: last.body.model, stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: JSON.stringify(lab) }], usage: { input_tokens: 2400, output_tokens: 500 },
      }));
      return;
    }
    const person = text.match(/\[PERSON_\d+\]/)?.[0] ?? "du";
    const draft = {
      summary: `${person} hat 3 von 3 geplanten Einheiten absolviert, das Gewicht ist um 0,7 kg gesunken und die Energie von 4 auf 6 gestiegen. Die Schrittziele wurden an 5 von 7 Tagen erreicht.`,
      highlights: ["Gewicht −0,7 kg gegenüber dem letzten Check-in", "Energie deutlich besser (4 → 6)", "Gesprächswunsch angegeben", "Schritte an 2 Tagen unter Ziel"],
      reply_draft: `Hallo ${person},\n\nstarke Woche! Alle drei Einheiten durchgezogen und die Energie ist spürbar besser – genau so soll es laufen. Das Gewicht geht in die richtige Richtung, ohne dass du hungern musst.\n\nFür die nächste Woche: Lass uns die Schritte an den zwei Bürotagen mit einem kurzen Spaziergang nach dem Mittagessen absichern. Gern sprechen wir auch kurz telefonisch – such dir einfach einen Termin aus.\n\nWeiter so!`,
      plan_suggestions: [
        { area: "training", suggestion: "Kniebeuge in Woche 2 von 3×8 auf 3×10 bei gleichem Gewicht steigern.", reason: "Alle Sätze mit Belastung 7 geschafft, Technik stabil." },
        { area: "habits", suggestion: "An Bürotagen 15 Minuten Spaziergang nach dem Mittagessen einplanen.", reason: "Schrittziel an 2 Tagen verfehlt, jeweils an Bürotagen." },
      ],
      medical_flag: false,
    };
    res.writeHead(200, { "content-type": "application/json", "request-id": "req_fake" });
    res.end(JSON.stringify({
      id: "msg_fake", type: "message", role: "assistant", model: last.body.model, stop_reason: "end_turn", stop_sequence: null,
      content: [{ type: "text", text: JSON.stringify(draft) }], usage: { input_tokens: 1800, output_tokens: 600 },
    }));
  });
}).listen(port, "127.0.0.1");
