/** Demo-Zugang per Link (de = Quelle). */
export const deDemo = {
  banner: "Demo-Zugang: Alle Inhalte sind fiktiv und werden regelmäßig zurückgesetzt. Zahlungen, E-Mails, Einladungen, KI-Funktionen und Kontoeinstellungen sind gesperrt.",
  blocked: "Im Demo-Zugang nicht möglich. Registriere dich kostenlos für einen eigenen Zugang.",
  linkInvalid: "Dieser Demo-Link ist nicht (mehr) gültig.",
  securityHint: "Passwort, Zwei-Faktor-Anmeldung und Kontolöschung sind im Demo-Zugang gesperrt.",
  admin: {
    nav: "Demo-Links",
    title: "Demo-Zugang per Link",
    subtitle: "Direkte Anmeldung ohne Passwort in die Demo-Konten – für Präsentationen und Interessenten. Links gelten nur für Konten in Demo-Organisationen.",
    howTo: "Ein Link wird nur beim Erzeugen angezeigt (gespeichert wird nur eine Prüfsumme). „Neuer Link“ ersetzt den bisherigen sofort, „Sperren“ macht ihn ungültig. Bei jeder Anmeldung werden E-Mail-Adresse, Sperre und Zwei-Faktor des Demo-Kontos zurückgesetzt.",
    roles: {
      coach: "Coach",
      client: "Klient (Kunden-App)",
      self: "Selbst-Tracker",
    },
    target: {
      coach: "öffnet das Coach-Portal",
      client: "öffnet die Kunden-App einer betreuten Kundin",
      self: "öffnet die App eines Selbst-Trackers ohne Coach",
    },
    account: "Demo-Konto",
    noAccount: "Kein Demo-Konto für diese Rolle gefunden. Bitte zuerst die Demo-Daten anlegen (Skript scripts/demo/).",
    statusActive: "Link aktiv seit {date}",
    statusNone: "Kein aktiver Link",
    lastUsed: "Zuletzt genutzt: {date} · {count} Anmeldungen",
    neverUsed: "Noch nicht genutzt",
    create: "Link erzeugen",
    rotate: "Neuer Link",
    revoke: "Sperren",
    created: "Neuer Link erzeugt. Jetzt kopieren – er wird nicht noch einmal angezeigt.",
    revoked: "Link gesperrt.",
    copy: "Link kopieren",
    errors: {
      noAccount: "Für diese Rolle gibt es kein Demo-Konto.",
    },
  },
};
