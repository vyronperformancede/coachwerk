/**
 * Hilfe-Center: Aufbau (Bereiche, Gruppen, Artikel) unabhängig von der Sprache.
 * Die Texte stehen je Sprache in `de.ts`, `en.ts`, `tr.ts` (gleiche Schlüssel, per Unit-Test geprüft).
 *
 * `shot` beschreibt den Screenshot zum Artikel. Er wird lokal mit fiktiven Daten aufgenommen
 * (`pnpm help:shots`, siehe scripts/help/README.md) und liegt unter public/hilfe/<sprache>/<slug>.webp.
 * `appPaths` verknüpft App-Seiten mit dem Artikel (das „?“ oben in der App führt dorthin).
 */
export const helpAreas = ["selbst-tracker", "coach", "admin"] as const;
export type HelpArea = (typeof helpAreas)[number];

export const isHelpArea = (v: unknown): v is HelpArea => typeof v === "string" && (helpAreas as readonly string[]).includes(v);

export interface HelpShot {
  /** Wer ist angemeldet: Selbst-Tracker, betreute Kundin, Coach, Super-Admin oder niemand. */
  as: "self" | "client" | "coach" | "admin" | "guest";
  /** Seite; Platzhalter {client}, {program}, {checkin}, {nutritionPlan}, {quizLead} löst das Aufnahmeskript auf. */
  path: string;
  device: "mobile" | "desktop";
  /** Optional: Element (CSS-Selektor), das vor der Aufnahme in die Bildmitte gescrollt wird; mit Präfix „click:“ wird es angeklickt. */
  focus?: string;
  /** Optional: Wartezeit in ms nach dem Klick (z. B. Formcheck: Modell laden, Fake-Kamera zählt Wiederholungen). */
  wait?: number;
}

export interface HelpArticleMeta {
  slug: string;
  area: HelpArea;
  group: string;
  shot?: HelpShot;
  appPaths?: string[];
}

const m = (device: HelpShot["device"]) => (as: HelpShot["as"], path: string, focus?: string, wait?: number): HelpShot =>
  ({ as, path, device, ...(focus ? { focus } : {}), ...(wait ? { wait } : {}) });
const mobile = m("mobile");
const desktop = m("desktop");

export const helpArticles = [
  // ── Selbst-Tracker ─────────────────────────────────────────────
  { slug: "konto-erstellen", area: "selbst-tracker", group: "self-start", shot: mobile("guest", "/registrieren?art=selbst") },
  { slug: "fitness-rechner", area: "selbst-tracker", group: "self-start", shot: mobile("guest", "/rechner/kalorienbedarf") },
  { slug: "app-installieren", area: "selbst-tracker", group: "self-start", shot: mobile("self", "/kunde") },
  { slug: "apple-health", area: "selbst-tracker", group: "self-start", shot: mobile("self", "/kunde/apple-health"), appPaths: ["/kunde/apple-health"] },
  { slug: "startseite", area: "selbst-tracker", group: "self-start", shot: mobile("self", "/kunde"), appPaths: ["/kunde"] },
  { slug: "app-menue", area: "selbst-tracker", group: "self-start", shot: desktop("client", "/kunde/check-ins", "click:[aria-controls='nav-help--kunde-check-ins']") },
  { slug: "training-aufzeichnen", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training"), appPaths: ["/kunde/training"] },
  { slug: "trainings-werkzeuge", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training/timer"), appPaths: ["/kunde/training/timer"] },
  { slug: "ki-formcheck", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training/formcheck", "click:[data-testid=form-check-start]", 9000), appPaths: ["/kunde/training/formcheck"] },
  { slug: "zirkeltraining", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training", "[data-testid=circuit-presets]") },
  { slug: "eigene-zirkel", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training", "[data-testid=own-circuits]"), appPaths: ["/kunde/training/zirkel/neu", "/kunde/training/zirkel/[id]"] },
  { slug: "trainings-kompass", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training/kompass", "[data-testid=compass-balance]"), appPaths: ["/kunde/training/kompass"] },
  { slug: "mobility-und-rennen", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training/mobility"), appPaths: ["/kunde/training/mobility", "/kunde/training/rennen"] },
  { slug: "aufwaermen-und-geraete", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training/geraete", "[data-testid=machine-list]"), appPaths: ["/kunde/training/geraete"] },
  { slug: "training-ohne-netz", area: "selbst-tracker", group: "self-training", shot: mobile("client", "/kunde/training", "[data-testid=offline-prepare]"), appPaths: ["/offline/training"] },
  { slug: "deload-woche", area: "selbst-tracker", group: "self-training", shot: mobile("client", "/kunde/training", "[data-testid=deload-suggest]") },
  { slug: "trainingszeiten-kalender", area: "selbst-tracker", group: "self-training", shot: mobile("client", "/kunde/training/zeiten"), appPaths: ["/kunde/training/zeiten"] },
  { slug: "gym-karte", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training/karte", "[data-testid=gym-card]"), appPaths: ["/kunde/training/karte"] },
  { slug: "eigene-belohnungen", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/belohnungen", "[data-testid=rewards-open]"), appPaths: ["/kunde/belohnungen"] },
  { slug: "trainings-modi", area: "selbst-tracker", group: "self-training", shot: mobile("client", "/kunde/training", "click:[data-testid=start-options] summary") },
  { slug: "erholungsampel", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/erholung", "[data-testid=recovery-card]"), appPaths: ["/kunde/erholung"] },
  { slug: "erholung-apple-health", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/erholung", "click:[data-testid=recovery-token-form] button") },
  { slug: "zyklusbasiertes-training", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/zyklus", "[data-testid=cycle-phase-card]"), appPaths: ["/kunde/zyklus"] },
  { slug: "laufplan", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/laufen"), appPaths: ["/kunde/laufen", "/kunde/laufen/plan"] },
  { slug: "lauf-gpx-import", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/laufen/{janaRun}", "main .cw-run-map"), appPaths: ["/kunde/laufen/neu", "/kunde/laufen/[id]"] },
  { slug: "verlauf-und-rekorde", area: "selbst-tracker", group: "self-training", shot: mobile("self", "/kunde/training/rekorde"), appPaths: ["/kunde/training/verlauf", "/kunde/training/rekorde"] },
  { slug: "ernaehrung-eintragen", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung"), appPaths: ["/kunde/ernaehrung"] },
  { slug: "barcode-scannen", area: "selbst-tracker", group: "self-nutrition" },
  { slug: "ernaehrungswoche", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/woche"), appPaths: ["/kunde/ernaehrung/woche"] },
  { slug: "speisekarten-scanner", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/speisekarte", "scan:menu"), appPaths: ["/kunde/ernaehrung/speisekarte"] },
  { slug: "kuehlschrank-rezept", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/kuehlschrank", "scan:fridge"), appPaths: ["/kunde/ernaehrung/kuehlschrank"] },
  { slug: "mahlzeitenfotos", area: "selbst-tracker", group: "self-nutrition", shot: mobile("client", "/kunde/ernaehrung") },
  { slug: "ziele-trainings-ruhetage", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/einstellungen"), appPaths: ["/kunde/ernaehrung/einstellungen"] },
  { slug: "adaptives-kalorienziel", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung") },
  { slug: "fastentimer", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/fasten"), appPaths: ["/kunde/ernaehrung/fasten"] },
  { slug: "ernaehrung-wochenkonto-augenmass-pause", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung", "[data-testid=week-bank]") },
  { slug: "ernaehrungs-werkzeuge", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/werkzeuge", "[data-testid=macro-puzzle]"), appPaths: ["/kunde/ernaehrung/werkzeuge", "/kunde/ernaehrung/vorrat"] },
  { slug: "kochmodus-und-heisshunger", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/heisshunger"), appPaths: ["/kunde/ernaehrung/heisshunger", "/kunde/ernaehrung/rezept"] },
  { slug: "produkt-duell", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/duell?a=2000000000015&b=2000000000022", "[data-testid=duel-result]"), appPaths: ["/kunde/ernaehrung/duell"] },
  { slug: "koffein-und-protein", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/koffein", "[data-testid=caffeine-chart]"), appPaths: ["/kunde/ernaehrung/koffein", "/kunde/ernaehrung/protein"] },
  { slug: "etikett-scannen", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/etikett?manuell=1", "[data-testid=label-scan]"), appPaths: ["/kunde/ernaehrung/etikett"] },
  { slug: "rezept-per-link", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/rezepte", "[data-testid=recipe-list]"), appPaths: ["/kunde/ernaehrung/rezepte"] },
  { slug: "protein-preis", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/protein-preis", "[data-testid=price-ranking]"), appPaths: ["/kunde/ernaehrung/protein-preis"] },
  { slug: "essen-rund-ums-training", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/rund-ums-training", "[data-testid=training-window]"), appPaths: ["/kunde/ernaehrung/rund-ums-training"] },
  { slug: "einkaufsliste", area: "selbst-tracker", group: "self-nutrition", shot: mobile("client", "/kunde/ernaehrung/einkaufsliste"), appPaths: ["/kunde/ernaehrung/einkaufsliste"] },
  { slug: "meal-prep", area: "selbst-tracker", group: "self-nutrition", shot: mobile("client", "/kunde/ernaehrung/einkaufsliste", "click:[data-testid=tab-prep]") },
  { slug: "supplements", area: "selbst-tracker", group: "self-nutrition", shot: mobile("self", "/kunde/ernaehrung/supplements"), appPaths: ["/kunde/ernaehrung/supplements"] },
  { slug: "messwerte", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/fortschritt"), appPaths: ["/kunde/fortschritt"] },
  { slug: "ziel-prognose", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/fortschritt?metric=weight", "#prognose") },
  { slug: "alltag", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/alltag", "[data-testid=everyday-sleep]"), appPaths: ["/kunde/alltag"] },
  { slug: "selbstversuch", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/alltag/selbstversuch", "[data-testid=experiment-list]"), appPaths: ["/kunde/alltag/selbstversuch"] },
  { slug: "haltungs-check", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/alltag/haltung", "[data-testid=posture-history]"), appPaths: ["/kunde/alltag/haltung"] },
  { slug: "fortschritts-zeitraffer", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/fortschritt/zeitraffer", "[data-testid=generator-preview]"), appPaths: ["/kunde/fortschritt/zeitraffer"] },
  { slug: "einblicke", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/einblicke", "[data-testid=insight-patterns]"), appPaths: ["/kunde/einblicke"] },
  { slug: "fortschrittsfotos", area: "selbst-tracker", group: "self-progress" },
  { slug: "fortschritt-mit-familie", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/fortschritt/familie", "[data-testid=family-links]"), appPaths: ["/kunde/fortschritt/familie"] },
  { slug: "fortschritt-teilen", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/fortschritt/teilen"), appPaths: ["/kunde/fortschritt/teilen"] },
  { slug: "wochenvideo", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/wochenvideo", "[data-testid=week-video-canvas]"), appPaths: ["/kunde/wochenvideo"] },
  { slug: "jahresrueckblick", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/jahresrueckblick"), appPaths: ["/kunde/jahresrueckblick"] },
  { slug: "erfolge", area: "selbst-tracker", group: "self-progress", shot: mobile("self", "/kunde/erfolge"), appPaths: ["/kunde/erfolge"] },
  { slug: "tagesform", area: "selbst-tracker", group: "self-daily", shot: mobile("self", "/kunde", "[data-testid=daily-check]") },
  { slug: "serien-joker", area: "selbst-tracker", group: "self-daily", shot: mobile("client", "/kunde/gewohnheiten", "[data-testid=joker]") },
  { slug: "gewohnheiten", area: "selbst-tracker", group: "self-daily", shot: mobile("self", "/kunde/gewohnheiten"), appPaths: ["/kunde/gewohnheiten"] },
  { slug: "wenn-dann-plaene", area: "selbst-tracker", group: "self-daily", shot: mobile("self", "/kunde/gewohnheiten", "[data-testid=habit-chains]") },
  { slug: "cardio", area: "selbst-tracker", group: "self-daily", shot: mobile("self", "/kunde/aktivitaeten"), appPaths: ["/kunde/aktivitaeten"] },
  { slug: "coach-finden", area: "selbst-tracker", group: "self-coach", shot: mobile("self", "/kunde/coach-finden"), appPaths: ["/kunde/coach-finden"] },
  { slug: "coach-matching-quiz", area: "selbst-tracker", group: "self-coach", shot: mobile("self", "/kunde/coach-finden/quiz", "[data-testid=coach-quiz]"), appPaths: ["/kunde/coach-finden/quiz"] },
  { slug: "wochen-liga", area: "selbst-tracker", group: "self-coach", shot: mobile("self", "/kunde/liga", "[data-testid=league-table]"), appPaths: ["/kunde/liga"] },
  { slug: "weiterempfehlen", area: "selbst-tracker", group: "self-coach", shot: mobile("client", "/kunde/weiterempfehlen", "[data-testid=referral-reward]"), appPaths: ["/kunde/weiterempfehlen"] },
  { slug: "fragen-an-den-coach", area: "selbst-tracker", group: "self-coach", shot: mobile("client", "/kunde/fragen"), appPaths: ["/kunde/fragen", "/kunde/training/aenderungen"] },
  { slug: "trainingspartner", area: "selbst-tracker", group: "self-coach", shot: mobile("self", "/kunde/trainingspartner", "[data-testid=partner-card]"), appPaths: ["/kunde/trainingspartner"] },
  { slug: "betreuung-starten", area: "selbst-tracker", group: "self-coach" },
  { slug: "check-in-ausfuellen", area: "selbst-tracker", group: "self-coach", shot: mobile("client", "/kunde/check-ins"), appPaths: ["/kunde/check-ins"] },
  { slug: "nachrichten-kunde", area: "selbst-tracker", group: "self-coach", shot: mobile("client", "/kunde/nachrichten"), appPaths: ["/kunde/nachrichten"] },
  { slug: "weitere-bereiche-kunde", area: "selbst-tracker", group: "self-coach", shot: mobile("client", "/kunde"), appPaths: ["/kunde/roadmap", "/kunde/berichte", "/kunde/tests", "/kunde/videos", "/kunde/gruppen", "/kunde/community", "/kunde/feedback", "/kunde/aufgaben", "/kunde/kalender", "/kunde/dokumente", "/kunde/kurse", "/kunde/studio", "/kunde/vertrag", "/kunde/zahlungen", "/kunde/laborwerte", "/kunde/anamnese"] },
  { slug: "challenges-mitmachen", area: "selbst-tracker", group: "self-coach", shot: mobile("client", "/kunde/challenges/{teamChallenge}", "[data-testid=team-board]"), appPaths: ["/kunde/challenges", "/kunde/challenges/[id]"] },
  { slug: "erfolgspost-freigeben", area: "selbst-tracker", group: "self-coach", shot: mobile("client", "/kunde/erfolgspost"), appPaths: ["/kunde/erfolgspost"] },
  { slug: "coach-bewerten", area: "selbst-tracker", group: "self-coach" },
  { slug: "abo-verwalten", area: "selbst-tracker", group: "self-account", shot: desktop("self", "/kunde/abo"), appPaths: ["/kunde/abo"] },
  { slug: "freunde-empfehlen", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/empfehlen"), appPaths: ["/kunde/empfehlen"] },
  { slug: "wuensche-und-ideen", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/wuensche"), appPaths: ["/kunde/wuensche"] },
  { slug: "partner-bereich-app", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/partner"), appPaths: ["/kunde/partner"] },
  { slug: "einstellungen-kunde", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/einstellungen"), appPaths: ["/kunde/einstellungen", "/kunde/benachrichtigungen"] },
  { slug: "face-id-anmeldung", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/einstellungen#passkeys") },
  { slug: "geraet-wechseln", area: "selbst-tracker", group: "self-account", shot: mobile("guest", "/login/qr", "[data-testid=qr-login-code]"), appPaths: ["/login/qr", "/verbinden"] },
  { slug: "monats-newsletter-app", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/einstellungen#newsletter", "[data-testid=newsletter-toggle]"), appPaths: ["/newsletter/abmelden"] },
  { slug: "email-adresse-aendern", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/einstellungen#email", "[data-testid=email-change]") },
  { slug: "angemeldete-geraete", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/einstellungen#geraete", "[data-testid=devices-panel]") },
  { slug: "app-sperre", area: "selbst-tracker", group: "self-account", shot: mobile("self", "/kunde/einstellungen#app-sperre", "[data-testid=app-lock-settings]") },
  { slug: "daten-und-datenschutz", area: "selbst-tracker", group: "self-account" },

  // ── Coaches ────────────────────────────────────────────────────
  { slug: "coach-loslegen", area: "coach", group: "coach-start", shot: desktop("coach", "/app"), appPaths: ["/app"] },
  { slug: "suche-und-tour", area: "coach", group: "coach-start" },
  { slug: "coach-menue", area: "coach", group: "coach-start", shot: desktop("coach", "/app/vorlagen", "click:[aria-controls='nav-help--app-vorlagen']") },
  { slug: "tarif-und-abo", area: "coach", group: "coach-start", shot: desktop("coach", "/app/einstellungen/abo"), appPaths: ["/app/einstellungen/abo"] },
  { slug: "einstellungen-coach", area: "coach", group: "coach-start", shot: desktop("coach", "/app/einstellungen"), appPaths: ["/app/einstellungen", "/app/benachrichtigungen"] },
  { slug: "geraet-wechseln-coach", area: "coach", group: "coach-start", shot: desktop("coach", "/app/einstellungen#neues-geraet", "[data-testid=device-code-input]") },
  { slug: "email-adresse-aendern-coach", area: "coach", group: "coach-start", shot: desktop("coach", "/app/einstellungen#email", "[data-testid=email-change]") },
  { slug: "angemeldete-geraete-coach", area: "coach", group: "coach-start", shot: desktop("coach", "/app/einstellungen#geraete", "[data-testid=devices-panel]"), appPaths: ["/sicherheit"] },
  { slug: "monats-newsletter", area: "coach", group: "coach-start", shot: desktop("coach", "/app/einstellungen#newsletter", "[data-testid=newsletter-toggle]") },
  { slug: "face-id-anmeldung-coach", area: "coach", group: "coach-start", shot: desktop("guest", "/login") },
  { slug: "team-und-rechte", area: "coach", group: "coach-start", shot: desktop("coach", "/app/team"), appPaths: ["/app/team"] },
  { slug: "urlaubsvertretung", area: "coach", group: "coach-start", shot: desktop("coach", "/app/vertretung"), appPaths: ["/app/vertretung"] },
  { slug: "kunde-anlegen", area: "coach", group: "coach-clients", shot: desktop("coach", "/app/kunden/neu"), appPaths: ["/app/kunden/neu"] },
  { slug: "kundenakte", area: "coach", group: "coach-clients", shot: desktop("coach", "/app/kunden/{client}"), appPaths: ["/app/kunden", "/app/kunden/felder"] },
  { slug: "heute-liste", area: "coach", group: "coach-clients", shot: desktop("coach", "/app", "[data-testid=today-list]") },
  { slug: "kunden-vergleich", area: "coach", group: "coach-clients", shot: desktop("coach", "/app/kunden/vergleich?{compare}", "[data-testid=compare-table]"), appPaths: ["/app/kunden/vergleich"] },
  { slug: "fragen-kiste-und-gedaechtnis", area: "coach", group: "coach-clients", shot: desktop("coach", "/app/kunden/{client}", "[data-testid=coach-questions]") },
  { slug: "gruppen-und-sammelaktionen", area: "coach", group: "coach-clients", shot: desktop("coach", "/app/kunden/gruppen"), appPaths: ["/app/kunden/gruppen", "/app/gruppen"] },
  { slug: "datenimport", area: "coach", group: "coach-clients", shot: desktop("coach", "/app/import"), appPaths: ["/app/import", "/app/kunden/import"] },
  { slug: "interessenten", area: "coach", group: "coach-clients", shot: desktop("coach", "/app/interessenten"), appPaths: ["/app/interessenten"] },
  { slug: "trainingsplan-erstellen", area: "coach", group: "coach-training", shot: desktop("coach", "/app/training/{program}"), appPaths: ["/app/training"] },
  { slug: "ki-planentwurf", area: "coach", group: "coach-training", shot: desktop("coach", "/app/kunden/{client}/ki-plan", "scan:aiplan"), appPaths: ["/app/kunden/[id]/ki-plan"] },
  { slug: "vorlagen-bibliothek", area: "coach", group: "coach-training", shot: desktop("coach", "/app/vorlagen/ganzkoerper-einsteiger-studio"), appPaths: ["/app/vorlagen", "/app/vorlagen/[slug]"] },
  { slug: "uebungsbibliothek", area: "coach", group: "coach-training", shot: desktop("coach", "/app/training/uebungen"), appPaths: ["/app/training/uebungen"] },
  { slug: "eigene-uebungsvideos", area: "coach", group: "coach-training", shot: desktop("coach", "/app/training/uebungen/{squat}#uebungsvideo") },
  { slug: "trainingsanalyse", area: "coach", group: "coach-training", shot: desktop("coach", "/app/kunden/{client}/training-analyse"), appPaths: ["/app/kunden/[id]/training-analyse"] },
  { slug: "zirkel-im-plan", area: "coach", group: "coach-training", shot: desktop("coach", "/app/training/{circuitProgram}", "[data-testid=circuit-A]") },
  { slug: "erholung-kunden", area: "coach", group: "coach-training", shot: desktop("coach", "/app/kunden/{cycleClient}/gesundheit", "[data-testid=recovery-shared]") },
  { slug: "zyklus-kundinnen", area: "coach", group: "coach-training", shot: desktop("coach", "/app/kunden/{cycleClient}/gesundheit"), appPaths: ["/app/kunden/[id]/gesundheit"] },
  { slug: "lauftraining-kunden", area: "coach", group: "coach-training", shot: desktop("coach", "/app/kunden/{client}/laufen"), appPaths: ["/app/kunden/[id]/laufen", "/app/kunden/[id]/laufen/plan"] },
  { slug: "live-training", area: "coach", group: "coach-training", shot: desktop("coach", "/app/live"), appPaths: ["/app/live"] },
  { slug: "plan-warnungen-und-aenderungen", area: "coach", group: "coach-training", shot: desktop("coach", "/app/training/{lenaProgram}", "[data-testid=plan-warnings]") },
  { slug: "sammel-planwechsel", area: "coach", group: "coach-training", shot: desktop("coach", "/app/training/sammelwechsel", "[data-testid=bulk-clients]"), appPaths: ["/app/training/sammelwechsel"] },
  { slug: "ernaehrungsplan", area: "coach", group: "coach-nutrition", shot: desktop("coach", "/app/ernaehrung/{nutritionPlan}"), appPaths: ["/app/ernaehrung"] },
  { slug: "ernaehrungsziele-kunden", area: "coach", group: "coach-nutrition", shot: desktop("coach", "/app/kunden/{client}/ernaehrungsziele"), appPaths: ["/app/kunden/[id]/ernaehrungsziele"] },
  { slug: "speisekarten-scanner-kunden", area: "coach", group: "coach-nutrition" },
  { slug: "kuehlschrank-rezept-kunden", area: "coach", group: "coach-nutrition" },
  { slug: "mahlzeitenfotos-kommentieren", area: "coach", group: "coach-nutrition", shot: desktop("coach", "/app/kunden/{client}/mahlzeitenfotos"), appPaths: ["/app/kunden/[id]/mahlzeitenfotos"] },
  { slug: "einkaufsliste-kunden", area: "coach", group: "coach-nutrition", shot: desktop("coach", "/app/ernaehrung/{shoppingPlan}", "[data-testid=shopping-list]") },
  { slug: "lebensmittel-und-rezepte", area: "coach", group: "coach-nutrition", shot: desktop("coach", "/app/ernaehrung/rezepte"), appPaths: ["/app/ernaehrung/lebensmittel", "/app/ernaehrung/rezepte"] },
  { slug: "check-ins-einrichten", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/check-ins?tab=templates"), appPaths: ["/app/check-ins/vorlagen"] },
  { slug: "check-ins-pruefen", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/check-ins/{checkin}"), appPaths: ["/app/check-ins"] },
  { slug: "sprach-check-in", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/check-ins/{voiceCheckin}") },
  { slug: "ki-assistent", area: "coach", group: "coach-checkins" },
  { slug: "diktieren", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/einstellungen", "#diktat") },
  { slug: "ziel-prognose-kunden", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/kunden/{client}/fortschritt?metric=weight", "#prognose") },
  { slug: "abschluss-bericht", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/kunden/{client}/abschluss", "[data-testid=maintenance-plan]"), appPaths: ["/app/kunden/[id]/abschluss"] },
  { slug: "check-in-schnellmodus", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/check-ins/schnell", "[data-testid=quick-checkin]"), appPaths: ["/app/check-ins/schnell"] },
  { slug: "fortschritt-und-berichte", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/kunden/{client}/fortschritt"), appPaths: ["/app/kunden/[id]/fortschritt", "/app/berichte"] },
  { slug: "roadmap-und-tests", area: "coach", group: "coach-checkins", shot: desktop("coach", "/app/assessments"), appPaths: ["/app/assessments", "/app/roadmap-vorlagen", "/app/kunden/[id]/roadmap", "/app/kunden/[id]/assessments"] },
  { slug: "nachrichten-coach", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/nachrichten"), appPaths: ["/app/nachrichten"] },
  { slug: "ki-antworten-chat", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/nachrichten/{chatLena}", "click:[data-testid=chat-reply-button]", 2500) },
  { slug: "antwortzeit-versprechen", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/nachrichten"), appPaths: ["/app/nachrichten/einstellungen"] },
  { slug: "rundnachrichten", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/nachrichten/rundnachrichten"), appPaths: ["/app/nachrichten/rundnachrichten"] },
  { slug: "videos-und-videoanalyse", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/videos"), appPaths: ["/app/videos", "/app/videoanalyse"] },
  { slug: "community-und-challenges", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/community/{space}"), appPaths: ["/app/community"] },
  { slug: "team-challenges", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/challenges/{teamChallenge}", "[data-testid=team-board]"), appPaths: ["/app/challenges", "/app/challenges/[id]"] },
  { slug: "aufgaben-und-bibliothek", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/aufgaben"), appPaths: ["/app/aufgaben", "/app/bibliothek"] },
  { slug: "automatisierungen", area: "coach", group: "coach-communication", shot: desktop("coach", "/app/automatisierungen"), appPaths: ["/app/automatisierungen"] },
  { slug: "kalender", area: "coach", group: "coach-business", shot: desktop("coach", "/app/kalender"), appPaths: ["/app/kalender"] },
  { slug: "kalender-abo", area: "coach", group: "coach-business", shot: desktop("coach", "/app/kalender", "[data-testid=calendar-feed]") },
  { slug: "paketpreis-rechner", area: "coach", group: "coach-business", shot: desktop("coach", "/app/coach-einblicke/paketrechner"), appPaths: ["/app/coach-einblicke/paketrechner"] },
  { slug: "vertraege-und-pakete", area: "coach", group: "coach-business", shot: desktop("coach", "/app/vertraege/pakete"), appPaths: ["/app/vertraege"] },
  { slug: "zahlungen-und-rechnungen", area: "coach", group: "coach-business", shot: desktop("coach", "/app/zahlungen"), appPaths: ["/app/zahlungen"] },
  { slug: "rechnungsexport", area: "coach", group: "coach-business", shot: desktop("coach", "/app/zahlungen/export"), appPaths: ["/app/zahlungen/export"] },
  { slug: "umsatz-cockpit", area: "coach", group: "coach-business", shot: desktop("coach", "/app/umsatz"), appPaths: ["/app/umsatz"] },
  { slug: "kurse", area: "coach", group: "coach-business", shot: desktop("coach", "/app/kurse"), appPaths: ["/app/kurse"] },
  { slug: "studio", area: "coach", group: "coach-business", shot: desktop("coach", "/app/studio"), appPaths: ["/app/studio"] },
  { slug: "statistiken-und-kundenbindung", area: "coach", group: "coach-business", shot: desktop("coach", "/app/statistiken"), appPaths: ["/app/statistiken"] },
  { slug: "website", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/website"), appPaths: ["/app/website"] },
  { slug: "lead-quiz", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/interessenten/{quizLead}", "[data-testid=lead-quiz-card]") },
  { slug: "erfolgsgeschichten", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/website", "[data-testid=site-testimonials]") },
  { slug: "erfolgspost", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/kunden/{client}/erfolgspost", "[data-testid=social-slides]"), appPaths: ["/app/kunden/[id]/erfolgspost"] },
  { slug: "warteliste", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/warteliste", "[data-testid=waitlist-list]"), appPaths: ["/app/warteliste"] },
  { slug: "kunden-werben-kunden", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/kunden-werben", "[data-testid=referral-list]"), appPaths: ["/app/kunden-werben"] },
  { slug: "erfolgs-galerie", area: "coach", group: "coach-growth", shot: desktop("coach", "/coach/demo-coaching", "[data-testid=site-gallery]") },
  { slug: "tipp-karten", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/tipp-karten", "[data-testid=tip-preview]"), appPaths: ["/app/tipp-karten"] },
  { slug: "kunden-app-branding", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/branding"), appPaths: ["/app/branding"] },
  { slug: "abbruch-radar", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/kundenbindung", "click:[data-testid=radar-prepare]"), appPaths: ["/app/kundenbindung"] },
  { slug: "bewertungs-anfrage-meilenstein", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/kundenbindung?tab=pulse", "[data-testid=feedback-settings]") },
  { slug: "zufriedenheits-puls", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/kundenbindung?tab=pulse", "[data-testid=pulse-stats]") },
  { slug: "coach-einblicke", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/coach-einblicke", "[data-testid=capacity-planner]"), appPaths: ["/app/coach-einblicke"] },
  { slug: "zielvertrag-und-siegel", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/kunden/{client}/zielvertrag", "[data-testid=goal-contract]"), appPaths: ["/app/kunden/[id]/zielvertrag", "/kunde/zielvertrag"] },
  { slug: "kunden-binden", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/kunden/{client}", "[data-testid=daily-check-history]") },
  { slug: "steckbrief-und-anfragen", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/steckbrief"), appPaths: ["/app/steckbrief", "/app/anfragen"] },
  { slug: "empfehlen-coach", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/empfehlen"), appPaths: ["/app/empfehlen"] },
  { slug: "api-und-webhooks", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/integrationen"), appPaths: ["/app/integrationen"] },
  { slug: "datenschutz-coach", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/datenschutz"), appPaths: ["/app/datenschutz"] },
  { slug: "wunschliste", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/wuensche"), appPaths: ["/app/wuensche"] },
  { slug: "partner-bereich", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/partner"), appPaths: ["/app/partner"] },
  { slug: "support", area: "coach", group: "coach-growth", shot: desktop("coach", "/app/support"), appPaths: ["/app/support"] },

  // ── Super-Admin ────────────────────────────────────────────────
  { slug: "admin-zugang", area: "admin", group: "admin-start", shot: desktop("admin", "/admin"), appPaths: ["/admin"] },
  { slug: "organisationen", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/organisationen"), appPaths: ["/admin/organisationen"] },
  { slug: "benutzer", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/benutzer"), appPaths: ["/admin/benutzer"] },
  { slug: "tarife-und-preise", area: "admin", group: "admin-money", shot: desktop("admin", "/admin/tarife"), appPaths: ["/admin/tarife"] },
  { slug: "gutscheine", area: "admin", group: "admin-money", shot: desktop("admin", "/admin/gutscheine"), appPaths: ["/admin/gutscheine"] },
  { slug: "steckbriefe-pruefen", area: "admin", group: "admin-marketplace", shot: desktop("admin", "/admin/steckbriefe"), appPaths: ["/admin/steckbriefe"] },
  { slug: "bewertungen-pruefen", area: "admin", group: "admin-marketplace", shot: desktop("admin", "/admin/bewertungen"), appPaths: ["/admin/bewertungen"] },
  { slug: "system-und-schalter", area: "admin", group: "admin-operations", shot: desktop("admin", "/admin/system"), appPaths: ["/admin/system"] },
  { slug: "protokolle", area: "admin", group: "admin-operations", shot: desktop("admin", "/admin/protokoll"), appPaths: ["/admin/protokoll"] },
  { slug: "support-und-kontakt", area: "admin", group: "admin-operations", shot: desktop("admin", "/admin/support"), appPaths: ["/admin/support", "/admin/kontakt"] },
  { slug: "datenschutzanfragen", area: "admin", group: "admin-operations", shot: desktop("admin", "/admin/datenschutz"), appPaths: ["/admin/datenschutz"] },
  { slug: "systemwaechter", area: "admin", group: "admin-operations", shot: desktop("admin", "/admin/system", "[data-testid=system-watch]") },
  { slug: "steuer-export", area: "admin", group: "admin-money", shot: desktop("admin", "/admin/umsatz", "[data-testid=tax-export]") },
  { slug: "coach-gesundheit", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/coach-gesundheit"), appPaths: ["/admin/coach-gesundheit"] },
  { slug: "funktions-pfade", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/funktions-pfade"), appPaths: ["/admin/funktions-pfade"] },
  { slug: "tarif-ansicht", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/tarif-ansicht"), appPaths: ["/admin/tarif-ansicht"] },
  { slug: "gezielte-banner", area: "admin", group: "admin-operations", shot: desktop("admin", "/admin/system", "[data-testid=banner-admin]") },
  { slug: "wuensche-pruefen", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/wuensche?filter=alle"), appPaths: ["/admin/wuensche"] },
  { slug: "rueckgewinnung", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/rueckgewinnung"), appPaths: ["/admin/rueckgewinnung"] },
  { slug: "newsletter-verwalten", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/newsletter"), appPaths: ["/admin/newsletter"] },
  { slug: "partner-verwalten", area: "admin", group: "admin-money", shot: desktop("admin", "/admin/partner"), appPaths: ["/admin/partner"] },
  { slug: "ab-tests", area: "admin", group: "admin-customers", shot: desktop("admin", "/admin/ab-tests"), appPaths: ["/admin/ab-tests"] },
] as const satisfies readonly HelpArticleMeta[];

export type HelpSlug = (typeof helpArticles)[number]["slug"];
export type HelpGroup = (typeof helpArticles)[number]["group"];

export const articlesOf = (area: HelpArea): readonly HelpArticleMeta[] => helpArticles.filter((a) => a.area === area);
export const findArticle = (area: string, slug: string): HelpArticleMeta | undefined =>
  helpArticles.find((a) => a.area === area && a.slug === slug);

/** Bereich der Hilfe passend zum App-Bereich. */
export function helpAreaForPath(pathname: string): HelpArea {
  if (pathname.startsWith("/admin")) return "admin";
  if (pathname.startsWith("/app")) return "coach";
  return "selbst-tracker";
}

/**
 * Hilfeartikel zur aktuellen App-Seite (längster passender Pfad, `[id]` steht für ein beliebiges Segment).
 * Ohne Treffer: Übersicht des passenden Bereichs.
 */
export function helpHrefFor(pathname: string): string {
  const area = helpAreaForPath(pathname);
  const segs = pathname.replace(/\/+$/, "").split("/");
  let best: { slug: string; len: number } | null = null;
  for (const a of helpArticles as readonly HelpArticleMeta[]) {
    if (a.area !== area) continue;
    for (const p of a.appPaths ?? []) {
      const ps = p.split("/");
      if (ps.length > segs.length) continue;
      // Bereichsstart (/app, /kunde, /admin) gilt nur für die Startseite selbst
      if (ps.length <= 2 && ps.length !== segs.length) continue;
      if (!ps.every((s, i) => s === segs[i] || (s === "[id]" && segs[i] !== undefined && segs[i] !== ""))) continue;
      if (!best || ps.length > best.len) best = { slug: a.slug, len: ps.length };
    }
  }
  return best ? `/hilfe/${area}/${best.slug}` : `/hilfe/${area}`;
}
