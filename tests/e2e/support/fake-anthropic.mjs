// Lokaler Ersatz für die Anthropic-API (nur E2E): liefert einen festen, strukturierten Entwurf und merkt sich die letzte
// Anfrage, damit der Test prüfen kann, was übertragen worden wäre. Start: node tests/e2e/support/fake-anthropic.mjs 4010
import { createServer } from "node:http";

let last = null;
const port = Number(process.argv[2] ?? 4010);
createServer((req, res) => {
  if (req.method === "GET" && req.url === "/last") { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(last)); return; }
  let body = "";
  req.on("data", (c) => { body += c; });
  req.on("end", () => {
    last = { url: req.url, headers: { "anthropic-beta": req.headers["anthropic-beta"] ?? null }, body: JSON.parse(body || "{}") };
    const text = JSON.stringify(last.body.messages ?? []);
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
