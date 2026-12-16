/** KI-Antwortvorschläge im Coach-Chat (im Stil des Coaches; gesendet wird nur per Klick). */
export const deChatReply = {
  button: "Antwort vorschlagen (KI)",
  title: "Antwortvorschläge in deinem Stil",
  loading: "Vorschläge werden geschrieben …",
  use: "Übernehmen",
  again: "Neue Vorschläge",
  disclaimer: "KI-Vorschlag – prüfen und anpassen. Gesendet wird erst, wenn du selbst auf Senden drückst.",
  noConsentHint: "Dieser Kunde hat der KI-Unterstützung im Chat noch nicht zugestimmt. Die Einwilligung gibt er selbst in seiner App unter Einstellungen.",
  toSettings: "Zu den Chat-Einstellungen",
  settings: {
    title: "KI-Antwortvorschläge im Chat",
    text: "Die KI schlägt dir im Chat mit einem Kunden drei Antworten vor, geschrieben in deinem Ton. Du übernimmst, änderst und sendest selbst.",
    notes: "Die KI lernt deinen Stil aus deinen Textbausteinen, deinen Stil-Hinweisen und deinen bisherigen Nachrichten an Kunden, die eingewilligt haben. Übertragen werden nur Texte, Namen und Kontaktdaten werden vorher durch Platzhalter ersetzt. Fotos, Videos, Dateien und Sprachnachrichten werden nicht übertragen. Jeder Kunde muss selbst einwilligen. Ein Vorschlag zählt einmal zum KI-Kontingent deines Tarifs.",
    accept: "Ich habe die Hinweise gelesen. Die Chat-Texte einwilligender Kunden werden pseudonymisiert an den KI-Dienst Anthropic (Claude, Verarbeitung ggf. in den USA) übertragen; Vorschläge prüfe ich vor dem Senden selbst.",
    trial: "Während der Testphase ist diese KI-Funktion gesperrt (Kostenschutz). Sie steht nach dem Abschluss eines passenden Tarifs bereit.",
    styleLabel: "Deine Stil-Hinweise",
    styleHint: "Zum Beispiel Anrede, Länge, Emojis oder Lieblingswendungen. Gilt nur für deine eigenen Vorschläge.",
    stylePlaceholder: "Ich duze, schreibe kurz und locker, Emojis nur selten. Ich ende oft mit „Du packst das!“",
  },
  consent: {
    title: "KI-Unterstützung im Chat",
    text: "Dein Coach nutzt KI-Vorschläge für Antworten im Chat. Dafür werden die letzten Textnachrichten zwischen euch ohne Namen und Kontaktdaten an den KI-Dienst übertragen. Dein Coach liest jede Antwort selbst, bevor er sie sendet.",
    accept: "Ich willige ein, dass die letzten Textnachrichten zwischen mir und meinem Coach pseudonymisiert an den KI-Dienst Anthropic (Claude) übertragen werden, damit meinem Coach Antwortvorschläge angezeigt werden. Widerruf jederzeit unter „Einwilligungen“.",
    granted: "Du hast eingewilligt. Widerrufen kannst du jederzeit unten unter „Einwilligungen“.",
  },
  errors: {
    unavailable: "KI-Antwortvorschläge sind für deine Organisation nicht verfügbar.",
    orgDisabled: "KI-Antwortvorschläge sind noch nicht aktiviert. Inhaber oder Admins aktivieren sie in den Chat-Einstellungen.",
    noConsent: "Dieser Kunde hat der KI-Unterstützung im Chat noch nicht zugestimmt.",
    noClientMessage: "Es gibt noch keine Nachricht des Kunden, auf die geantwortet werden kann.",
    prohibited: "Im Verlauf geht es um medizinische Themen, Medikamente oder Substanzen. Dafür gibt es keine KI-Vorschläge, bitte antworte selbst.",
    quota: "Das KI-Kontingent deines Tarifs für diesen Monat ist aufgebraucht.",
    refused: "Für diesen Verlauf konnten keine Vorschläge erstellt werden.",
    provider: "Der KI-Dienst ist gerade nicht erreichbar. Bitte versuche es gleich noch einmal.",
  },
};
export type ChatReplyMessages = typeof deChatReply;
