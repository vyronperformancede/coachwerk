import type { Locale } from "@/i18n/config";

/**
 * Öffentliche Seite „Neuerungen“ (/neuerungen) in allen Sprachen.
 * CHANGELOG.md bleibt das technische Änderungsprotokoll für Entwickler; hier stehen nur
 * nutzersichtbare Neuerungen, ohne interne Begriffe (Pfade, Tabellen, Rollen wie „Super-Admin“).
 * Jede Sprache hat dieselben Einträge in derselben Reihenfolge (Unit-Test prüft das).
 * Neue Funktionen: Eintrag oben ergänzen – in de, en und tr.
 */
export interface Release {
  date: string; title: string; items: string[];
  /** Nur zeigen, wenn das Modul global freigeschaltet ist (z. B. Zyklus nach Rechtsprüfung). */
  requires?: "cycle" | "chatReply" | "voiceCheckin";
}

const de: Release[] = [
  { date: "2026-12-19", title: "Konto sofort löschen", items: [
    "In den Einstellungen löschst du dein Konto jetzt mit „Konto jetzt löschen“ sofort und endgültig. Läuft noch ein Abo, kündigst du es vorher direkt von dort aus. Hast du einen Coach, wird er informiert.",
  ] },
  { date: "2026-12-19", title: "Community: Personen blockieren", items: [
    "In der Community kannst du jetzt andere Mitglieder blockieren. Ihre Beiträge und Kommentare siehst du dann nicht mehr. Die Liste und „Blockierung aufheben“ findest du auf der Community-Seite.",
    "Konto löschen: Der Antrag zeigt jetzt, dass die Löschung spätestens innerhalb von 30 Tagen erfolgt.",
  ] },
  { date: "2026-12-19", title: "E-Mail-Adresse selbst ändern", items: [
    "In den Einstellungen änderst du jetzt die E-Mail-Adresse, mit der du dich anmeldest. Du bestätigst die Änderung per Link an die neue Adresse. Passwort, Zwei-Faktor-Anmeldung und Face ID bleiben gleich.",
  ] },
  { date: "2026-12-19", title: "Training: Verwerfen direkt per Papierkorb", items: [
    "Neben „Training abschließen“ sitzt jetzt ein Papierkorb. Damit verwirfst du ein Training direkt, nach einer kurzen Sicherheitsabfrage.",
  ] },
  { date: "2026-12-19", title: "Training: Tasten der Übungskarte erklärt, Überspringen mit Rückgängig", items: [
    "Lange drücken (am Computer: darüberfahren) zeigt bei jeder Taste der Übungskarte, was sie tut.",
    "Übersprungene Übungen zeigen jetzt klar, was gezählt wird, und lassen sich mit „Rückgängig“ zurückholen.",
  ] },
  { date: "2026-12-19", title: "Wochenkonto: Trainingstage automatisch höher", items: [
    "Im Modus „Bevorzugt auf Trainingstage“ bekommen deine eingetragenen Trainingstage im Vorschlag automatisch 10 % mehr. Die übrigen Tage gleichen aus, die Wochensumme bleibt gleich.",
  ] },
  { date: "2026-12-19", title: "Wochenkonto: eigene Untergrenze je Tag", items: [
    "„Kein Tag unter“ selbst einstellen, in Prozent des Tagesziels oder in kcal. Coaches können die Grenze für Kunden festlegen und sperren.",
    "Antippen und tippen ersetzt den alten Wert in den Tagesfeldern direkt.",
  ] },
  { date: "2026-12-19", title: "Wochenkonto: Kalorien je Tag schon ausgefüllt", items: [
    "In den Wochenkonto-Einstellungen stehen die vorgeschlagenen Kalorien je Tag jetzt direkt in den Feldern. Einen Tag hoch- oder runtersetzen, die übrigen Tage gleichen sofort aus.",
    "Auch weniger an einzelnen Tagen ist jetzt möglich, zum Beispiel Sonntag −300. Mit „Auf Vorschlag zurücksetzen“ ist alles wieder wie vorgeschlagen.",
  ] },
  { date: "2026-12-19", title: "Etikett-Scan, Rezept per Link, Protein-Preis und Essen rund ums Training", items: [
    "Etikett scannen: Nährwerttabelle fotografieren, die App liest die Werte direkt auf dem Handy ab. Das Foto wird nicht hochgeladen.",
    "Rezept per Link: Zutaten und Schritte aus einem Rezept im Internet übernehmen, die Nährwerte schätzt die App selbst aus der Lebensmittel-Datenbank.",
    "Protein-Preis: Preise eintragen und sehen, welche Eiweißquelle je 20 g Eiweiß am günstigsten ist, mit Vorschlägen aus der Einkaufsliste.",
    "Essen rund ums Training: aus deinen Trainingszeiten die Fenster für die Mahlzeit vorher, einen Snack und die Mahlzeit danach, mit Mengen passend zu deinem Gewicht.",
  ] },
  { date: "2026-12-19", title: "Angemeldete Geräte, Hinweis-Mail bei neuer Anmeldung und Fortschritt mit Familie teilen", items: [
    "Angemeldete Geräte: In den Einstellungen siehst du, wo dein Konto angemeldet ist, und meldest einzelne oder alle anderen Geräte aus der Ferne ab.",
    "Hinweis-Mail: Meldet sich dein Konto auf einem neuen Gerät an, bekommst du eine E-Mail mit Zeitpunkt und Gerät.",
    "Fortschritt mit Familie teilen: ein Link nur zum Ansehen mit Trainings pro Woche, Wochenserie und auf Wunsch Gewichtsveränderung. Gültigkeit wählbar, jederzeit zurückziehbar.",
  ] },
  { date: "2026-12-19", title: "Sammel-Planwechsel, Zufriedenheits-Puls und Bewertungs-Anfrage beim Meilenstein", items: [
    "Sammel-Planwechsel: mehrere Kunden auf einmal auf einen neuen Trainings- oder Ernährungsplan umstellen, individuelle Kopien zählen mit.",
    "Zufriedenheits-Puls: alle 8 Wochen eine kurze Frage von 0 bis 10 an deine Kunden, mit Durchschnitt, Verteilung und sofortigem Hinweis bei niedriger Bewertung.",
    "Bewertungs-Anfrage beim Meilenstein: automatisch um eine Erfolgsgeschichte bitten, wenn ein Kunde sein Ziel erreicht, 50 Trainings schafft oder 12 Wochen dabei ist.",
  ] },
  { date: "2026-12-19", title: "Training ohne Netz, Deload-Vorschlag, Trainingszeiten im Kalender und Serien-Joker", items: [
    "Training ohne Netz: Trainingswoche aufs Handy laden und im Studio ohne Empfang trainieren. Alles wird übertragen, sobald du wieder online bist.",
    "Deload-Vorschlag: Die App erkennt aus Trainingswochen, Anstrengung, Volumen und Erholungsampel, wann dir eine leichtere Woche guttut, und startet sie mit einem Tipp.",
    "Trainingszeiten im Kalender: feste Trainingstage und Uhrzeit festlegen, sie erscheinen über das Kalender-Abo in Google, Outlook oder Apple Kalender.",
    "Serien-Joker: 2 Joker pro Monat retten deine Gewohnheits-Serie, wenn du einen Tag verpasst hast.",
  ] },
  { date: "2026-12-18", title: "Geräte-Wechsel per QR-Code und Monats-Newsletter", items: [
    "Auf neuem Gerät anmelden: Das neue Handy zeigt einen QR-Code, du scannst ihn mit dem alten und bestätigst. Ohne Passwort, der Code gilt 3 Minuten.",
    "Kein Scanner zur Hand: den achtstelligen Code in den Einstellungen unter „Auf neuem Gerät anmelden“ eintippen.",
    "Monats-Newsletter: Am 1. jedes Monats kommen alle Neuerungen kurz per E-Mail. Abmelden mit einem Klick in der Mail oder in den Einstellungen.",
  ] },
  { date: "2026-12-18", title: "Warteliste, Kunden werben Kunden und Erfolgs-Galerie", items: [
    "Warteliste auf der Coach-Website: Interessenten tragen sich ein und sehen ihren Platz, Coaches bieten freie Plätze der Reihe nach an.",
    "Kunden werben Kunden: Kunden teilen ihren persönlichen Link, der Coach legt die Belohnung fest und hakt sie ab.",
    "Erfolgs-Galerie auf der Coach-Website: Ergebnisse von Kunden mit ausdrücklicher Website-Freigabe, ohne Fotos.",
  ] },
  { date: "2026-12-18", title: "Check-in-Schnellmodus, Kunden-Vergleich und Tipp-Karten", items: [
    "Check-in-Schnellmodus: offene Check-ins nacheinander per Tastatur prüfen, Textbausteine mit 1 bis 9 einfügen, mit Strg + Enter senden und weiter.",
    "Kunden-Vergleich: bis zu 4 Kunden nebeneinander mit Training, Ernährung, Check-ins, Stimmung, Gewicht und Abbruch-Risiko.",
    "Tipp-Karten: Fitness-Tipps, Mythen, Listen und Zitate als Instagram-Beitrag oder Story in deinem Branding herunterladen.",
  ] },
  { date: "2026-12-18", title: "Produkt-Duell, Koffein-Uhr und Protein-Verteilung", items: [
    "Produkt-Duell: zwei Produkte scannen und sofort sehen, welches besser in deine restlichen Makros von heute passt.",
    "Koffein-Uhr: Koffeinspiegel über den Tag, Wert zur Schlafenszeit und bis wann der letzte Kaffee geht.",
    "Protein-Verteilung: Eiweiß je Mahlzeit statt nur am Tag, mit Mengen-Tipps aus deinen Lebensmitteln für die schwächste Mahlzeit.",
  ] },
  { date: "2026-12-18", title: "Aufwärm-Rechner, Geräte-Gedächtnis, Belohnungen und Gym-Karte", items: [
    "Aufwärm-Rechner im Training: aus deinem Arbeitsgewicht entstehen passende Aufwärmsätze, mit einem Tipp übernommen.",
    "Geräte-Gedächtnis: Sitzhöhe, Pin und Griff je Übung und Studio merken. Beim nächsten Mal steht es direkt bei der Übung.",
    "Eigene Belohnungen: selbst festlegen, womit du dich belohnst, mit automatischem Fortschrittsbalken.",
    "Gym-Karte: dein Trainingstag als kleine Karte zum Drucken oder als Sperrbildschirm-Bild mit QR-Code.",
  ] },
  { date: "2026-12-18", title: "Wunschliste und Partner-Bereich", items: [
    "Wunschliste: Schlag Funktionen vor, die dir fehlen, und stimme für Wünsche anderer. Du siehst, was geplant und was schon umgesetzt ist.",
    "Partner-Bereich: Wer einen eigenen Gutscheincode hat, sieht Einlösungen, zahlende Kunden und die Provision je Monat, ohne Kundendaten.",
    "Hinweise im Portal erscheinen jetzt gezielt nur für die Gruppen und Tarife, die sie betreffen, und lassen sich wegklicken.",
  ] },
  { date: "2026-12-18", title: "Statusseite mit Verlauf und Fristen für Datenschutzanfragen", items: [
    "Die Statusseite zeigt jetzt die Verfügbarkeit der letzten 90 Tage als Tagesbalken und eine Liste vergangener Störungen.",
    "Datenschutzanfragen zeigen ihre Antwortfrist (ein Monat). 7 und 2 Tage vorher und bei Überschreitung kommt eine Erinnerung per E-Mail.",
  ] },
  { date: "2026-12-18", title: "Coach-Werkzeuge: Heute-Liste, Fragen-Kiste, Plan-Warnungen und mehr", items: [
    "Heute-Liste auf dem Dashboard: Check-ins, Abbruch-Risiko, offene Fragen, Geburtstage und gemerkte Dinge mit geschätzter Zeit.",
    "Fragen-Kiste: Kunden sammeln Fragen für das nächste Gespräch, Coaches sehen sie als Agenda mit passenden Daten und antworten direkt.",
    "Klienten-Gedächtnis: persönliche Notizen mit Erinnerung, sichtbar im Chat, nur fürs Team.",
    "Antwortzeit-Versprechen: Kunden sehen im Chat, wie schnell ihr Coach antwortet, Coaches eine Ampel für offene Nachrichten.",
    "Plan-Änderungen mit Begründung: Kunden sehen, was sich an ihrem Plan geändert hat und warum. Plan-Warnungen bei Übungen gegen Beschwerden oder fehlende Geräte.",
    "Abschluss-Bericht mit Erhaltungsplan, Paketpreis-Rechner und Kalender-Abo für Google, Apple und Outlook.",
  ] },
  { date: "2026-12-18", title: "Wochen-Liga, Trainingspartner und Coach-Matching-Quiz", items: [
    "Wochen-Liga: Punkte für Training, Aktivitäten, Ernährung, Gewohnheiten und Check-ins sammeln, montags steigen die besten 3 auf. Andere sehen nur deinen Spitznamen.",
    "Trainingspartner: mit einem Code verbinden, die Sätze des anderen live sehen und anfeuern (Selbst-Tracker).",
    "Coach-Matching-Quiz in „Coach finden“: ein paar Fragen, dann die passenden Coaches mit Begründung. Coaches können im Steckbrief einen Preis ab angeben.",
  ] },
  { date: "2026-12-18", title: "Haltungs-Check, Fortschritts-Zeitraffer und App-Sperre", items: [
    "Haltungs-Check: Die Kamera misst deine Haltung von vorne oder der Seite und zeigt einen Haltungswert mit passenden Übungen. Das Bild bleibt auf deinem Gerät.",
    "Fortschritts-Zeitraffer: deine Fortschrittsfotos als kurzes Video zum Speichern und Teilen.",
    "App-Sperre: Die App sperrt sich nach einer Weile ohne Nutzung und öffnet sich mit Face ID oder Fingerabdruck.",
  ] },
  { date: "2026-12-18", title: "Alltag: Schlaf-Coach, Atmen, Bewegungs-Snacks und Selbstversuch", items: [
    "Schlaf-Coach: Auswertung deiner letzten 14 Nächte mit passenden Tipps, zum Beispiel ob du nach Trainingstagen besser schläfst.",
    "Atmen gegen Stress: drei geführte Übungen mit Atemkreis.",
    "Bewegungs-Snacks: 2 Minuten Bewegung zwischendurch, mit Erinnerung im Takt deiner Wahl.",
    "Selbstversuch: eine Änderung 7 bis 28 Tage testen und mit den Tagen davor vergleichen.",
    "Große Ansicht: größere Schrift und Knöpfe und mehr Kontrast in der ganzen App.",
  ] },
  { date: "2026-12-18", title: "Restmakro-Puzzle, Vorrat, Kochmodus und Heißhunger-SOS", items: [
    "Restmakro-Puzzle: Die App zeigt, welche Kombination aus Lebensmitteln, die du oft isst, deine restlichen Makros heute am besten füllt, mit Grammangaben und einem Tipp ins Tagebuch.",
    "Tauschliste: Alternativen mit ähnlichem Makro-Profil und der Menge für gleich viele Kalorien.",
    "Vorrat mit Haltbarkeit: Was bald abläuft, steht oben, und die Einkaufsliste zeigt, was schon da ist.",
    "Kochmodus: Rezepte Schritt für Schritt, mit Vorlesen, Mengen für Erwachsene und Kinder und Bildschirm, der anbleibt.",
    "Heißhunger-SOS: ein geführter 5-Minuten-Ablauf und dein persönliches Muster nach Tageszeit und Art.",
  ] },
  { date: "2026-12-18", title: "Trainings-Kompass und Tagesform-Autopilot", items: [
    "Tagesform-Autopilot: Nach dem ersten Satz vergleicht die App mit dem letzten Mal und passt auf Wunsch die restlichen Gewichte an.",
    "Muskel-Balance: Welche Muskelgruppen in den letzten 4 Wochen zu kurz kamen, mit passenden Übungen zum Ausgleich.",
    "Muskelkater-Karte: Die App lernt, welche Übungen dir Muskelkater machen, und warnt, wenn dein Plan heute genau diese Muskeln trifft.",
    "Kraft-Prognose: Zielgewicht festlegen und sehen, wann du es voraussichtlich schaffst. Dazu deine beste Trainingszeit.",
    "Reha-Modus, Mobility-Routinen mit Timer und ein Rechner für Fitness-Rennen.",
  ] },
  { date: "2026-12-18", title: "Funktions-Entdecker", items: [
    "Auf deiner Startseite zeigt dir die App eine Funktion deines Tarifs, die du noch nie genutzt hast, mit einem Satz, was sie dir bringt. „Kenne ich schon“ blendet sie aus und zeigt die nächste.",
  ] },
  { date: "2026-12-18", title: "Für Coaches: Einblicke, Zielvertrag und Ergebnis-Siegel", items: [
    "Kapazitäts-Planer: Aus Check-ins und Nachrichten der letzten 4 Wochen siehst du, wie ausgelastet du bist und wie viele Kunden noch passen.",
    "Plan-Wirksamkeit: Welche deiner Trainings-Vorlagen im Schnitt den meisten Fortschritt und die beste Check-in-Treue bringen.",
    "Klienten-Zwillinge: In der Kundenakte frühere Kunden mit ähnlichem Start und was bei ihnen funktioniert hat.",
    "Zielvertrag: Ziel mit Meilensteinen, die sich aus Messwerten automatisch abhaken, digital von Coach und Kunde bestätigt.",
    "Ergebnis-Siegel: Echte, anonyme Durchschnittsergebnisse deiner Kunden auf deiner Website, berechnet von der App.",
    "Check-in-Vorschau: Kunden sehen vor dem Abschicken ihre Woche in Zahlen und können sie in die Notiz übernehmen.",
  ] },
  { date: "2026-12-18", title: "Wenn-Dann-Pläne und Gewohnheits-Ketten", items: [
    "Wenn-Dann-Plan: Verknüpfe jede Gewohnheit mit einem festen Moment, zum Beispiel „Wenn ich morgens aufstehe, dann 2 Liter Wasser trinken“.",
    "Gewohnheits-Ketten: Hänge Gewohnheiten aneinander. Die Kette zeigt, was als Nächstes dran ist, und meldet, wenn sie heute geschafft ist.",
  ] },
  { date: "2026-12-18", title: "Wochenkonto 2.0 und Makros in Prozent", items: [
    "Wochenkonto einstellen: Starttag der Woche wählen, Gespartes bevorzugt auf Trainingstage verteilen und Protein fix halten, sodass sich nur Kohlenhydrate und Fett anpassen.",
    "Extra-Kalorien für einzelne Tage, zum Beispiel Samstag +500. Die übrigen Tage sparen das automatisch ein.",
    "Schalter Tag/Woche im Tagebuch: Wochenziel − bisher = übrig auf einen Blick.",
    "Makroziele wahlweise in Gramm oder Prozent eingeben.",
  ] },
  { date: "2026-12-18", title: "Einblicke aus deinen eigenen Daten", items: [
    "Persönliche Zusammenhänge: Die App findet Muster in deinen letzten 60 Tagen, zum Beispiel wie dein Schlaf dein Training beeinflusst.",
    "Plateau-Detektiv: Steht dein Gewicht still, zeigt die App mögliche Gründe aus deinen Daten.",
    "Kleidungs-Ziel: Nimm ein Kleidungsstück als Ziel und verfolge den passenden Umfang und deine Anproben.",
    "Zeitkapsel: Schreib deinem zukünftigen Ich. Die Nachricht bleibt versiegelt bis zum gewählten Tag.",
  ] },
  { date: "2026-12-18", title: "Ernährung: Wochenkonto, Augenmaß und Pausen", items: [
    "Wochen-Kalorienkonto: Dein Tagesziel × 7 als Wochenbudget. Die App zeigt, was du gespart hast, und wie viel du an den restlichen Tagen essen kannst.",
    "Augenmaß-Training: Kalorien erst schätzen, dann auflösen. So trainierst du dein Gefühl für Portionen und siehst, ob du besser wirst.",
    "Tracking-Pause: Urlaub oder Feiertage mit klarer Regel planen (Gewicht halten, nur wiegen oder komplette Pause). Pausentage zählen nicht fürs Wochenkonto.",
  ] },
  { date: "2026-12-18", title: "Training passt sich deiner Lage an", items: [
    "15-Minuten-Version: Bei wenig Zeit startest du deinen Plantag mit 3 Übungen, je 2 Sätzen und kurzen Pausen.",
    "Reise-Modus: Wähle die Geräte, die du dabei hast. Fehlende Geräte werden durch passende Übungen für denselben Muskel ersetzt.",
    "Comeback-Plan: Nach 14 Tagen Pause starten die nächsten 5 Trainings mit weniger Gewicht und steigern sich von selbst.",
    "Gegen mein früheres Ich: Vergleiche jeden Satz mit deinen Werten von vor 4, 8 oder 12 Wochen.",
  ] },
  { date: "2026-12-18", title: "Ernährungstagebuch neu aufgebaut", items: [
    "Oben steht jetzt die Tagesrechnung „Ziel − Bisher = Übrig“, darunter die Mahlzeiten in Tagesreihenfolge: Frühstück, Snack 1, Mittagessen, Snack 2, Abendessen und Snack 3, jeweils mit üblicher Uhrzeit.",
    "Neues goldenes Plus unten rechts: Lebensmittel, Aktivität, Wasser oder Gewicht eintragen. Bei Lebensmitteln wählst du danach die Mahlzeit, die zur Uhrzeit passende ist markiert.",
    "Kommende Tage lassen sich jetzt antippen, so planst du zum Beispiel morgen schon vor.",
  ] },
  { date: "2026-12-18", title: "Aufgeräumtes Menü für Kunden und Selbst-Tracker", items: [
    "Das Menü der App ist jetzt in aufklappbare Gruppen sortiert: Mein Coaching, Gesundheit & Alltag, Motivation & Community sowie Konto & Vertrag. Oben bleiben Start, Training, Ernährung, Fortschritt und Nachrichten.",
    "Neben jedem Menüpunkt erklärt ein „?“ kurz, wofür er da ist.",
    "Unter Einstellungen › Menü-Reihenfolge sortierst du Punkte und ganze Gruppen nach deinem Geschmack.",
  ] },
  { date: "2026-12-18", title: "Vorschau immer oben", items: [
    "Wochen-Video, Jahresrückblick, Fortschrittskarte und Erfolgspost sind jetzt gleich aufgebaut: oben die Vorschau, darunter die Einstellungen. Jede Änderung siehst du sofort in der Vorschau. Am Computer bleibt die Vorschau rechts beim Scrollen sichtbar.",
  ] },
  { date: "2026-12-17", title: "Übungsinfo schon beim Aussuchen", items: [
    "Auch in „Übung auswählen“ hat jede Übung jetzt ein „i“: Beschreibung, Ausführung und häufige Fehler ansehen, bevor du sie hinzufügst. Gilt im Training, bei eigenen Zirkeln und für Coaches im Planer und Live-Training.",
    "Ist ein Fenster wie die Übungsauswahl offen, scrollt die Seite dahinter nicht mehr mit.",
  ] },
  { date: "2026-12-17", title: "Freies Training: Zeit startet erst, wenn du loslegst", items: [
    "Beim Öffnen von „Freies Training“ läuft die Trainingszeit noch nicht. Sie startet mit „Start“ oder automatisch, sobald du den ersten Satz abhakst. So zählt die Zeit fürs Übungen-Aussuchen nicht mit.",
  ] },
  { date: "2026-12-17", title: "Übungsbeschreibungen auf Englisch und Türkisch", items: [
    "Beschreibung, Ausführungsschritte und häufige Fehler aller 260 Übungen der Bibliothek gibt es jetzt auch auf Englisch und Türkisch. Die App zeigt automatisch die Fassung in deiner Sprache.",
    "Neu: Beim Training zeigt das „i“ an jeder Übung Beschreibung, Ausführung und häufige Fehler, für Kunden und Selbst-Tracker.",
  ] },
  { date: "2026-12-17", title: "Übungsnamen auf Türkisch", items: [
    "Auf Türkisch zeigt die App jetzt türkische Übungsnamen (z. B. „Barfiks“, „Şınav“, „Halter ile Squat“), wie auf den Muskelbildern. Gängige Studiobegriffe bleiben, wie sie sind.",
    "Die Übungssuche findet Übungen auf Deutsch, Englisch und Türkisch. Eigene Übungen können zusätzlich einen türkischen Namen bekommen.",
    "Lieblingsübung im Jahresrückblick und Top-Übungen im Kundenbericht erscheinen jetzt in deiner Sprache.",
  ] },
  { date: "2026-12-17", title: "13 neue Ratgeber", items: [
    "Acht weitere Ratgeber: hybrides Coaching für Personal Trainer, Ernährungscoaching online, Abnehmen ohne Muskelverlust, Muskelaufbau für Anfänger, Fortschritt messen, Kunden motivieren, Datenschutz im Coaching und Gewohnheiten aufbauen.",
    "Neue Ratgeber zu Coaching-Plattformen, Kundengewinnung, Preisen im Online-Coaching, Makros und Trainingsplänen, auf Deutsch, Englisch und Türkisch.",
    "Auf der Startseite findest du jetzt eine Auswahl der Ratgeber.",
  ] },
  { date: "2026-12-17", title: "Check-in per Sprache", requires: "voiceCheckin", items: [
    "Deine Kunden sprechen ihren Check-in einfach ins Handy, zum Beispiel: „82,4 Kilo, vier Trainings, Schlaf eher mittel, das Knie zwickt.“",
    "Die KI trägt Gewicht, Skalen, Ja/Nein-Fragen und Texte in die passenden Fragen ein. Der Kunde prüft alles und sendet selbst ab.",
    "Du bekommst zum Check-in eine kurze Zusammenfassung mit den Punkten, die du nicht übersehen solltest, und den vollständigen Text. Jeder Kunde willigt vorher selbst ein.",
  ] },
  { date: "2026-12-17", title: "Erholungsampel aus Wearable-Daten", items: [
    "Schlaf, Ruhepuls und HRV ergeben jeden Morgen eine Ampel: Die App vergleicht die Werte der letzten Nacht mit deinem eigenen Durchschnitt.",
    "An roten Tagen startet dein Training automatisch leichter (−20 % Gewicht, ein Satz weniger), an gelben Tagen gibt es einen Vorschlag mit −10 %. „Normal trainieren“ geht immer.",
    "Werte von Hand eintragen oder automatisch per Kurzbefehl aus Apple Health senden – auch von Garmin, Oura, Polar oder Whoop, wenn sie dorthin synchronisieren.",
    "Freiwillig und privat: Coaches sehen die Werte nur mit deiner Freigabe. Abschalten und Löschen geht jederzeit.",
  ] },
  { date: "2026-12-17", title: "Kühlschrank-Rezept", items: [
    "Kühlschrank oder Vorrat fotografieren: Die KI erkennt, was da ist, und schlägt drei Rezepte für eine Portion vor.",
    "Die Rezepte passen zu deinen restlichen Werten von heute, mit Zutaten, Zubereitung und geschätzten Makros. Das passendste steht oben.",
    "Wünsche wie vegetarisch oder viel Eiweiß und die verfügbare Zeit berücksichtigen; falsch erkannte Zutaten abwählen und neu vorschlagen lassen.",
    "Das gekochte Rezept mit einem Tipp ins Tagebuch eintragen. Fotos und Ergebnisse werden nicht gespeichert, dein Name wird nicht übertragen.",
  ] },
  { date: "2026-12-17", title: "Wochen-Video", items: [
    "Jeden Montag gibt es deine letzte Woche als kurzes Video: Trainings, Trainingszeit, bewegtes Gewicht, neue Bestwerte, Kilometer und der Vergleich zur Vorwoche, mit hochzählenden Zahlen.",
    "Du wählst bis zu fünf Werte, auf Wunsch mit Vornamen und Link, und speicherst oder teilst das Video direkt als Story oder Reel. Dein Gewicht ist nie vorausgewählt.",
    "Das Video entsteht nur auf deinem Gerät. Für Kunden mit eigenem Coach-Branding erscheint es in Logo und Farbe des Coaches.",
  ] },
  { date: "2026-12-17", title: "Urlaubsvertretung für Coaches", items: [
    "Neu unter „Verwaltung“: Plane eine Vertretung aus deinem Team, die in deinem Urlaub Chat und Check-ins deiner Kunden übernimmt.",
    "Deine Kunden bekommen auf Wunsch sofort einen kurzen Hinweis im Chat, wer sie betreut, und schreiben einfach wie gewohnt weiter.",
    "Die Vertretung sieht nur Name, Chat und Check-ins, nur im gewählten Zeitraum. Danach bekommst du eine Übergabe-Notiz und siehst, was erledigt wurde. Im Tarif Business.",
  ] },
  { date: "2026-12-16", title: "Ziel-Prognose: Wann erreichst du dein Ziel?", items: [
    "Neu auf der Fortschrittsseite: „Wenn du so weitermachst, erreichst du dein Ziel am …“ – berechnet aus dem Trend deiner Messwerte, mit Kurve bis zum Zielwert.",
    "Mit Zieldatum siehst du, ob du im Plan bist und welches Tempo pro Woche nötig wäre.",
    "Mit dem Regler „Was wäre, wenn …“ probierst du ein anderes Wochentempo aus und siehst sofort das neue Datum.",
    "Für Kunden, Selbst-Tracker und in der Kundenakte für Coaches. Ohne KI, ohne Zusatzkosten, in allen Tarifen.",
  ] },
  { date: "2026-12-16", title: "Umsatz-Cockpit mit Prognose", items: [
    "Neu unter „Auswertung“: Umsatz diesen Monat, was bis Monatsende noch kommt, dein wiederkehrender Umsatz und eine Prognose für die nächsten 3 Monate.",
    "Die Prognose rechnet aus deinen Verträgen und trennt „sicher“ (Mindestlaufzeit, Kündigungsfrist) von „wahrscheinlich“. Kunden mit hohem Abbruchrisiko sind als gefährdet markiert.",
    "„Jetzt handeln“ zeigt, wo Umsatz wartet: auslaufende Verträge, Kündigungen, offene Angebote, überfällige Zahlungen und Kunden, die für ein Upgrade passen, jeweils mit passendem Knopf.",
    "Neue Dashboard-Kachel „Umsatz-Prognose“. Ohne KI, ohne Zusatzkosten, im Tarif Business.",
  ] },
  { date: "2026-12-16", title: "Erfolgspost für Social Media", items: [
    "Coaches machen aus der Erfolgsgeschichte eines Kunden mit einem Klick einen Instagram-Beitrag, eine Story oder ein kurzes Reel – mit Vorher/Nachher, Gewichtsverlauf, Bestwerten und Zitat im eigenen Branding.",
    "Gezeigt wird nur, was der Kunde selbst freigibt. Er wählt Fotos, Zahlen und wie sein Name erscheint und kann die Freigabe jederzeit widerrufen.",
    "Dazu gibt es einen Textvorschlag mit Hashtags in Deutsch, Englisch oder Türkisch.",
  ] },
  { date: "2026-12-16", title: "KI-Planentwurf aus der Anamnese", items: [
    "In der Kundenakte entwirft die KI per Klick aus Anamnesebogen, Zielen und Verletzungen einen kompletten Trainings- und Ernährungsplan.",
    "Du siehst Begründung, Prüfpunkte, Trainingstage mit Übungen und Mahlzeiten mit Ziel- und Ist-Werten und übernimmst den Entwurf in deine Plan-Editoren.",
    "Übungen kommen nur aus der Übungsbibliothek, Lebensmittel aus der Grunddatenbank, Nährwerte rechnet die App. Der Kunde willigt vorher ein, Namen und Kontaktdaten werden nicht übertragen.",
  ] },
  { date: "2026-12-16", title: "KI-Antworten im Chat in deinem Stil", requires: "chatReply", items: [
    "Im Chat mit einem Kunden schlägt dir die KI auf Knopfdruck drei Antworten vor: kurz, ausführlich oder mit Rückfrage.",
    "Sie schreibt in deinem Ton. Dafür lernt sie aus deinen Textbausteinen, deinen eigenen Stil-Hinweisen und deinen bisherigen Nachrichten.",
    "Du übernimmst einen Vorschlag ins Eingabefeld, passt ihn an und sendest selbst. Nichts geht automatisch raus, und jeder Kunde willigt vorher selbst ein.",
  ] },
  { date: "2026-12-16", title: "Lead-Quiz für deine Coach-Website", items: [
    "Besucher deiner Website beantworten 6 kurze Fragen zu Ziel, Erfahrung, Trainingstagen, Ort, größter Hürde und Startzeitpunkt.",
    "Sie sehen sofort eine Plan-Vorschau mit Beispielwoche, Trainingsaufbau, Ernährungsschwerpunkt und den ersten 4 Wochen.",
    "Wer dir die Antworten schickt, landet als bewerteter Interessent (heiß, warm, kalt) mit allen Antworten bei „Interessenten“, und du bekommst einen Hinweis. Ohne KI, ohne Zusatzkosten, ab Professional.",
  ] },
  { date: "2026-12-16", title: "Kunden-App im eigenen Branding", items: [
    "Im Business-Tarif sehen deine Kunden dein Logo, deine Farbe und deinen App-Namen statt A-I-1.",
    "Lade ein eigenes App-Icon hoch: Es erscheint auf dem Startbildschirm, wenn Kunden die App installieren, auf iPhone und Android.",
    "Auf Wunsch läuft die Kunden-App unter deiner eigenen Domain, zum Beispiel app.dein-coaching.de, mit automatischem SSL-Zertifikat.",
  ] },
  { date: "2026-12-16", title: "Abbruch-Radar für Coaches", items: [
    "Das Abbruch-Radar unter „Kundenbindung“ zeigt früh, welche Kunden abspringen könnten: weniger in der App, ausgelassene Check-ins, weniger Training oder Ernährungseinträge, sinkende Stimmung, offene Zahlungen.",
    "Jede Einstufung nennt ihre Gründe. Dazu gibt es einen fertigen Nachrichtenvorschlag in der Sprache des Kunden, den du anpasst und direkt in den Chat sendest.",
    "Auf dem Dashboard zeigt die Kachel „Abbruch-Radar“ die dringendsten Kunden, die du noch nicht angesprochen hast. Ohne KI, ohne Zusatzkosten, für Kunden unsichtbar.",
  ] },
  { date: "2026-12-16", title: "Team-Challenges mit Live-Rangliste", items: [
    "Coaches starten Challenges aus Vorlagen wie „100.000 Schritte“, „50 Laufkilometer“ oder „21 Tage am Stück“.",
    "Neue Kennzahlen: Laufkilometer, Kilometer aller Ausdaueraktivitäten, aktive Tage und die längste Serie aktiver Tage.",
    "Teams: Kunden wählen ihr Team selbst oder der Coach teilt zu. Gewertet wird der Durchschnitt pro Mitglied oder die Summe.",
    "Team-Rangliste und Einzelrangliste aktualisieren sich live, mit Medaillen für die ersten drei.",
    "Wer möchte, blendet sich für andere aus der Rangliste aus und zählt trotzdem für sein Team.",
  ] },
  { date: "2026-12-16", title: "Zyklusbasiertes Training", requires: "cycle", items: [
    "Freiwillig für Frauen: Die App schätzt deine Zyklusphase aus deinen Einträgen und zeigt dir passende Trainingshinweise.",
    "An leichteren Tagen startest du dein Training mit einem Tipp 10 % leichter. Jeden Satz kannst du trotzdem frei anpassen.",
    "Auf Wunsch steigt dein eigenes Kalorienziel in der Lutealphase leicht an (Standard +150 kcal).",
    "Deine Daten bleiben privat: Coaches sehen die Phase nur, wenn du sie freigibst. Abschalten und Löschen geht jederzeit.",
  ] },
  { date: "2026-12-16", title: "Einkaufsliste mit Meal-Prep", items: [
    "Aus dem Ernährungsplan entsteht automatisch eine Einkaufsliste, sortiert nach Supermarkt-Abteilungen. Ohne Plan nutzt sie dein Tagebuch der letzten 7 Tage.",
    "Wähle Startdatum, 3 bis 14 Tage und für wie viele Personen du kochst – alle Mengen rechnen sofort mit, Rezepte werden in Zutaten aufgelöst.",
    "Im Laden abhaken, Erledigtes ausblenden, eigene Artikel ergänzen und die Liste teilen. Funktioniert auch ohne Netz.",
    "Neuer Reiter „Meal-Prep“: wie viele Boxen du brauchst und was in jede Box kommt.",
  ] },
  { date: "2026-12-16", title: "KI-Formcheck per Kamera", items: [
    "Handy hinstellen und trainieren: Die App zählt deine Wiederholungen, sagt sie an und gibt Technik-Hinweise – etwa wenn die Knie nach innen fallen, die Hüfte durchhängt oder du nicht tief genug gehst.",
    "Für Kniebeuge, Liegestütz, Ausfallschritt, Schulterdrücken, Bizepscurl und Hüftheben – unter „Training“ oder direkt bei der Übung im laufenden Training.",
    "Nach dem Satz siehst du, wie viele Wiederholungen sauber waren, und trägst sie mit einem Tipp ein.",
    "Das Kamerabild wird nur auf deinem Gerät ausgewertet. Es wird nichts hochgeladen oder gespeichert.",
  ] },
  { date: "2026-12-16", title: "Speisekarten-Scanner", items: [
    "Im Restaurant die Speisekarte fotografieren: Die KI liest die Gerichte und schätzt Kalorien und Makros für eine übliche Portion.",
    "Die App zeigt dir die drei Gerichte, die am besten zu deinen restlichen Werten von heute passen – mit kurzer Erklärung und Bestelltipp.",
    "Wünsche wie vegetarisch, vegan, wenig Kohlenhydrate oder viel Eiweiß berücksichtigen; das gewählte Gericht mit einem Tipp ins Tagebuch eintragen.",
    "Fotos und Ergebnisse werden nicht gespeichert, dein Name wird nicht übertragen.",
  ] },
  { date: "2026-12-15", title: "Eigene Zirkel speichern", items: [
    "Unter „Meine Zirkel“ baust du dir eigene Zirkel aus beliebigen Übungen – mit Wiederholungen oder Zeit je Übung – und startest sie jederzeit wieder.",
    "Zirkel-Vorlagen lassen sich aufklappen: Du siehst alle Übungen, bevor du startest.",
  ] },
  { date: "2026-12-15", title: "Zirkeltraining mit AMRAP und EMOM", items: [
    "Coaches fassen Übungen im Plan zu einem Zirkel zusammen: klassisch mit Runden und Pausen, AMRAP (so viele Runden wie möglich) oder EMOM (jede Minute eine Übung).",
    "Im Training führt dich die App Runde für Runde: aktuelle und nächste Übung groß im Blick, Pausen starten automatisch, mit Signaltönen und Vibration.",
    "Am Ende siehst du Gesamtzeit, geschaffte Runden und Rundenzeiten – dein Coach auch, direkt in der Kundenakte.",
    "Selbst-Tracker bilden eigene Zirkel im freien Training oder starten eine der neuen Zirkel-Vorlagen.",
  ] },
  { date: "2026-12-15", title: "Lauftraining bis zum Marathon", items: [
    "Laufpläne für 5 km, 10 km, Halbmarathon und Marathon: Ziel, Wettkampftag und Trainingstage wählen – mit Zieltempos aus deiner Zielzeit.",
    "Läufe mit Distanz, Zeit, Pace und Puls eintragen; Wochenkilometer, Bestzeiten und Wettkampfprognose auf einen Blick.",
    "GPX-Import aus Strava, Garmin oder deiner Uhr: Strecke auf der Karte (OpenStreetMap), Höhenprofil und Kilometer-Splits. Start und Ziel werden auf Wunsch ausgeblendet.",
    "Coaches legen Laufpläne in der Kundenakte an und sehen alle Läufe ihrer Kunden.",
  ] },
  { date: "2026-12-15", title: "Anmelden mit Face ID", items: [
    "Melde dich ohne Passwort an: mit Face ID, Touch ID, Fingerabdruck oder Windows Hello.",
    "Einmal in den Einstellungen unter „Passkeys“ einrichten, dann auf der Anmeldeseite „Mit Face ID / Passkey anmelden“ tippen.",
    "Fingerabdruck und Gesicht verlassen nie dein Gerät. Mit Zwei-Faktor-Anmeldung fragen wir den Code weiterhin ab.",
  ] },
  { date: "2026-12-14", title: "Übersichtlicheres Coach-Menü", items: [
    "Das Menü ist in Gruppen sortiert: oben die wichtigsten Punkte, darunter Coaching, Inhalte & Community, Vertrieb & Finanzen, Auswertung und Verwaltung zum Aufklappen.",
    "Ein kleines „?“ neben jedem Punkt erklärt kurz, was sich dahinter verbirgt – mit Link zur passenden Anleitung.",
    "Die eigene Reihenfolge bleibt: Du sortierst die Punkte innerhalb jeder Gruppe und die Gruppen selbst in den Einstellungen.",
  ] },
  { date: "2026-12-14", title: "Fairere Empfehlungen", items: [
    "Coaches bekommen den Gratismonat nur für neue Coaches mit eigenem Coach-Abo – nicht für Klienten oder Selbst-Tracker.",
    "Die Gutschrift ist höchstens so hoch wie der Monatsbeitrag der geworbenen Person.",
    "Empfehlungen, die nicht zählen, siehst du mit Grund in deiner Übersicht.",
  ] },
  { date: "2026-12-13", title: "Verbesserungen aus dem großen Portal-Test", items: [
    "Formulare behalten deine Eingaben, wenn beim Speichern etwas fehlt.",
    "Mengen mit Komma (z. B. 7,5 g) werden überall richtig gespeichert.",
    "Fortgesetzte Trainings werden zuverlässig gespeichert.",
    "Selbst-Tracker kündigen ihr Abo direkt über die Kündigungsseite und bekommen sofort eine Bestätigung per E-Mail.",
    "Übungsnamen und automatische Nachrichten erscheinen auf Englisch und Türkisch – Nachrichten in der Sprache des Kunden.",
  ] },
  { date: "2026-12-13", title: "Kunden binden", items: [
    "Erfolgsgeschichten deiner Kunden auf deiner Coach-Website.",
    "Pausieren statt kündigen: Abos lassen sich für einige Monate ruhen lassen.",
    "Automatische Geburtstags- und Jubiläumsgrüße.",
    "Tägliche Tagesform deiner Kunden auf einen Blick.",
  ] },
  { date: "2026-12-13", title: "Trainings-Werkzeuge", items: [
    "Coaches laden eigene Übungsvideos hoch.",
    "Übung im Training tauschen, wenn ein Gerät belegt ist.",
    "Intervall-Timer für EMOM, AMRAP und Tabata sowie ein Scheiben-Rechner.",
    "Posen-Hilfe für vergleichbare Fortschrittsfotos.",
  ] },
  { date: "2026-12-13", title: "Ernährungsziele, Fastentimer und Supplements", items: [
    "Eigene Ziele für Trainings- und Ruhetage.",
    "Adaptives Kalorienziel auf Basis deines Gewichtsverlaufs.",
    "Fastentimer und Supplement-Plan.",
  ] },
  { date: "2026-12-13", title: "Werkzeuge fürs Coaching-Geschäft", items: [
    "Rechnungen als DATEV-Export für die Buchhaltung.",
    "Anhänge in Support-Anfragen.",
    "Notizen per Sprache diktieren.",
    "Storno- und Korrekturbelege mit eigener Nummer entstehen automatisch beim Stornieren oder Erstatten – auch im DATEV-Export.",
    "Termine lassen sich direkt bearbeiten und verschieben – dein Kunde wird automatisch benachrichtigt.",
  ] },
  { date: "2026-12-13", title: "Jahresrückblick und Ratgeber", items: [
    "Persönlicher Jahresrückblick mit Trainings, Fortschritt und Erfolgen.",
    "Neue Ratgeber-Artikel rund um Online-Coaching, Kalorienbedarf und Check-ins.",
  ] },
  { date: "2026-12-12", title: "Suche, Profilbilder und Einführungstour", items: [
    "Globale Suche mit Strg+K bzw. ⌘+K.",
    "Profilbilder für Kunden.",
    "Kurze Einführungstour beim ersten Anmelden.",
  ] },
  { date: "2026-12-12", title: "Rundnachrichten und Community", items: [
    "Rundnachrichten an alle oder ausgewählte Kunden, auch geplant.",
    "Fotos und Videos in Community-Beiträgen.",
  ] },
  { date: "2026-12-12", title: "Ernährung und Vorlagen", items: [
    "Mahlzeitenfotos im Ernährungstagebuch, die dein Coach kommentieren kann.",
    "Vorlagen-Bibliothek mit fertigen Trainings- und Ernährungsplänen.",
  ] },
  { date: "2026-12-12", title: "Motivation und Wachstum", items: [
    "Erfolge und Abzeichen für Kunden und Selbst-Tracker.",
    "Teilbare Fortschrittskarten.",
    "Empfehlungsprogramm und Gutscheincodes.",
    "Pakete direkt auf der Coach-Website buchen (sobald der Coach Online-Zahlungen aktiviert hat).",
  ] },
  { date: "2026-12-12", title: "Hilfe-Center, Sprachen und Rechner", items: [
    "Hilfe-Center mit Anleitungen zum Lesen und als PDF.",
    "Die App gibt es auf Deutsch, Englisch und Türkisch.",
    "Kostenlose Fitness-Rechner für Kalorienbedarf, Makros und Körperfett – ohne Anmeldung.",
    "Kurze Funktionsvideos auf der Startseite.",
  ] },
  { date: "2026-12-11", title: "Selbst-Tracker und Coach finden", items: [
    "Training, Ernährung und Fortschritt auch ohne Coach festhalten – mit den Abos Basic, Plus und Premium und 7 Tagen kostenlos testen.",
    "Coaches stellen sich mit einem geprüften Steckbrief vor; Selbst-Tracker fragen an und vereinbaren einen Kennenlerntermin.",
    "Nach der Zusage nimmst du deine bisherigen Daten mit – nur die Bereiche, denen du zustimmst.",
    "Bewertungen von betreuten Kunden, vor der Veröffentlichung geprüft.",
    "Muskelbilder zu den Übungen.",
  ] },
  { date: "2026-12-10", title: "Start von A-I-1", items: [
    "Kundenverwaltung, Interessenten, Verträge, Pakete und Rechnungen.",
    "Trainings- und Ernährungspläne, Workout-Tracker mit Offline-Speicherung.",
    "Check-ins, Fortschritt mit Messwerten und Fotos, Gewohnheiten und Aktivitäten.",
    "Nachrichten, Kalender, Dokumente, Gruppen, Kurse und Automatisierungen.",
    "Kunden-App zum Installieren auf dem Smartphone, mit Benachrichtigungen.",
    "Datenschutz-Funktionen wie Datenexport und Löschung sowie Anmeldung mit zweitem Faktor.",
  ] },
];

const en: Release[] = [
  { date: "2026-12-19", title: "Delete your account instantly", items: [
    "In the settings you can now delete your account immediately and permanently with “Delete account now”. If a subscription is still running, cancel it first right from there. If you have a coach, they are informed.",
  ] },
  { date: "2026-12-19", title: "Community: block people", items: [
    "You can now block other members in the community. You will no longer see their posts and comments. The list and \"Unblock\" are on the community page.",
    "Delete account: the request now states that deletion takes place within 30 days at the latest.",
  ] },
  { date: "2026-12-19", title: "Change your email address yourself", items: [
    "In settings you can now change the email address you sign in with. You confirm the change via a link sent to the new address. Your password, two-factor sign-in and Face ID stay the same.",
  ] },
  { date: "2026-12-19", title: "Training: discard right from the bin", items: [
    "There's now a bin next to “Finish workout”. Use it to discard a workout straight away, after a short confirmation.",
  ] },
  { date: "2026-12-19", title: "Training: exercise card buttons explained, skip with undo", items: [
    "Press and hold (on a computer: hover) any button on an exercise card to see what it does.",
    "Skipped exercises now say clearly what counts and can be brought back with “Undo”.",
  ] },
  { date: "2026-12-19", title: "Weekly budget: training days higher automatically", items: [
    "In “Mainly on training days” mode, your training days automatically get 10 % more in the suggestion. The other days balance it out and the weekly total stays the same.",
  ] },
  { date: "2026-12-19", title: "Weekly budget: your own minimum per day", items: [
    "Set \"No day below\" yourself, as a percentage of your daily goal or in kcal. Coaches can set and lock it for clients.",
    "Tapping a day field and typing now replaces the old value right away.",
  ] },
  { date: "2026-12-19", title: "Weekly budget: calories per day already filled in", items: [
    "The weekly budget settings now show the suggested calories per day right in the fields. Move a day up or down and the other days balance it at once.",
    "Fewer calories on single days are now possible too, for example Sunday −300. \"Reset to suggestion\" puts everything back.",
  ] },
  { date: "2026-12-19", title: "Label scan, recipe from a link, protein price and eating around training", items: [
    "Scan a label: take a photo of the nutrition table, the app reads the values right on your phone. The photo is not uploaded.",
    "Recipe from a link: take ingredients and steps from a recipe on the web, the app estimates the nutrition itself from the food database.",
    "Protein price: enter prices and see which protein source is cheapest per 20 g of protein, with suggestions from your shopping list.",
    "Eating around training: from your training times, the windows for the meal before, a snack and the meal after, with amounts that fit your weight.",
  ] },
  { date: "2026-12-19", title: "Signed-in devices, alert email on new sign-in and sharing progress with family", items: [
    "Signed-in devices: settings show where your account is signed in, and you can sign out single devices or all others remotely.",
    "Alert email: when your account signs in on a new device, you get an email with time and device.",
    "Share progress with family: a view-only link with workouts per week, weekly streak and optionally weight change. Choose how long it is valid, withdraw it any time.",
  ] },
  { date: "2026-12-19", title: "Bulk plan change, satisfaction pulse and review request at a milestone", items: [
    "Bulk plan change: move several clients to a new training or nutrition plan at once, individual copies included.",
    "Satisfaction pulse: a short question from 0 to 10 to your clients every 8 weeks, with average, distribution and an instant alert on low ratings.",
    "Review request at a milestone: automatically ask for a success story when a client reaches their goal, completes 50 workouts or has been with you for 12 weeks.",
  ] },
  { date: "2026-12-19", title: "Offline training, deload suggestion, training times in your calendar and streak jokers", items: [
    "Train without signal: save your training week to your phone and train at the gym without reception. Everything is sent once you are back online.",
    "Deload suggestion: the app recognises from training weeks, effort, volume and the recovery light when a lighter week will do you good, and starts it with one tap.",
    "Training times in your calendar: set fixed training days and a time, they appear in Google, Outlook or Apple Calendar via the calendar subscription.",
    "Streak jokers: 2 jokers per month save your habit streak when you missed a day.",
  ] },
  { date: "2026-12-18", title: "Switch devices with a QR code and monthly newsletter", items: [
    "Sign in on a new device: the new phone shows a QR code, you scan it with the old one and confirm. No password, the code is valid for 3 minutes.",
    "No scanner at hand: type the eight-character code in settings under \"Sign in on a new device\".",
    "Monthly newsletter: on the 1st of each month all updates arrive briefly by email. Unsubscribe with one click in the email or in settings.",
  ] },
  { date: "2026-12-18", title: "Waitlist, clients refer clients and success gallery", items: [
    "Waitlist on the coach website: people sign up and see their spot, coaches offer free spots in order.",
    "Clients refer clients: clients share their personal link, the coach sets the reward and ticks it off.",
    "Success gallery on the coach website: results of clients who explicitly approved the website display, without photos.",
  ] },
  { date: "2026-12-18", title: "Check-in quick mode, client comparison and tip cards", items: [
    "Check-in quick mode: review open check-ins one after another by keyboard, insert snippets with 1 to 9, send with Ctrl + Enter and move on.",
    "Client comparison: up to 4 clients side by side with training, nutrition, check-ins, mood, weight and churn risk.",
    "Tip cards: download fitness tips, myths, lists and quotes as an Instagram post or story in your branding.",
  ] },
  { date: "2026-12-18", title: "Product duel, caffeine clock and protein distribution", items: [
    "Product duel: scan two products and instantly see which one fits your remaining macros for today better.",
    "Caffeine clock: your caffeine level through the day, the value at bedtime and until when your last coffee is fine.",
    "Protein distribution: protein per meal instead of only per day, with amount tips from your own foods for the weakest meal.",
  ] },
  { date: "2026-12-18", title: "Warm-up calculator, machine memory, rewards and gym card", items: [
    "Warm-up calculator in your workout: your working weight turns into matching warm-up sets, added with one tap.",
    "Machine memory: save seat height, pin and grip per exercise and gym. Next time it shows right at the exercise.",
    "Own rewards: decide how you treat yourself, with an automatic progress bar.",
    "Gym card: your workout day as a small card to print or as a lock screen image with a QR code.",
  ] },
  { date: "2026-12-18", title: "Wishlist and partner area", items: [
    "Wishlist: suggest features you are missing and vote for other people's wishes. You can see what is planned and what is already done.",
    "Partner area: anyone with their own promo code sees redemptions, paying customers and commission per month, without customer data.",
    "Notices in the portal now appear only for the groups and plans they concern, and can be dismissed.",
  ] },
  { date: "2026-12-18", title: "Status page with history and deadlines for privacy requests", items: [
    "The status page now shows availability for the last 90 days as daily bars and a list of past incidents.",
    "Privacy requests show their answer deadline (one month). You get an email reminder 7 and 2 days before and when it has passed.",
  ] },
  { date: "2026-12-18", title: "Coach tools: today list, question box, plan warnings and more", items: [
    "Today list on the dashboard: check-ins, churn risk, open questions, birthdays and remembered items with estimated time.",
    "Question box: clients collect questions for the next talk, coaches see them as an agenda with matching data and answer directly.",
    "Client memory: personal notes with reminders, shown in the chat, team only.",
    "Reply time promise: clients see in the chat how fast their coach replies, coaches get a traffic light for open messages.",
    "Plan changes with a reason: clients see what changed in their plan and why. Plan warnings for exercises that clash with complaints or missing equipment.",
    "Closing report with maintenance plan, package price calculator and calendar subscription for Google, Apple and Outlook.",
  ] },
  { date: "2026-12-18", title: "Weekly league, training partner and coach matching quiz", items: [
    "Weekly league: collect points for training, activities, nutrition, habits and check-ins; every Monday the top 3 move up. Others only see your nickname.",
    "Training partner: connect with a code, see each other's sets live and cheer each other on (self-trackers).",
    "Coach matching quiz in “Find a coach”: a few questions, then the matching coaches with reasons. Coaches can add a starting price to their profile.",
  ] },
  { date: "2026-12-18", title: "Posture check, progress timelapse and app lock", items: [
    "Posture check: the camera measures your posture from the front or side and shows a posture score with matching exercises. The image stays on your device.",
    "Progress timelapse: your progress photos as a short video to save and share.",
    "App lock: the app locks after a while without use and opens with Face ID or fingerprint.",
  ] },
  { date: "2026-12-18", title: "Everyday: sleep coach, breathing, movement snacks and self-experiment", items: [
    "Sleep coach: review of your last 14 nights with matching tips, for example whether you sleep better after training days.",
    "Breathing against stress: three guided exercises with a breathing circle.",
    "Movement snacks: 2 minutes of movement in between, with reminders at the interval you choose.",
    "Self-experiment: test a change for 7 to 28 days and compare it with the days before.",
    "Large view: bigger text and buttons and more contrast across the whole app.",
  ] },
  { date: "2026-12-18", title: "Macro puzzle, pantry, cooking mode and craving SOS", items: [
    "Macro puzzle: the app shows which combination of foods you eat often best fills your remaining macros today, with gram amounts and one tap into the diary.",
    "Swap list: alternatives with a similar macro profile and the amount for the same calories.",
    "Pantry with best-before dates: what expires soon is at the top, and the shopping list shows what you already have.",
    "Cooking mode: recipes step by step, read aloud, amounts for adults and children and a screen that stays on.",
    "Craving SOS: a guided 5-minute routine and your personal pattern by time of day and type.",
  ] },
  { date: "2026-12-18", title: "Training compass and daily form autopilot", items: [
    "Daily form autopilot: after the first set the app compares with last time and, if you want, adjusts the remaining weights.",
    "Muscle balance: which muscle groups fell short over the last 4 weeks, with matching exercises to even it out.",
    "Soreness map: the app learns which exercises make you sore and warns you when today's plan hits exactly those muscles.",
    "Strength forecast: set a target weight and see when you will probably reach it. Plus your best training time.",
    "Rehab mode, mobility routines with a timer and a fitness race calculator.",
  ] },
  { date: "2026-12-18", title: "Feature discovery", items: [
    "Your home page shows you a feature of your plan you have never used, with one sentence on what it does for you. “I know it” hides it and shows the next one.",
  ] },
  { date: "2026-12-18", title: "For coaches: insights, goal contract and results seal", items: [
    "Capacity planner: from check-ins and messages of the last 4 weeks you see how busy you are and how many more clients fit.",
    "Plan effectiveness: which of your training templates bring the most progress and best check-in adherence on average.",
    "Client twins: in the client file, earlier clients with a similar start and what worked for them.",
    "Goal contract: a goal with milestones that tick off automatically from measurements, confirmed digitally by coach and client.",
    "Results seal: real, anonymous average results of your clients on your website, calculated by the app.",
    "Check-in preview: before submitting, clients see their week in numbers and can add it to their note.",
  ] },
  { date: "2026-12-18", title: "If-then plans and habit chains", items: [
    "If-then plan: link each habit to a fixed moment, for example “If I get up in the morning, then drink 2 litres of water”.",
    "Habit chains: string habits together. The chain shows what is up next and tells you when it is done for today.",
  ] },
  { date: "2026-12-18", title: "Weekly budget 2.0 and macros in percent", items: [
    "Set up the weekly budget: choose the start day, spread savings mainly on training days and keep protein fixed so only carbs and fat adjust.",
    "Extra calories for single days, for example Saturday +500. The other days save it automatically.",
    "Day/week switch in the diary: weekly goal − eaten = left at a glance.",
    "Enter macro goals in grams or percent.",
  ] },
  { date: "2026-12-18", title: "Insights from your own data", items: [
    "Personal patterns: the app finds patterns in your last 60 days, for example how your sleep affects your training.",
    "Plateau detective: if your weight stands still, the app shows possible reasons from your data.",
    "Clothing goal: take a piece of clothing as your goal and track the matching measurement and your try-ons.",
    "Time capsule: write to your future self. The message stays sealed until the day you choose.",
  ] },
  { date: "2026-12-18", title: "Nutrition: weekly account, eyeball training and breaks", items: [
    "Weekly calorie account: your daily goal × 7 as a weekly budget. The app shows what you saved and how much you can eat on the remaining days.",
    "Eyeball training: estimate the calories first, then reveal them. This trains your feel for portions and shows whether you are improving.",
    "Tracking break: plan holidays or festive days with a clear rule (maintain weight, weigh only or full break). Break days don't count for the weekly account.",
  ] },
  { date: "2026-12-18", title: "Training adapts to your situation", items: [
    "15-minute version: when time is short, start your plan day with 3 exercises, 2 sets each and short rests.",
    "Travel mode: pick the equipment you have with you. Missing equipment is replaced with matching exercises for the same muscle.",
    "Comeback plan: after a 14-day break, your next 5 workouts start with less weight and build up on their own.",
    "Me vs. my past self: compare every set with your numbers from 4, 8 or 12 weeks ago.",
  ] },
  { date: "2026-12-18", title: "Food diary rebuilt", items: [
    "At the top you now see the daily sum “goal − so far = left”, followed by the meals in daily order: breakfast, snack 1, lunch, snack 2, dinner and snack 3, each with its usual time.",
    "New gold plus at the bottom right: log food, activity, water or weight. For food you then pick the meal; the one matching the time is highlighted.",
    "Upcoming days can now be tapped, so you can plan tomorrow ahead.",
  ] },
  { date: "2026-12-18", title: "A tidier menu for clients and self-trackers", items: [
    "The app menu is now sorted into collapsible groups: My coaching, Health & daily life, Motivation & community and Account & contract. Home, Training, Nutrition, Progress and Messages stay at the top.",
    "A “?” next to each menu item briefly explains what it is for.",
    "Under Settings › Menu order you arrange items and whole groups the way you like.",
  ] },
  { date: "2026-12-18", title: "Preview always on top", items: [
    "Weekly video, year in review, progress card and success post now share the same layout: preview on top, settings below. Every change shows up in the preview right away. On a computer the preview stays visible on the right while you scroll.",
  ] },
  { date: "2026-12-17", title: "Exercise info while picking", items: [
    "“Choose exercise” now has an “i” on every exercise too: see the description, steps and common mistakes before you add it. Works in workouts, own circuits and for coaches in the plan builder and live training.",
    "While a window such as the exercise picker is open, the page behind it no longer scrolls.",
  ] },
  { date: "2026-12-17", title: "Free workout: the clock starts when you do", items: [
    "Opening “Free workout” no longer starts the workout clock. It starts when you tap “Start” or automatically when you tick off your first set, so picking exercises does not count.",
  ] },
  { date: "2026-12-17", title: "Exercise descriptions in English and Turkish", items: [
    "Description, steps and common mistakes for all 260 library exercises are now also available in English and Turkish. The app automatically shows the version in your language.",
    "New: during a workout, the “i” on each exercise shows its description, steps and common mistakes, for clients and self-trackers.",
  ] },
  { date: "2026-12-17", title: "Exercise names in Turkish", items: [
    "In Turkish, the app now shows Turkish exercise names (e.g. “Barfiks”, “Şınav”, “Halter ile Squat”), just like the muscle images. Common gym terms stay as they are.",
    "Exercise search finds exercises in German, English and Turkish. Your own exercises can also get a Turkish name.",
    "The favourite exercise in the year in review and the top exercises in client reports now appear in your language.",
  ] },
  { date: "2026-12-17", title: "13 new guides", items: [
    "Eight more guides: hybrid coaching for personal trainers, nutrition coaching online, losing weight without losing muscle, building muscle for beginners, measuring progress, motivating clients, data protection in coaching and building habits.",
    "New guides on coaching platforms, getting clients, pricing online coaching, macros and training plans, in German, English and Turkish.",
    "The home page now shows a selection of guides.",
  ] },
  { date: "2026-12-17", title: "Check-in by voice", requires: "voiceCheckin", items: [
    "Your clients simply speak their check-in into their phone, for example: “82.4 kilos, four workouts, sleep so-so, knee twinges.”",
    "The AI puts weight, scales, yes/no answers and texts into the matching questions. The client checks everything and submits it themselves.",
    "With each check-in you get a short summary of the points you shouldn't miss, plus the full text. Every client consents beforehand.",
  ] },
  { date: "2026-12-17", title: "Recovery light from wearable data", items: [
    "Sleep, resting heart rate and HRV turn into a traffic light every morning: the app compares last night's values with your own average.",
    "On red days your workout starts lighter automatically (−20% weight, one set fewer); on yellow days you get a suggestion with −10%. “Train normally” is always possible.",
    "Enter values manually or send them automatically from Apple Health via a shortcut – also from Garmin, Oura, Polar or Whoop if they sync there.",
    "Voluntary and private: coaches only see the values if you share them. You can switch it off and delete it at any time.",
  ] },
  { date: "2026-12-17", title: "Fridge recipe", items: [
    "Photograph your fridge or pantry: the AI recognises what you have and suggests three single-serving recipes.",
    "The recipes fit what you have left for today, with ingredients, method and estimated macros. The best fit is at the top.",
    "Take preferences such as vegetarian or high protein and the time you have into account; deselect wrongly recognised ingredients and get new suggestions.",
    "Log the recipe you cooked to your diary in one tap. Photos and results are not stored, and your name is not transmitted.",
  ] },
  { date: "2026-12-17", title: "Weekly video", items: [
    "Every Monday you get your last week as a short video: workouts, training time, weight lifted, new personal records, kilometres and the comparison with the week before, with counting numbers.",
    "You pick up to five values, optionally with your first name and a link, and save or share the video straight away as a story or reel. Your weight is never preselected.",
    "The video is made on your device only. For clients with their coach's own branding it appears in the coach's logo and colour.",
  ] },
  { date: "2026-12-17", title: "Holiday cover for coaches", items: [
    "New under “Admin”: plan cover from your team that takes over chat and check-ins for your clients while you are on holiday.",
    "If you like, your clients immediately get a short note in the chat saying who looks after them, and simply keep writing as usual.",
    "Your cover only sees name, chat and check-ins, and only during the chosen period. Afterwards you get a handover note and see what was done. In the Business plan.",
  ] },
  { date: "2026-12-16", title: "Goal forecast: when will you reach your goal?", items: [
    "New on the progress page: “If you keep this up, you will reach your goal on …” – calculated from the trend of your measurements, with a chart up to the target value.",
    "With a target date you can see whether you are on track and which pace per week would be needed.",
    "Use the “What if …” slider to try a different weekly pace and see the new date immediately.",
    "For clients, self-trackers and in the client file for coaches. No AI, no extra costs, in all plans.",
  ] },
  { date: "2026-12-16", title: "Revenue cockpit with forecast", items: [
    "New under “Insights”: revenue this month, what is still coming by month end, your recurring revenue and a forecast for the next 3 months.",
    "The forecast is calculated from your contracts and separates “secured” (minimum term, notice period) from “likely”. Clients with a high churn risk are marked as at risk.",
    "“Act now” shows where revenue is waiting: expiring contracts, cancellations, open offers, overdue payments and clients ready for an upgrade, each with a matching button.",
    "New dashboard tile “Revenue forecast”. No AI, no extra costs, in the Business plan.",
  ] },
  { date: "2026-12-16", title: "Success post for social media", items: [
    "With one click, coaches turn a client's success story into an Instagram post, story or short reel – with before/after, weight curve, personal records and quote in their own branding.",
    "Only what the client approves is shown. Clients choose photos, numbers and how their name appears, and can withdraw consent at any time.",
    "A suggested caption with hashtags in German, English or Turkish is included.",
  ] },
  { date: "2026-12-16", title: "AI plan draft from the intake form", items: [
    "In the client profile, the AI drafts a complete training and nutrition plan from the intake form, goals and injuries with one click.",
    "You see the rationale, points to check, training days with exercises and meals with target and actual values, and adopt the draft into your plan editors.",
    "Exercises come only from the exercise library, foods from the base database, and the app calculates the nutrition values. The client consents first; names and contact details are not sent.",
  ] },
  { date: "2026-12-16", title: "AI chat replies in your style", requires: "chatReply", items: [
    "In a chat with a client, the AI suggests three replies at the push of a button: short, detailed or with a follow-up question.",
    "It writes in your tone, learning from your snippets, your own style notes and your previous messages.",
    "You move a suggestion into the input field, adjust it and send it yourself. Nothing goes out automatically, and every client consents beforehand.",
  ] },
  { date: "2026-12-16", title: "Lead quiz for your coach website", items: [
    "Visitors to your website answer 6 quick questions about goal, experience, training days, location, biggest obstacle and start date.",
    "They instantly see a plan preview with a sample week, training structure, nutrition focus and the first 4 weeks.",
    "Anyone who sends you their answers appears as a rated lead (hot, warm, cold) with all answers under “Leads”, and you get a notification. No AI, no extra cost, from Professional.",
  ] },
  { date: "2026-12-16", title: "Client app in your own branding", items: [
    "In the Business plan your clients see your logo, your colour and your app name instead of A-I-1.",
    "Upload your own app icon: it appears on the home screen when clients install the app, on iPhone and Android.",
    "If you like, the client app runs on your own domain, for example app.your-coaching.com, with an automatic SSL certificate.",
  ] },
  { date: "2026-12-16", title: "Churn radar for coaches", items: [
    "The churn radar under “Retention” shows early which clients might drop out: less time in the app, skipped check-ins, less training or fewer food entries, falling mood, open payments.",
    "Every rating names its reasons. You also get a ready message suggestion in the client's language that you adjust and send straight to the chat.",
    "On the dashboard, the “Churn radar” tile shows the most urgent clients you haven't contacted yet. No AI, no extra cost, invisible to clients.",
  ] },
  { date: "2026-12-16", title: "Team challenges with live leaderboard", items: [
    "Coaches start challenges from templates such as “100,000 steps”, “50 running kilometers” or “21 days in a row”.",
    "New metrics: running kilometers, kilometers across all endurance activities, active days and the longest streak of active days.",
    "Teams: clients choose their team or the coach assigns them. Scoring is the average per member or the sum.",
    "Team and individual leaderboards update live, with medals for the top three.",
    "Anyone who wants to can hide from the leaderboard for others and still count for their team.",
  ] },
  { date: "2026-12-16", title: "Cycle-based training", requires: "cycle", items: [
    "Voluntary for women: the app estimates your cycle phase from your entries and shows you fitting training tips.",
    "On lighter days you start your workout 10% lighter with one tap. You can still adjust every set freely.",
    "If you like, your own calorie goal rises slightly in the luteal phase (+150 kcal by default).",
    "Your data stays private: coaches only see the phase if you share it. You can switch it off and delete it at any time.",
  ] },
  { date: "2026-12-16", title: "Shopping list with meal prep", items: [
    "Your nutrition plan automatically turns into a shopping list sorted by store section. Without a plan it uses your diary of the last 7 days.",
    "Pick the start date, 3 to 14 days and how many people you cook for – all amounts update instantly, recipes are broken down into ingredients.",
    "Tick items off in the store, hide ticked items, add your own items and share the list. Works without signal, too.",
    "New “Meal prep” tab: how many boxes you need and what goes into each one.",
  ] },
  { date: "2026-12-16", title: "AI form check via camera", items: [
    "Prop up your phone and train: the app counts your reps, calls them out and gives technique cues – for example when your knees cave in, your hips sag or you don't go deep enough.",
    "For squats, push-ups, lunges, shoulder presses, biceps curls and hip raises – under “Training” or right at the exercise during a workout.",
    "After the set you see how many reps were clean and enter them with one tap.",
    "The camera image is analysed only on your device. Nothing is uploaded or stored.",
  ] },
  { date: "2026-12-16", title: "Menu scanner", items: [
    "Photograph the menu at a restaurant: the AI reads the dishes and estimates calories and macros for a typical portion.",
    "The app shows you the three dishes that best fit what you have left for today – with a short explanation and an ordering tip.",
    "Take preferences such as vegetarian, vegan, low carb or high protein into account; log the chosen dish to your diary in one tap.",
    "Photos and results are not stored, and your name is not transmitted.",
  ] },
  { date: "2026-12-15", title: "Save your own circuits", items: [
    "Under “My circuits” you build your own circuits from any exercises – with reps or time per exercise – and start them again anytime.",
    "Circuit templates can be expanded: you see all exercises before you start.",
  ] },
  { date: "2026-12-15", title: "Circuit training with AMRAP and EMOM", items: [
    "Coaches group exercises in the plan into a circuit: classic with rounds and rests, AMRAP (as many rounds as possible) or EMOM (one exercise every minute).",
    "During the workout the app guides you round by round: current and next exercise in large type, rests start automatically, with beeps and vibration.",
    "At the end you see the total time, completed rounds and round times – and so does your coach, right in the client file.",
    "Self-trackers build their own circuits in a free workout or start one of the new circuit templates.",
  ] },
  { date: "2026-12-15", title: "Running up to the marathon", items: [
    "Running plans for 5K, 10K, half marathon and marathon: choose goal, race day and training days – with target paces from your goal time.",
    "Log runs with distance, time, pace and heart rate; weekly distance, personal bests and race prediction at a glance.",
    "GPX import from Strava, Garmin or your watch: route on the map (OpenStreetMap), elevation profile and kilometre splits. Start and finish can be hidden.",
    "Coaches create running plans in the client file and see all their clients' runs.",
  ] },
  { date: "2026-12-15", title: "Sign in with Face ID", items: [
    "Sign in without a password: with Face ID, Touch ID, fingerprint or Windows Hello.",
    "Set it up once in your settings under “Passkeys”, then tap “Sign in with Face ID / passkey” on the sign-in page.",
    "Your fingerprint and face never leave your device. With two-factor sign-in we still ask for the code.",
  ] },
  { date: "2026-12-14", title: "A clearer coach menu", items: [
    "The menu is sorted into groups: the most important items at the top, below them Coaching, Content & community, Sales & finance, Insights and Administration to expand.",
    "A small “?” next to each item briefly explains what it is – with a link to the matching guide.",
    "Your own order stays: you sort the items within each group and the groups themselves in the settings.",
  ] },
  { date: "2026-12-14", title: "Fairer referrals", items: [
    "Coaches earn the free month only for new coaches with their own coach plan, not for clients or self-trackers.",
    "The credit is at most the monthly fee of the referred person.",
    "Referrals that do not count are shown with the reason in your overview.",
  ] },
  { date: "2026-12-13", title: "Improvements from the big portal test", items: [
    "Forms keep what you entered when something is missing on save.",
    "Amounts with decimals (e.g. 7.5 g) are saved correctly everywhere.",
    "Resumed workouts are saved reliably.",
    "Self-trackers cancel their subscription directly via the cancellation page and get an email confirmation right away.",
    "Exercise names and automatic messages appear in English and Turkish – messages in the client's language.",
  ] },
  { date: "2026-12-13", title: "Client retention", items: [
    "Your clients' success stories on your coach website.",
    "Pause instead of cancel: subscriptions can rest for a few months.",
    "Automatic birthday and anniversary greetings.",
    "Your clients' daily check at a glance.",
  ] },
  { date: "2026-12-13", title: "Training tools", items: [
    "Coaches upload their own exercise videos.",
    "Swap an exercise during a workout when equipment is taken.",
    "Interval timer for EMOM, AMRAP and Tabata plus a plate calculator.",
    "Pose guide for comparable progress photos.",
  ] },
  { date: "2026-12-13", title: "Nutrition goals, fasting timer and supplements", items: [
    "Separate goals for training and rest days.",
    "Adaptive calorie goal based on your weight trend.",
    "Fasting timer and supplement plan.",
  ] },
  { date: "2026-12-13", title: "Tools for your coaching business", items: [
    "Invoices as a DATEV export for your accountant.",
    "Attachments in support requests.",
    "Dictate notes by voice.",
    "Cancellation and correction documents with their own number are created automatically on cancellation or refund – also in the DATEV export.",
    "Edit and reschedule appointments directly – your client is notified automatically.",
  ] },
  { date: "2026-12-13", title: "Year in review and guides", items: [
    "Personal year in review with workouts, progress and achievements.",
    "New guide articles on online coaching, calorie needs and check-ins.",
  ] },
  { date: "2026-12-12", title: "Search, profile pictures and intro tour", items: [
    "Global search with Ctrl+K or ⌘+K.",
    "Profile pictures for clients.",
    "Short intro tour on first sign-in.",
  ] },
  { date: "2026-12-12", title: "Broadcasts and community", items: [
    "Broadcast messages to all or selected clients, also scheduled.",
    "Photos and videos in community posts.",
  ] },
  { date: "2026-12-12", title: "Nutrition and templates", items: [
    "Meal photos in the food diary that your coach can comment on.",
    "Template library with ready-made training and nutrition plans.",
  ] },
  { date: "2026-12-12", title: "Motivation and growth", items: [
    "Achievements and badges for clients and self-trackers.",
    "Shareable progress cards.",
    "Referral program and discount codes.",
    "Book packages directly on the coach website (once the coach has enabled online payments).",
  ] },
  { date: "2026-12-12", title: "Help center, languages and calculators", items: [
    "Help center with guides to read online and as PDF.",
    "The app is available in German, English and Turkish.",
    "Free fitness calculators for calorie needs, macros and body fat – no sign-up.",
    "Short feature videos on the home page.",
  ] },
  { date: "2026-12-11", title: "Self-trackers and Find a coach", items: [
    "Track training, nutrition and progress without a coach – with the Basic, Plus and Premium plans and a 7-day free trial.",
    "Coaches present themselves with a verified profile; self-trackers send a request and book an intro call.",
    "After agreeing, you take your previous data with you – only the areas you consent to.",
    "Reviews from coached clients, checked before they are published.",
    "Muscle images for exercises.",
  ] },
  { date: "2026-12-10", title: "Launch of A-I-1", items: [
    "Client management, leads, contracts, packages and invoices.",
    "Training and nutrition plans, workout tracker that also works offline.",
    "Check-ins, progress with measurements and photos, habits and activities.",
    "Messages, calendar, documents, groups, courses and automations.",
    "Client app to install on your phone, with notifications.",
    "Privacy features such as data export and deletion, plus two-factor sign-in.",
  ] },
];

const tr: Release[] = [
  { date: "2026-12-19", title: "Hesabı anında sil", items: [
    "Ayarlarda hesabını artık „Hesabı şimdi sil“ ile hemen ve kalıcı olarak silebilirsin. Devam eden bir abonelik varsa önce oradan iptal edersin. Bir koçun varsa bilgilendirilir.",
  ] },
  { date: "2026-12-19", title: "Topluluk: kişileri engelle", items: [
    "Toplulukta artık diğer üyeleri engelleyebilirsin. Gönderilerini ve yorumlarını artık görmezsin. Liste ve \"Engeli kaldır\" topluluk sayfasında.",
    "Hesabı sil: Talep artık silme işleminin en geç 30 gün içinde yapıldığını gösteriyor.",
  ] },
  { date: "2026-12-19", title: "E-posta adresini kendin değiştir", items: [
    "Ayarlarda artık giriş yaptığın e-posta adresini değiştirebilirsin. Değişikliği yeni adrese gönderilen bağlantıyla onaylarsın. Şifren, iki adımlı giriş ve Face ID aynı kalır.",
  ] },
  { date: "2026-12-19", title: "Antrenman: çöp kutusuyla doğrudan sil", items: [
    "„Antrenmanı bitir“ yanında artık bir çöp kutusu var. Kısa bir onaydan sonra antrenmanı doğrudan silersin.",
  ] },
  { date: "2026-12-19", title: "Antrenman: egzersiz kartı tuşları açıklandı, geri alınabilir atlama", items: [
    "Egzersiz kartındaki bir tuşa basılı tut (bilgisayarda üzerine gel), ne yaptığını gösterir.",
    "Atlanan egzersizler artık neyin sayıldığını açıkça gösterir ve „Geri al“ ile geri getirilebilir.",
  ] },
  { date: "2026-12-19", title: "Haftalık hesap: antrenman günleri otomatik daha yüksek", items: [
    "“Öncelikle antrenman günlerine” modunda girdiğin antrenman günleri öneride otomatik olarak %10 daha fazla alır. Diğer günler dengeler, haftalık toplam aynı kalır.",
  ] },
  { date: "2026-12-19", title: "Haftalık hesap: gün başına kendi alt sınırın", items: [
    "\"Hiçbir gün şunun altında değil\" değerini kendin ayarla, günlük hedefin yüzdesi veya kcal olarak. Koçlar bunu danışanlar için belirleyip kilitleyebilir.",
    "Gün alanına dokunup yazınca eski değer hemen değişir.",
  ] },
  { date: "2026-12-19", title: "Haftalık hesap: gün başına kaloriler hazır dolu", items: [
    "Haftalık hesap ayarlarında önerilen günlük kaloriler artık doğrudan alanlarda yazılı. Bir günü artır veya azalt, diğer günler hemen dengeler.",
    "Tek tek günlerde daha az kalori de artık mümkün, örneğin pazar −300. \"Öneriye sıfırla\" her şeyi geri alır.",
  ] },
  { date: "2026-12-19", title: "Etiket tarama, bağlantıdan tarif, protein fiyatı ve antrenman öncesi ve sonrası beslenme", items: [
    "Etiket tara: besin tablosunun fotoğrafını çek, uygulama değerleri doğrudan telefonunda okur. Fotoğraf yüklenmez.",
    "Bağlantıdan tarif: internetteki bir tariften malzemeleri ve adımları al, besin değerlerini uygulama besin veritabanından kendisi tahmin eder.",
    "Protein fiyatı: fiyatları gir ve 20 g protein başına en uygun protein kaynağını gör, alışveriş listesinden önerilerle.",
    "Antrenman öncesi ve sonrası beslenme: antrenman saatlerinden önceki öğün, atıştırmalık ve sonraki öğün için pencereler, kilona uygun miktarlarla.",
  ] },
  { date: "2026-12-19", title: "Oturum açık cihazlar, yeni girişte uyarı e-postası ve ilerlemeyi ailenle paylaşma", items: [
    "Oturum açık cihazlar: Ayarlarda hesabının nerede açık olduğunu görür, tek tek veya diğer tüm cihazlarda oturumu uzaktan kapatırsın.",
    "Uyarı e-postası: Hesabına yeni bir cihazdan giriş yapıldığında zaman ve cihaz bilgisiyle e-posta alırsın.",
    "İlerlemeni ailenle paylaş: haftalık antrenmanlar, haftalık seri ve istersen kilo değişimi içeren, sadece görüntüleme bağlantısı. Geçerlilik süresi seçilebilir, istediğin zaman geri çekilebilir.",
  ] },
  { date: "2026-12-19", title: "Toplu plan değişikliği, memnuniyet nabzı ve kilometre taşında değerlendirme isteği", items: [
    "Toplu plan değişikliği: birden fazla danışanı tek seferde yeni bir antrenman veya beslenme planına geçir, kişiye özel kopyalar dahil.",
    "Memnuniyet nabzı: her 8 haftada bir danışanlarına 0'dan 10'a kısa bir soru, ortalama, dağılım ve düşük puanda anında bildirim.",
    "Kilometre taşında değerlendirme isteği: danışan hedefine ulaştığında, 50 antrenmanı tamamladığında veya 12 haftadır seninle olduğunda otomatik olarak başarı hikâyesi iste.",
  ] },
  { date: "2026-12-19", title: "İnternetsiz antrenman, deload önerisi, takvimde antrenman saatleri ve seri jokerleri", items: [
    "İnternetsiz antrenman: antrenman haftanı telefona kaydet ve salonda çekim olmadan antrenman yap. Tekrar çevrimiçi olunca her şey aktarılır.",
    "Deload önerisi: uygulama antrenman haftalarından, zorlanmadan, hacimden ve toparlanma ışığından daha hafif bir haftanın ne zaman iyi geleceğini anlar ve tek dokunuşla başlatır.",
    "Takvimde antrenman saatleri: sabit antrenman günleri ve saat belirle, takvim aboneliğiyle Google, Outlook veya Apple Takvim'de görünür.",
    "Seri jokerleri: bir günü kaçırdığında ayda 2 joker alışkanlık serini kurtarır.",
  ] },
  { date: "2026-12-18", title: "QR kod ile cihaz değiştirme ve aylık bülten", items: [
    "Yeni cihazda giriş: Yeni telefon bir QR kod gösterir, eskisiyle tarar ve onaylarsın. Şifresiz, kod 3 dakika geçerli.",
    "Tarayıcı yok mu: sekiz karakterli kodu ayarlarda \"Yeni cihazda giriş yap\" altına yaz.",
    "Aylık bülten: Her ayın 1'inde tüm yenilikler kısaca e-postayla gelir. E-postada veya ayarlarda tek tıkla abonelikten çık.",
  ] },
  { date: "2026-12-18", title: "Bekleme listesi, tavsiye programı ve başarı galerisi", items: [
    "Koç web sitesinde bekleme listesi: ilgilenenler yazılır ve sıralarını görür, koçlar boş yerleri sırayla teklif eder.",
    "Danışanlar danışan getirir: danışanlar kişisel bağlantılarını paylaşır, koç ödülü belirler ve işaretler.",
    "Koç web sitesinde başarı galerisi: web sitesi gösterimine açıkça izin veren danışanların sonuçları, fotoğrafsız.",
  ] },
  { date: "2026-12-18", title: "Check-in hızlı modu, danışan karşılaştırma ve ipucu kartları", items: [
    "Check-in hızlı modu: açık check-in'leri klavyeyle art arda incele, 1-9 ile hazır metin ekle, Ctrl + Enter ile gönder ve devam et.",
    "Danışan karşılaştırma: antrenman, beslenme, check-in'ler, ruh hali, kilo ve bırakma riskiyle en fazla 4 danışan yan yana.",
    "İpucu kartları: fitness ipuçlarını, mitleri, listeleri ve alıntıları kendi markanla Instagram gönderisi veya hikâyesi olarak indir.",
  ] },
  { date: "2026-12-18", title: "Ürün düellosu, kafein saati ve protein dağılımı", items: [
    "Ürün düellosu: İki ürünü tara ve bugünkü kalan makrolarına hangisinin daha iyi uyduğunu hemen gör.",
    "Kafein saati: Gün boyu kafein seviyen, yatma saatindeki değer ve son kahvenin ne zamana kadar içilebileceği.",
    "Protein dağılımı: Sadece günlük değil öğün başına protein; en zayıf öğün için kendi besinlerinden miktar ipuçlarıyla.",
  ] },
  { date: "2026-12-18", title: "Isınma hesaplayıcı, alet hafızası, ödüller ve spor kartı", items: [
    "Antrenmanda ısınma hesaplayıcı: Çalışma ağırlığından uygun ısınma setleri çıkar, tek dokunuşla eklenir.",
    "Alet hafızası: Koltuk yüksekliği, pim ve tutuşu egzersiz ve salon bazında kaydet. Bir dahaki sefere doğrudan egzersizde görünür.",
    "Kendi ödüllerin: Kendini nasıl ödüllendireceğine sen karar ver, otomatik ilerleme çubuğuyla.",
    "Spor kartı: Antrenman günün yazdırmak için küçük bir kart veya QR kodlu kilit ekranı görseli olarak.",
  ] },
  { date: "2026-12-18", title: "İstek listesi ve ortaklık alanı", items: [
    "İstek listesi: Eksik olan özellikleri öner ve başkalarının isteklerine oy ver. Neyin planlandığını ve neyin tamamlandığını görürsün.",
    "Ortaklık alanı: Kendi kupon kodu olan herkes kullanımları, ödeme yapan müşterileri ve aylık komisyonu müşteri verisi olmadan görür.",
    "Portaldaki duyurular artık yalnızca ilgili gruplara ve paketlere gösterilir ve kapatılabilir.",
  ] },
  { date: "2026-12-18", title: "Geçmişli durum sayfası ve veri koruma talepleri için süreler", items: [
    "Durum sayfası artık son 90 günün erişilebilirliğini günlük çubuklar ve geçmiş arızaların listesiyle gösteriyor.",
    "Veri koruma talepleri yanıt süresini (bir ay) gösteriyor. 7 ve 2 gün önce ve süre aşıldığında e-posta ile hatırlatma gelir.",
  ] },
  { date: "2026-12-18", title: "Koç araçları: bugünün listesi, soru kutusu, plan uyarıları ve daha fazlası", items: [
    "Panoda bugünün listesi: check-in'ler, bırakma riski, açık sorular, doğum günleri ve not edilenler tahmini süreyle.",
    "Soru kutusu: danışanlar bir sonraki görüşme için soru toplar, koçlar bunları ilgili verilerle gündem olarak görür ve doğrudan yanıtlar.",
    "Danışan hafızası: hatırlatmalı kişisel notlar, sohbette görünür, yalnızca ekip için.",
    "Yanıt süresi sözü: danışanlar koçlarının ne kadar hızlı yanıt verdiğini sohbette görür, koçlar açık mesajlar için trafik ışığı alır.",
    "Gerekçeli plan değişiklikleri: danışanlar planlarında neyin neden değiştiğini görür. Şikayetlerle veya eksik ekipmanla çakışan egzersizler için plan uyarıları.",
    "Koruma planlı kapanış raporu, paket fiyat hesaplayıcı ve Google, Apple ve Outlook için takvim aboneliği.",
  ] },
  { date: "2026-12-18", title: "Haftalık lig, antrenman partneri ve koç eşleştirme testi", items: [
    "Haftalık lig: Antrenman, aktiviteler, beslenme, alışkanlıklar ve check-in'ler için puan topla; her pazartesi ilk 3 yükselir. Diğerleri yalnızca takma adını görür.",
    "Antrenman partneri: Bir kodla bağlan, birbirinizin setlerini canlı gör ve tezahürat yap (kendi takipçileri).",
    "„Koç bul“ içinde koç eşleştirme testi: Birkaç soru, ardından gerekçeleriyle uygun koçlar. Koçlar profillerine başlangıç fiyatı ekleyebilir.",
  ] },
  { date: "2026-12-18", title: "Duruş kontrolü, ilerleme hızlandırılmış videosu ve uygulama kilidi", items: [
    "Duruş kontrolü: Kamera duruşunu önden veya yandan ölçer ve uygun egzersizlerle bir duruş puanı gösterir. Görüntü cihazında kalır.",
    "İlerleme hızlandırılmış videosu: İlerleme fotoğrafların kaydedip paylaşabileceğin kısa bir video olarak.",
    "Uygulama kilidi: Uygulama bir süre kullanılmadığında kilitlenir ve Face ID veya parmak iziyle açılır.",
  ] },
  { date: "2026-12-18", title: "Günlük yaşam: uyku koçu, nefes, hareket atıştırmalıkları ve kendi deneyin", items: [
    "Uyku koçu: Son 14 gecenin uygun ipuçlarıyla değerlendirmesi, örneğin antrenman günlerinden sonra daha iyi uyuyup uyumadığın.",
    "Strese karşı nefes: Nefes dairesiyle üç rehberli egzersiz.",
    "Hareket atıştırmalıkları: Seçtiğin sıklıkta hatırlatmayla arada 2 dakika hareket.",
    "Kendi deneyin: Bir değişikliği 7 ile 28 gün test et ve önceki günlerle karşılaştır.",
    "Büyük görünüm: Tüm uygulamada daha büyük yazı ve düğmeler, daha fazla kontrast.",
  ] },
  { date: "2026-12-18", title: "Kalan makro bulmacası, kiler, pişirme modu ve aşırı istek SOS", items: [
    "Kalan makro bulmacası: Uygulama, sık yediğin besinlerin hangi kombinasyonunun bugün kalan makrolarını en iyi doldurduğunu gram miktarlarıyla ve tek dokunuşla günlüğe ekleme seçeneğiyle gösterir.",
    "Takas listesi: Benzer makro profilli alternatifler ve aynı kalori için gereken miktar.",
    "Son kullanma tarihli kiler: Yakında bitenler üstte durur, alışveriş listesi evde olanları gösterir.",
    "Pişirme modu: Adım adım tarifler, sesli okuma, yetişkinler ve çocuklar için miktarlar ve açık kalan ekran.",
    "Aşırı istek SOS: 5 dakikalık rehberli akış ve günün saatine ve türüne göre kişisel örüntün.",
  ] },
  { date: "2026-12-18", title: "Antrenman pusulası ve günlük form otopilotu", items: [
    "Günlük form otopilotu: İlk setten sonra uygulama geçen seferle karşılaştırır ve istersen kalan ağırlıkları uyarlar.",
    "Kas dengesi: Son 4 haftada hangi kas gruplarının eksik kaldığı ve dengelemek için uygun egzersizler.",
    "Kas ağrısı haritası: Uygulama hangi egzersizlerin sende ağrı yaptığını öğrenir ve bugünkü plan tam bu kaslara denk gelirse uyarır.",
    "Güç tahmini: Hedef ağırlık belirle ve ne zaman ulaşacağını gör. Ayrıca en iyi antrenman saatin.",
    "Rehabilitasyon modu, zamanlayıcılı mobilite rutinleri ve fitness yarışı hesaplayıcı.",
  ] },
  { date: "2026-12-18", title: "Özellik keşfi", items: [
    "Ana sayfan, paketinde olup hiç kullanmadığın bir özelliği sana ne kazandırdığını anlatan tek bir cümleyle gösterir. “Zaten biliyorum” onu gizler ve bir sonrakini gösterir.",
  ] },
  { date: "2026-12-18", title: "Koçlar için: içgörüler, hedef sözleşmesi ve sonuç mührü", items: [
    "Kapasite planlayıcı: Son 4 haftanın check-in ve mesajlarından ne kadar dolu olduğunu ve kaç danışanın daha sığdığını görürsün.",
    "Plan etkinliği: Hangi antrenman şablonlarının ortalamada en fazla ilerlemeyi ve en iyi check-in bağlılığını getirdiği.",
    "Danışan ikizleri: Danışan dosyasında benzer başlangıca sahip önceki danışanlar ve onlarda neyin işe yaradığı.",
    "Hedef sözleşmesi: Ölçümlerden otomatik işaretlenen kilometre taşlarıyla, koç ve danışan tarafından dijital onaylanan hedef.",
    "Sonuç mührü: Danışanlarının gerçek, anonim ortalama sonuçları web sitende, uygulama tarafından hesaplanır.",
    "Check-in önizlemesi: Danışanlar göndermeden önce haftalarını rakamlarla görür ve notlarına ekleyebilir.",
  ] },
  { date: "2026-12-18", title: "Eğer-o zaman planları ve alışkanlık zincirleri", items: [
    "Eğer-o zaman planı: Her alışkanlığı sabit bir ana bağla, örneğin „Eğer sabah kalktığımda, o zaman 2 litre su iç“.",
    "Alışkanlık zincirleri: Alışkanlıkları birbirine ekle. Zincir sıradakini gösterir ve bugün tamamlandığında haber verir.",
  ] },
  { date: "2026-12-18", title: "Haftalık hesap 2.0 ve yüzde olarak makrolar", items: [
    "Haftalık hesabı ayarla: başlangıç gününü seç, tasarrufu öncelikle antrenman günlerine dağıt ve proteini sabit tut, böylece sadece karbonhidrat ve yağ uyum sağlar.",
    "Tek günler için ekstra kalori, örneğin cumartesi +500. Diğer günler bunu otomatik olarak telafi eder.",
    "Günlükte gün/hafta düğmesi: haftalık hedef − yenen = kalan tek bakışta.",
    "Makro hedeflerini gram veya yüzde olarak gir.",
  ] },
  { date: "2026-12-18", title: "Kendi verilerinden içgörüler", items: [
    "Kişisel bağlantılar: Uygulama son 60 gününde örüntüler bulur, örneğin uykunun antrenmanını nasıl etkilediğini.",
    "Plato dedektifi: Kilon yerinde sayıyorsa uygulama verilerinden olası nedenleri gösterir.",
    "Kıyafet hedefi: Bir kıyafeti hedef al, uygun ölçüyü ve denemelerini takip et.",
    "Zaman kapsülü: Gelecekteki kendine yaz. Mesaj seçtiğin güne kadar mühürlü kalır.",
  ] },
  { date: "2026-12-18", title: "Beslenme: haftalık hesap, göz kararı ve aralar", items: [
    "Haftalık kalori hesabı: günlük hedefin × 7 haftalık bütçe olarak. Uygulama ne kadar tasarruf ettiğini ve kalan günlerde ne kadar yiyebileceğini gösterir.",
    "Göz kararı antrenmanı: kalorileri önce tahmin et, sonra göster. Böylece porsiyon hissini geliştirir ve ilerleyip ilerlemediğini görürsün.",
    "Takip arası: tatili veya bayramları net bir kuralla planla (kiloyu koru, sadece tartıl ya da tam ara). Ara günleri haftalık hesaba katılmaz.",
  ] },
  { date: "2026-12-18", title: "Antrenman durumuna uyum sağlıyor", items: [
    "15 dakikalık sürüm: vaktin az olduğunda plan gününü 3 egzersiz, her biri 2 set ve kısa molalarla başlat.",
    "Seyahat modu: yanındaki ekipmanı seç. Eksik ekipman, aynı kas için uygun egzersizlerle değiştirilir.",
    "Geri dönüş planı: 14 günlük aradan sonra sonraki 5 antrenman daha az ağırlıkla başlar ve kendiliğinden artar.",
    "Geçmişteki ben ile yarış: her seti 4, 8 veya 12 hafta önceki değerlerinle karşılaştır.",
  ] },
  { date: "2026-12-18", title: "Beslenme günlüğü yenilendi", items: [
    "En üstte artık günlük hesap „hedef − şu ana kadar = kalan“ yer alıyor, altında öğünler gün sırasıyla: kahvaltı, ara öğün 1, öğle yemeği, ara öğün 2, akşam yemeği ve ara öğün 3, her biri olağan saatiyle.",
    "Sağ altta yeni altın artı: besin, aktivite, su veya kilo gir. Besinde ardından öğünü seçersin, saate uyan öğün işaretlidir.",
    "Gelecek günlere artık dokunabilirsin, böylece örneğin yarını önceden planlarsın.",
  ] },
  { date: "2026-12-18", title: "Danışanlar ve kendi takipçiler için düzenli menü", items: [
    "Uygulama menüsü artık açılır gruplara ayrıldı: Koçluğum, Sağlık ve günlük yaşam, Motivasyon ve topluluk ile Hesap ve sözleşme. Ana sayfa, Antrenman, Beslenme, İlerleme ve Mesajlar en üstte kalır.",
    "Her menü öğesinin yanındaki „?“ ne işe yaradığını kısaca açıklar.",
    "Ayarlar › Menü sıralaması bölümünde öğeleri ve grupları istediğin gibi sıralarsın.",
  ] },
  { date: "2026-12-18", title: "Önizleme hep üstte", items: [
    "Haftalık video, yıl özeti, ilerleme kartı ve başarı paylaşımı artık aynı düzende: üstte önizleme, altında ayarlar. Her değişikliği önizlemede hemen görürsün. Bilgisayarda önizleme kaydırırken sağda görünür kalır.",
  ] },
  { date: "2026-12-17", title: "Seçerken egzersiz bilgisi", items: [
    "„Egzersiz seç“ penceresinde de artık her egzersizde bir „i“ var: eklemeden önce açıklamayı, uygulama adımlarını ve sık yapılan hataları gör. Antrenmanda, kendi devrelerinde ve koçlar için plan oluşturucuda ve canlı antrenmanda çalışır.",
    "Egzersiz seçimi gibi bir pencere açıkken arkadaki sayfa artık kaymaz.",
  ] },
  { date: "2026-12-17", title: "Serbest antrenman: süre sen başladığında başlar", items: [
    "„Serbest antrenman“ı açmak artık süreyi başlatmıyor. Süre „Başlat“a dokunduğunda ya da ilk setini işaretlediğinde otomatik başlar; egzersiz seçerken geçen zaman sayılmaz.",
  ] },
  { date: "2026-12-17", title: "Egzersiz açıklamaları İngilizce ve Türkçe", items: [
    "Kütüphanedeki 260 egzersizin tamamının açıklaması, uygulama adımları ve sık yapılan hataları artık İngilizce ve Türkçe de mevcut. Uygulama senin dilindeki sürümü otomatik olarak gösterir.",
    "Yeni: Antrenman sırasında her egzersizdeki „i“ simgesi açıklamayı, uygulama adımlarını ve sık yapılan hataları gösterir; danışanlar ve kendi takibini yapanlar için.",
  ] },
  { date: "2026-12-17", title: "Türkçe egzersiz adları", items: [
    "Uygulama Türkçede artık kas görsellerindeki gibi Türkçe egzersiz adlarını gösteriyor (ör. „Barfiks“, „Şınav“, „Halter ile Squat“). Salonlarda yaygın terimler olduğu gibi kalıyor.",
    "Egzersiz araması Almanca, İngilizce ve Türkçe adlarla bulur. Kendi egzersizlerine de Türkçe bir ad verebilirsin.",
    "Yıllık özetteki favori egzersiz ve danışan raporundaki en çok yapılan egzersizler artık senin dilinde görünüyor.",
  ] },
  { date: "2026-12-17", title: "13 yeni rehber", items: [
    "Sekiz rehber daha: kişisel antrenörler için hibrit koçluk, online beslenme koçluğu, kas kaybetmeden kilo vermek, yeni başlayanlar için kas gelişimi, ilerlemeyi ölçmek, danışanları motive etmek, koçlukta veri koruma ve alışkanlık edinmek.",
    "Koçluk platformları, danışan kazanma, online koçlukta fiyatlandırma, makrolar ve antrenman planları hakkında Almanca, İngilizce ve Türkçe yeni rehberler.",
    "Ana sayfada artık rehberlerden bir seçki bulunuyor.",
  ] },
  { date: "2026-12-17", title: "Sesli check-in", requires: "voiceCheckin", items: [
    "Danışanların check-in'lerini telefona söylemesi yeterli, örneğin: „82,4 kilo, dört antrenman, uyku orta, diz sızlıyor.“",
    "Yapay zekâ kilo, ölçek, evet/hayır cevaplarını ve metinleri uygun sorulara yerleştirir. Danışan her şeyi kontrol eder ve kendisi gönderir.",
    "Her check-in'de gözden kaçırmaman gereken noktaları içeren kısa bir özet ve metnin tamamını alırsın. Her danışan önceden kendisi onay verir.",
  ] },
  { date: "2026-12-17", title: "Giyilebilir cihaz verilerinden toparlanma lambası", items: [
    "Uyku, dinlenme nabzı ve HRV her sabah bir trafik lambasına dönüşür: Uygulama dün geceki değerleri kendi ortalamanla karşılaştırır.",
    "Kırmızı günlerde antrenmanın otomatik olarak daha hafif başlar (−%20 ağırlık, bir set eksik); sarı günlerde −%10 ile bir öneri alırsın. „Normal antrenman“ her zaman mümkün.",
    "Değerleri elle gir veya bir kestirmeyle Apple Health'ten otomatik gönder – oraya senkronize ediyorsa Garmin, Oura, Polar veya Whoop'tan da.",
    "Gönüllü ve gizli: Koçlar değerleri yalnızca sen paylaşırsan görür. İstediğin zaman kapatıp silebilirsin.",
  ] },
  { date: "2026-12-17", title: "Buzdolabı tarifi", items: [
    "Buzdolabının veya kilerin fotoğrafını çek: Yapay zekâ elindekileri tanır ve tek porsiyonluk üç tarif önerir.",
    "Tarifler bugün kalan değerlerine uyar; malzemeler, hazırlanışı ve tahmini makrolarla. En uygun olanı en üsttedir.",
    "Vejetaryen veya yüksek protein gibi tercihleri ve ayırabileceğin süreyi dikkate al; yanlış tanınan malzemeleri çıkar ve yeniden öneri al.",
    "Pişirdiğin tarifi tek dokunuşla günlüğe kaydet. Fotoğraflar ve sonuçlar saklanmaz, adın iletilmez.",
  ] },
  { date: "2026-12-17", title: "Haftalık video", items: [
    "Her pazartesi geçen haftan kısa bir video olarak: antrenmanlar, antrenman süresi, kaldırılan ağırlık, yeni kişisel rekorlar, kilometreler ve önceki haftayla karşılaştırma, artan sayılarla.",
    "En fazla beş değer seçersin, istersen adın ve bir bağlantıyla, videoyu doğrudan hikâye veya reel olarak kaydeder ya da paylaşırsın. Kilon asla önceden seçilmez.",
    "Video yalnızca senin cihazında oluşur. Koçunun kendi markasını kullanan danışanlar için koçun logosu ve rengiyle görünür.",
  ] },
  { date: "2026-12-17", title: "Koçlar için tatil vekaleti", items: [
    "„Yönetim“ altında yeni: Tatildeyken danışanlarının sohbetini ve check-in'lerini devralacak bir ekip üyesini vekil olarak planla.",
    "İstersen danışanların sohbette onlarla kimin ilgileneceğini anlatan kısa bir notu hemen görür ve her zamanki gibi yazmaya devam eder.",
    "Vekil yalnızca adı, sohbeti ve check-in'leri, yalnızca seçilen dönemde görür. Sonrasında bir devir notu alır ve neler yapıldığını görürsün. Business tarifesinde.",
  ] },
  { date: "2026-12-16", title: "Hedef tahmini: Hedefine ne zaman ulaşırsın?", items: [
    "İlerleme sayfasında yeni: „Böyle devam edersen hedefine … tarihinde ulaşırsın“ – ölçümlerinin eğiliminden hesaplanır, hedef değere kadar grafikle.",
    "Hedef tarihi varsa planda olup olmadığını ve haftada hangi tempo gerektiğini görürsün.",
    "„Ya şöyle olsaydı …“ kaydırıcısıyla farklı bir haftalık tempo dene ve yeni tarihi hemen gör.",
    "Danışanlar, kendi takibini yapanlar ve koçlar için danışan dosyasında. Yapay zekâ yok, ek maliyet yok, tüm tarifelerde.",
  ] },
  { date: "2026-12-16", title: "Tahminli gelir kokpiti", items: [
    "„Analiz“ altında yeni: bu ayki gelir, ay sonuna kadar gelecek tutar, düzenli gelirin ve önümüzdeki 3 ayın tahmini.",
    "Tahmin sözleşmelerinden hesaplanır ve „güvenceli“ (asgari süre, fesih süresi) ile „muhtemel“i ayırır. Bırakma riski yüksek danışanlar risk altında olarak işaretlenir.",
    "„Şimdi harekete geç“ gelirin nerede beklediğini gösterir: sona eren sözleşmeler, iptaller, açık teklifler, gecikmiş ödemeler ve yükseltmeye uygun danışanlar, her biri uygun bir düğmeyle.",
    "Yeni pano kutucuğu „Gelir tahmini“. Yapay zekâ yok, ek maliyet yok, Business tarifesinde.",
  ] },
  { date: "2026-12-16", title: "Sosyal medya için başarı gönderisi", items: [
    "Koçlar bir danışanın başarı hikâyesini tek tıkla Instagram gönderisi, hikâye veya kısa bir reel'e dönüştürür – önce/sonra, kilo eğrisi, kişisel rekorlar ve alıntıyla, kendi markalarıyla.",
    "Yalnızca danışanın onayladıkları gösterilir. Danışan fotoğrafları, rakamları ve isminin nasıl görüneceğini seçer, onayını istediği zaman geri çekebilir.",
    "Almanca, İngilizce veya Türkçe hashtag'li bir metin önerisi de sunulur.",
  ] },
  { date: "2026-12-16", title: "Anamnezden yapay zekâ plan taslağı", items: [
    "Danışan dosyasında yapay zekâ tek tıkla anamnez formu, hedefler ve sakatlıklardan eksiksiz bir antrenman ve beslenme planı taslağı hazırlar.",
    "Gerekçeyi, kontrol noktalarını, egzersizli antrenman günlerini ve hedef ile gerçek değerli öğünleri görür, taslağı plan düzenleyicilerine aktarırsın.",
    "Egzersizler yalnızca egzersiz kütüphanesinden, besinler temel veritabanından gelir; besin değerlerini uygulama hesaplar. Danışan önceden onay verir, isim ve iletişim bilgileri aktarılmaz.",
  ] },
  { date: "2026-12-16", title: "Sohbette senin tarzında YZ yanıtları", requires: "chatReply", items: [
    "Bir danışanla sohbette YZ tek tıkla üç yanıt önerir: kısa, ayrıntılı veya soru içeren.",
    "Senin üslubunla yazar; bunun için hazır metinlerinden, üslup notlarından ve önceki mesajlarından öğrenir.",
    "Bir öneriyi giriş alanına alır, düzenler ve kendin gönderirsin. Hiçbir şey otomatik gitmez ve her danışan önceden kendisi onay verir.",
  ] },
  { date: "2026-12-16", title: "Koç web siten için potansiyel danışan testi", items: [
    "Web siteni ziyaret edenler hedef, deneyim, antrenman günleri, yer, en büyük engel ve başlangıç zamanı hakkında 6 kısa soruyu yanıtlar.",
    "Hemen örnek hafta, antrenman yapısı, beslenme odağı ve ilk 4 haftayı içeren bir plan önizlemesi görürler.",
    "Yanıtlarını sana gönderenler tüm yanıtlarıyla puanlanmış aday (sıcak, ılık, soğuk) olarak „Potansiyel danışanlar“a düşer ve sana bildirim gelir. Yapay zeka yok, ek maliyet yok, Professional'dan itibaren.",
  ] },
  { date: "2026-12-16", title: "Kendi markanla danışan uygulaması", items: [
    "Business tarifesinde danışanların A-I-1 yerine senin logonu, rengini ve uygulama adını görür.",
    "Kendi uygulama simgeni yükle: Danışanlar uygulamayı yüklediğinde iPhone ve Android'de ana ekranda görünür.",
    "İstersen danışan uygulaması kendi alan adında çalışır, örneğin app.senin-kocluk.com, otomatik SSL sertifikasıyla.",
  ] },
  { date: "2026-12-16", title: "Koçlar için bırakma radarı", items: [
    "„Bağlılık“ altındaki bırakma radarı hangi danışanların bırakabileceğini erkenden gösterir: uygulamada daha az zaman, atlanan check-in'ler, daha az antrenman veya beslenme kaydı, düşen ruh hali, açık ödemeler.",
    "Her değerlendirme nedenlerini gösterir. Ayrıca danışanın dilinde hazır bir mesaj önerisi alırsın; düzenleyip doğrudan sohbete gönderirsin.",
    "Panoda „Bırakma radarı“ kutusu henüz iletişime geçmediğin en acil danışanları gösterir. Yapay zeka yok, ek maliyet yok, danışanlar görmez.",
  ] },
  { date: "2026-12-16", title: "Canlı sıralamalı takım meydan okumaları", items: [
    "Koçlar “100.000 adım”, “50 koşu kilometresi” veya “Arka arkaya 21 gün” gibi şablonlarla meydan okuma başlatır.",
    "Yeni ölçütler: koşu kilometresi, tüm dayanıklılık aktivitelerinin kilometresi, aktif günler ve en uzun aktif gün serisi.",
    "Takımlar: Danışanlar takımını kendisi seçer ya da koç atar. Puan, üye başına ortalama veya toplamdır.",
    "Takım ve bireysel sıralama canlı güncellenir, ilk üçe madalya.",
    "İsteyen kendini diğerleri için sıralamada gizler ve yine de takımı için sayılır.",
  ] },
  { date: "2026-12-16", title: "Döngüye göre antrenman", requires: "cycle", items: [
    "Kadınlar için gönüllü: Uygulama kayıtlarından döngü evreni tahmin eder ve sana uygun antrenman ipuçları gösterir.",
    "Daha hafif günlerde antrenmanına tek dokunuşla %10 daha hafif başlarsın. Her seti yine de serbestçe değiştirebilirsin.",
    "İstersen luteal evrede kendi kalori hedefin biraz artar (varsayılan +150 kcal).",
    "Verilerin gizli kalır: Koçlar evreyi yalnızca sen paylaşırsan görür. İstediğin zaman kapatıp silebilirsin.",
  ] },
  { date: "2026-12-16", title: "Meal prep ile alışveriş listesi", items: [
    "Beslenme planından otomatik olarak market reyonlarına göre sıralı bir alışveriş listesi oluşur. Plan yoksa son 7 günün günlüğü kullanılır.",
    "Başlangıç tarihini, 3 ile 14 gün arasını ve kaç kişi için yemek yaptığını seç – tüm miktarlar anında güncellenir, tarifler malzemelerine ayrılır.",
    "Markette işaretle, işaretlenenleri gizle, kendi ürünlerini ekle ve listeyi paylaş. İnternet olmadan da çalışır.",
    "Yeni “Meal prep” sekmesi: kaç kaba ihtiyacın olduğunu ve her kaba ne gireceğini gösterir.",
  ] },
  { date: "2026-12-16", title: "Kamerayla yapay zekâ form kontrolü", items: [
    "Telefonu yerleştir ve antrenman yap: Uygulama tekrarlarını sayar, sesli söyler ve teknik ipuçları verir – örneğin dizlerin içe düştüğünde, kalçan düştüğünde veya yeterince derine inmediğinde.",
    "Squat, şınav, lunge, omuz press, biceps curl ve kalça kaldırma için – „Antrenman“ altında veya antrenman sırasında doğrudan egzersizde.",
    "Setten sonra kaç tekrarın temiz olduğunu görür ve tek dokunuşla kaydedersin.",
    "Kamera görüntüsü yalnızca cihazında analiz edilir. Hiçbir şey yüklenmez veya kaydedilmez.",
  ] },
  { date: "2026-12-16", title: "Menü tarayıcı", items: [
    "Restoranda menünün fotoğrafını çek: Yapay zekâ yemekleri okur ve olağan bir porsiyon için kalori ve makroları tahmin eder.",
    "Uygulama sana bugün kalan değerlerine en uygun üç yemeği gösterir – kısa bir açıklama ve sipariş ipucuyla.",
    "Vejetaryen, vegan, az karbonhidrat veya yüksek protein gibi tercihleri dikkate al; seçtiğin yemeği tek dokunuşla günlüğe kaydet.",
    "Fotoğraflar ve sonuçlar saklanmaz, adın iletilmez.",
  ] },
  { date: "2026-12-15", title: "Kendi devrelerini kaydet", items: [
    "„Devrelerim“ altında istediğin egzersizlerden kendi devrelerini oluşturursun – egzersiz başına tekrar veya süreyle – ve istediğin zaman yeniden başlatırsın.",
    "Devre şablonları açılabilir: Başlamadan önce tüm egzersizleri görürsün.",
  ] },
  { date: "2026-12-15", title: "AMRAP ve EMOM ile devre antrenmanı", items: [
    "Koçlar plandaki egzersizleri bir devrede toplar: tur ve dinlenmeli klasik devre, AMRAP (mümkün olduğunca çok tur) veya EMOM (her dakika bir egzersiz).",
    "Antrenman sırasında uygulama seni tur tur yönlendirir: güncel ve sıradaki egzersiz büyük gösterilir, dinlenmeler otomatik başlar, sesli sinyal ve titreşimle.",
    "Sonunda toplam süreyi, tamamlanan turları ve tur sürelerini görürsün – koçun da doğrudan danışan dosyasında görür.",
    "Kendi takibini yapanlar serbest antrenmanda kendi devrelerini oluşturur veya yeni devre şablonlarından birini başlatır.",
  ] },
  { date: "2026-12-15", title: "Maratona kadar koşu", items: [
    "5 km, 10 km, yarı maraton ve maraton için koşu planları: hedefi, yarış gününü ve antrenman günlerini seç – hedef sürenden hesaplanan tempolarla.",
    "Mesafe, süre, tempo ve nabızla koşu ekle; haftalık kilometre, kişisel rekorlar ve yarış tahmini bir bakışta.",
    "Strava, Garmin veya saatinden GPX içe aktarma: haritada rota (OpenStreetMap), yükseklik profili ve kilometre splitleri. Başlangıç ve bitiş istenirse gizlenir.",
    "Koçlar danışan dosyasında koşu planı oluşturur ve danışanlarının tüm koşularını görür.",
  ] },
  { date: "2026-12-15", title: "Face ID ile giriş", items: [
    "Şifresiz giriş yap: Face ID, Touch ID, parmak izi veya Windows Hello ile.",
    "Ayarlarda „Passkey'ler“ altında bir kez kur, sonra giriş sayfasında „Face ID / passkey ile giriş yap“a dokun.",
    "Parmak izin ve yüzün asla cihazından çıkmaz. İki adımlı giriş etkinse kodu yine de soracağız.",
  ] },
  { date: "2026-12-14", title: "Daha anlaşılır koç menüsü", items: [
    "Menü gruplara ayrıldı: en üstte en önemli öğeler, altında açılabilir Koçluk, İçerik ve topluluk, Satış ve finans, Analiz ve Yönetim grupları.",
    "Her öğenin yanındaki küçük “?” arkasında ne olduğunu kısaca açıklar – ilgili kılavuza bağlantıyla.",
    "Kendi sıralaman korunur: ayarlarda her grubun içindeki öğeleri ve grupların kendisini sıralarsın.",
  ] },
  { date: "2026-12-14", title: "Daha adil tavsiyeler", items: [
    "Koçlar ücretsiz ayı yalnızca kendi koç paketi olan yeni koçlar için kazanır; danışanlar veya kendi kendine takip edenler için değil.",
    "Bakiye en fazla tavsiye edilen kişinin aylık ücreti kadardır.",
    "Sayılmayan tavsiyeler genel bakışında nedeniyle birlikte görünür.",
  ] },
  { date: "2026-12-13", title: "Büyük portal testinden iyileştirmeler", items: [
    "Kaydederken bir şey eksik olduğunda formlar girdiğin bilgileri korur.",
    "Ondalıklı miktarlar (ör. 7,5 g) her yerde doğru kaydedilir.",
    "Devam ettirilen antrenmanlar güvenilir şekilde kaydedilir.",
    "Kendi takibini yapanlar aboneliklerini doğrudan iptal sayfasından iptal eder ve hemen e-posta ile onay alır.",
    "Egzersiz adları ve otomatik mesajlar İngilizce ve Türkçe görünür – mesajlar danışanın dilinde.",
  ] },
  { date: "2026-12-13", title: "Danışan bağlılığı", items: [
    "Danışanlarının başarı hikâyeleri koç web sitende.",
    "İptal yerine duraklat: abonelikler birkaç ay dinlendirilebilir.",
    "Otomatik doğum günü ve yıl dönümü tebrikleri.",
    "Danışanlarının günlük durumu tek bakışta.",
  ] },
  { date: "2026-12-13", title: "Antrenman araçları", items: [
    "Koçlar kendi egzersiz videolarını yükler.",
    "Bir alet doluysa antrenman sırasında egzersizi değiştir.",
    "EMOM, AMRAP ve Tabata için interval zamanlayıcı ve plaka hesaplayıcı.",
    "Karşılaştırılabilir ilerleme fotoğrafları için poz yardımı.",
  ] },
  { date: "2026-12-13", title: "Beslenme hedefleri, oruç zamanlayıcısı ve takviyeler", items: [
    "Antrenman ve dinlenme günleri için ayrı hedefler.",
    "Kilo gidişatına göre uyarlanan kalori hedefi.",
    "Oruç zamanlayıcısı ve takviye planı.",
  ] },
  { date: "2026-12-13", title: "Koçluk işin için araçlar", items: [
    "Muhasebe için faturaların DATEV dışa aktarımı.",
    "Destek taleplerinde ekler.",
    "Notları sesle dikte et.",
    "İptal veya iadede kendi numarasıyla iptal ve düzeltme belgeleri otomatik oluşur – DATEV dışa aktarımında da.",
    "Randevuları doğrudan düzenle ve ertele – danışanına otomatik bildirim gider.",
  ] },
  { date: "2026-12-13", title: "Yıllık özet ve rehberler", items: [
    "Antrenmanlar, ilerleme ve başarılarla kişisel yıllık özet.",
    "Online koçluk, kalori ihtiyacı ve check-in'ler hakkında yeni rehber yazıları.",
  ] },
  { date: "2026-12-12", title: "Arama, profil fotoğrafları ve tanıtım turu", items: [
    "Ctrl+K veya ⌘+K ile genel arama.",
    "Danışanlar için profil fotoğrafları.",
    "İlk girişte kısa tanıtım turu.",
  ] },
  { date: "2026-12-12", title: "Toplu mesajlar ve topluluk", items: [
    "Tüm veya seçili danışanlara toplu mesaj, zamanlanmış olarak da.",
    "Topluluk gönderilerinde fotoğraf ve videolar.",
  ] },
  { date: "2026-12-12", title: "Beslenme ve şablonlar", items: [
    "Koçunun yorum yapabileceği, besin günlüğünde öğün fotoğrafları.",
    "Hazır antrenman ve beslenme planlarıyla şablon kütüphanesi.",
  ] },
  { date: "2026-12-12", title: "Motivasyon ve büyüme", items: [
    "Danışanlar ve kendi takibini yapanlar için başarılar ve rozetler.",
    "Paylaşılabilir ilerleme kartları.",
    "Tavsiye programı ve indirim kodları.",
    "Paketleri doğrudan koç web sitesinden satın al (koç online ödemeyi etkinleştirdiğinde).",
  ] },
  { date: "2026-12-12", title: "Yardım merkezi, diller ve hesaplayıcılar", items: [
    "Çevrimiçi okunabilen ve PDF olarak sunulan kılavuzlarla yardım merkezi.",
    "Uygulama Almanca, İngilizce ve Türkçe olarak kullanılabilir.",
    "Kalori ihtiyacı, makrolar ve vücut yağı için ücretsiz fitness hesaplayıcıları – kayıt gerekmez.",
    "Ana sayfada kısa özellik videoları.",
  ] },
  { date: "2026-12-11", title: "Kendi takibini yapanlar ve Koç bul", items: [
    "Antrenman, beslenme ve ilerlemeyi koç olmadan da takip et – Basic, Plus ve Premium abonelikleri ve 7 günlük ücretsiz deneme ile.",
    "Koçlar onaylı bir profille kendini tanıtır; kendi takibini yapanlar talep gönderir ve tanışma görüşmesi planlar.",
    "Anlaşmadan sonra önceki verilerini yanında götürürsün – yalnızca onay verdiğin alanları.",
    "Koçluk alan danışanlardan, yayından önce kontrol edilen değerlendirmeler.",
    "Egzersizler için kas görselleri.",
  ] },
  { date: "2026-12-10", title: "A-I-1'in başlangıcı", items: [
    "Danışan yönetimi, potansiyel danışanlar, sözleşmeler, paketler ve faturalar.",
    "Antrenman ve beslenme planları, çevrimdışı da çalışan antrenman takibi.",
    "Check-in'ler, ölçüm ve fotoğraflarla ilerleme, alışkanlıklar ve aktiviteler.",
    "Mesajlar, takvim, belgeler, gruplar, kurslar ve otomasyonlar.",
    "Telefona yüklenebilen, bildirimli danışan uygulaması.",
    "Veri dışa aktarma ve silme gibi gizlilik özellikleri ile iki aşamalı giriş.",
  ] },
];

export const CHANGELOG: Record<Locale, Release[]> = { de, en, tr };
