import type { GuideTexts } from "./types";
import { guideDeMore } from "./more-de";
import { guideDeMore2 } from "./more2-de";

/** Ratgeber-Artikel auf Deutsch (Quelle). Keine Heilversprechen, keine erfundenen Zahlen. */
export const guideDe: GuideTexts = {
  "online-coaching-starten": {
    title: "Online-Coaching starten: der Leitfaden für Fitness- und Ernährungscoaches",
    metaTitle: "Online-Coaching starten: Leitfaden in 7 Schritten",
    description: "So startest du als Fitness- oder Ernährungscoach ins Online-Coaching: Angebot, Preise, Abläufe, Datenschutz und passende Software.",
    intro: "Online-Coaching löst dich von festen Trainingszeiten und vom Standort. Damit es funktioniert, brauchst du mehr als eine Trainings-App und einen Messenger: ein klares Angebot, feste Abläufe und eine Struktur, die auch mit 30 oder 50 Kunden noch trägt. Dieser Leitfaden zeigt dir die wichtigsten Schritte.",
    sections: [
      {
        heading: "1. Zielgruppe und Angebot festlegen",
        paragraphs: [
          "Je genauer du weißt, wen du betreust, desto leichter fallen dir Texte, Preise und Pläne. „Alle, die fitter werden wollen“ ist zu breit. Besser sind Zielgruppen wie Berufstätige mit wenig Zeit, Frauen nach der Schwangerschaft oder Kraftsportler, die ihre ersten Wettkämpfe planen.",
          "Beschreibe dein Angebot als Ergebnis und als Ablauf: Was erreicht der Kunde in 12 Wochen, und was bekommt er dafür jede Woche? Typisch sind ein individueller Trainingsplan, ein Ernährungsrahmen, ein wöchentlicher Check-in und Antworten per Nachricht innerhalb einer festen Zeit.",
        ],
      },
      {
        heading: "2. Pakete und Preise planen",
        paragraphs: [
          "Biete wenige, klar abgegrenzte Pakete an, zum Beispiel ein Einstiegspaket mit Trainingsplan und monatlichem Check-in und ein Komplettpaket mit Training, Ernährung und wöchentlichem Check-in. Laufzeiten von drei bis sechs Monaten passen gut zu realistischen Zielen.",
          "Rechne deinen Preis von deiner Zeit her: Wie viele Minuten brauchst du pro Kunde und Woche für Check-in, Planänderungen und Nachrichten? Diese Zeit, dein Stundensatz und deine Fixkosten ergeben die Untergrenze.",
        ],
      },
      {
        heading: "3. Abläufe standardisieren",
        paragraphs: [
          "Der größte Zeitfresser im Online-Coaching sind ungeplante Einzelfälle. Lege deshalb fest, wie ein neuer Kunde startet und wie jede Woche abläuft. Ein fester Ablauf sorgt auch für ein besseres Erlebnis beim Kunden.",
        ],
        list: [
          "Erstgespräch und Anamnese mit Zielen, Trainingserfahrung, Verletzungen und Alltag",
          "Startdaten: Gewicht, Umfänge, Fortschrittsfotos",
          "Erster Trainingsplan und Ernährungsrahmen innerhalb weniger Tage",
          "Wöchentlicher Check-in an einem festen Tag mit festen Fragen",
          "Planüberarbeitung alle vier bis sechs Wochen",
        ],
      },
      {
        heading: "4. Trainings- und Ernährungspläne effizient erstellen",
        paragraphs: [
          "Du musst nicht jeden Plan neu erfinden. Arbeite mit Vorlagen, die du pro Kunde anpasst: Übungsauswahl, Volumen und Intensität ändern sich, die Grundstruktur bleibt. In {product} kannst du mit fertigen Plänen aus der [Vorlagen-Bibliothek](/funktionen) starten und sie frei bearbeiten.",
          "Für die Ernährung reicht oft ein Rahmen aus Kalorien- und Makrozielen. Den Bedarf kannst du mit unserem kostenlosen [Kalorienrechner](/rechner/kalorienbedarf) schätzen und mit dem [Makrorechner](/rechner/makros) aufteilen.",
        ],
      },
      {
        heading: "5. Datenschutz und Recht nicht vergessen",
        paragraphs: [
          "Im Coaching verarbeitest du oft Gesundheitsdaten: Gewicht, Fotos, Verletzungen, Schlaf. Diese Daten sind nach der DSGVO besonders geschützt. Du brauchst eine ausdrückliche Einwilligung deiner Kunden, eine Datenschutzerklärung und einen Vertrag zur Auftragsverarbeitung mit deinem Software-Anbieter.",
          "WhatsApp-Gruppen und geteilte Tabellen sind dafür ungeeignet. Je nach Aufbau deines Programms können außerdem Regeln wie das Fernunterrichtsschutzgesetz oder steuerliche Pflichten greifen. Lass deinen Vertrag und deine Preise deshalb von einer Fachperson prüfen.",
        ],
      },
      {
        heading: "6. Die richtige Software wählen",
        paragraphs: [
          "Zu Beginn reichen einzelne Werkzeuge. Ab etwa zehn Kunden kostet das Hin- und Herspringen zwischen App, Tabelle, Chat und Zahlungsdienst aber spürbar Zeit. Eine Coaching-Software bündelt Kundenverwaltung, Pläne, Check-ins, Nachrichten und Zahlungen an einem Ort. Worauf du bei der Auswahl achten solltest, liest du in unserem Ratgeber [Coaching-Software auswählen](/ratgeber/coaching-software-auswaehlen).",
        ],
      },
      {
        heading: "7. Kunden gewinnen und halten",
        paragraphs: [
          "Neue Kunden kommen am Anfang meist über Empfehlungen und soziale Netzwerke. Zeige echte Abläufe statt nur Vorher-nachher-Bilder: wie ein Check-in aussieht, wie du Pläne anpasst, wie du erreichbar bist. Eine eigene Coach-Webseite mit Paketen und Kontaktformular macht den Einstieg einfach.",
          "Kunden zu halten ist günstiger, als neue zu gewinnen. Regelmäßige Check-ins, sichtbarer Fortschritt und schnelle Antworten sind dafür wichtiger als jede Rabattaktion.",
        ],
      },
    ],
    faq: [
      { q: "Wie viele Kunden kann ich im Online-Coaching betreuen?", a: "Das hängt vom Paket ab. Mit standardisierten Abläufen und wöchentlichen Check-ins betreuen viele Coaches 20 bis 40 Kunden neben anderen Tätigkeiten. Entscheidend ist die Zeit pro Kunde und Woche." },
      { q: "Brauche ich eine eigene App für mein Coaching?", a: "Nein. Eine Coaching-Software mit Kunden-App reicht aus. Deine Kunden sehen dort Pläne, tragen Trainings und Mahlzeiten ein und senden Check-ins, ohne dass du eine eigene App entwickeln musst." },
      { q: "Was kostet der Start ins Online-Coaching?", a: "Die Fixkosten sind gering: Software, Webseite, ggf. Versicherung und Beratung. Rechne vor allem deine Zeit ein, bis die ersten Kunden kommen." },
    ],
  },

  "coaching-software-auswaehlen": {
    title: "Coaching-Software auswählen: 10 Kriterien für Fitness- und Ernährungscoaches",
    metaTitle: "Coaching-Software auswählen: 10 Kriterien",
    description: "Welche Coaching-Software passt zu dir? 10 Kriterien von Trainingsplänen über Check-ins bis Datenschutz, mit Checkliste für den Vergleich.",
    intro: "Es gibt viele Apps für Coaches, aber nicht jede passt zu deinem Geschäftsmodell. Ein Personal Trainer mit Terminen im Studio braucht anderes als ein reiner Online-Coach mit 40 Kunden. Mit diesen zehn Kriterien findest du heraus, welche Software zu dir passt.",
    sections: [
      {
        heading: "1. Kundenverwaltung",
        paragraphs: [
          "Alle Infos zu einem Kunden sollten an einem Ort liegen: Ziele, Anamnese, Notizen, Verträge, Fortschritt und Nachrichten. Achte darauf, dass interne Notizen von kundensichtbaren Inhalten getrennt sind und du Kunden filtern und gruppieren kannst.",
        ],
      },
      {
        heading: "2. Trainingspläne",
        paragraphs: [
          "Prüfe, wie flexibel der Planer ist: Wochen und Tage, Sätze, Wiederholungen, RPE oder RIR, Pausen, Supersätze, Tempo. Eine große Übungsbibliothek und wiederverwendbare Vorlagen sparen dir jede Woche Stunden.",
        ],
      },
      {
        heading: "3. Workout-Tracking für Kunden",
        paragraphs: [
          "Deine Kunden trainieren mit dem Smartphone in der Hand. Die App sollte die letzte Leistung zeigen, einen Pausen-Timer haben und auch ohne Empfang im Keller-Gym funktionieren.",
        ],
      },
      {
        heading: "4. Ernährung",
        paragraphs: [
          "Wenn du Ernährung coachst, brauchst du Makroziele, ein Ernährungstagebuch mit guter Lebensmitteldatenbank und am besten einen Barcode-Scanner. Für manche Kunden ist es sinnvoll, Kalorienzahlen auszublenden. Auch das sollte möglich sein.",
        ],
      },
      {
        heading: "5. Check-ins und Fortschritt",
        paragraphs: [
          "Check-ins sind das Herz des Online-Coachings. Gute Software erinnert Kunden automatisch, sammelt Antworten, Gewicht, Umfänge und Fotos und zeigt dir übersichtlich, wer noch offen ist. Mehr dazu im Ratgeber [Check-ins im Online-Coaching](/ratgeber/check-ins-im-online-coaching).",
        ],
      },
      {
        heading: "6. Kommunikation",
        paragraphs: [
          "Nachrichten gehören zum Kunden, nicht in deinen privaten Messenger. Praktisch sind Sprachnachrichten, Rundnachrichten an Gruppen und Benachrichtigungen, die keine sensiblen Inhalte verraten.",
        ],
      },
      {
        heading: "7. Zahlungen und Verträge",
        paragraphs: [
          "Wiederkehrende Zahlungen, Rechnungen und Vertragslaufzeiten sollten direkt mit dem Kunden verknüpft sein. So siehst du sofort, wer bezahlt hat und wessen Vertrag bald endet.",
        ],
      },
      {
        heading: "8. Datenschutz und Serverstandort",
        paragraphs: [
          "Für Coaches in Deutschland und der EU ist das ein Pflichtpunkt. Frage nach dem Serverstandort, einem Vertrag zur Auftragsverarbeitung, Zwei-Faktor-Anmeldung und danach, wie Fotos und Gesundheitsdaten geschützt werden.",
        ],
      },
      {
        heading: "9. Eigene Marke",
        paragraphs: [
          "Deine Kunden sollen dein Coaching erleben, nicht das Logo des Software-Anbieters. Achte auf eigenes Logo, eigene Farben und eine Coach-Webseite, über die Interessenten Pakete anfragen oder buchen können.",
        ],
      },
      {
        heading: "10. Preis und Wachstum",
        paragraphs: [
          "Vergleiche nicht nur den Einstiegspreis, sondern auch, was bei 30 oder 60 Kunden passiert und welche Funktionen erst in teureren Tarifen kommen. Eine kostenlose Testphase zeigt dir am schnellsten, ob die Abläufe zu dir passen.",
        ],
      },
      {
        heading: "Checkliste für deinen Vergleich",
        paragraphs: ["Teste jede Software mit einem echten Ablauf: Lege einen Testkunden an, weise einen Plan zu, trainiere selbst eine Einheit in der Kunden-App und sende einen Check-in. Dabei merkst du schnell, was im Alltag funktioniert."],
        list: [
          "Wie lange dauert es, einen Kunden komplett einzurichten?",
          "Wie fühlt sich die Kunden-App auf dem Smartphone an?",
          "Funktioniert das Training ohne Internet?",
          "Gibt es einen Vertrag zur Auftragsverarbeitung und EU-Server?",
          "Was kostet die Software bei deiner geplanten Kundenzahl?",
        ],
      },
    ],
    faq: [
      { q: "Was ist eine Coaching-Software?", a: "Eine Coaching-Software bündelt Kundenverwaltung, Trainings- und Ernährungspläne, Check-ins, Nachrichten und oft Zahlungen in einem System. Kunden nutzen dazu eine eigene App." },
      { q: "Ab wann lohnt sich eine Coaching-Software?", a: "Spätestens ab etwa zehn Kunden spart sie spürbar Zeit. Viele Coaches starten früher, weil sie von Anfang an professionelle Abläufe wollen." },
      { q: "Kann ich {product} kostenlos testen?", a: "Ja. Du kannst {product} 7 Tage kostenlos testen. Die Tarife findest du auf der [Preisseite](/preise)." },
    ],
  },

  "kalorienbedarf-berechnen": {
    title: "Kalorienbedarf berechnen: Grundumsatz, Gesamtumsatz und Kalorienziel",
    metaTitle: "Kalorienbedarf berechnen: so geht's richtig",
    description: "Kalorienbedarf berechnen in 3 Schritten: Grundumsatz nach Mifflin-St Jeor, Gesamtumsatz mit Aktivitätsfaktor und Kalorienziel zum Abnehmen.",
    intro: "Wie viele Kalorien brauchst du am Tag? Die Antwort setzt sich aus drei Teilen zusammen: deinem Grundumsatz, deinem Aktivitätsniveau und deinem Ziel. Hier erfährst du, wie die Berechnung funktioniert und wie du das Ergebnis im Alltag nutzt. Wenn du direkt rechnen willst, nutze unseren kostenlosen [Kalorienrechner](/rechner/kalorienbedarf).",
    sections: [
      {
        heading: "Schritt 1: Grundumsatz berechnen",
        paragraphs: [
          "Der Grundumsatz ist die Energie, die dein Körper in völliger Ruhe für Atmung, Herzschlag, Organe und Körpertemperatur braucht. Eine gut untersuchte Schätzformel ist die Mifflin-St-Jeor-Formel:",
        ],
        list: [
          "Männer: 10 × Gewicht in kg + 6,25 × Größe in cm − 5 × Alter + 5",
          "Frauen: 10 × Gewicht in kg + 6,25 × Größe in cm − 5 × Alter − 161",
        ],
      },
      {
        heading: "Schritt 2: Gesamtumsatz mit dem Aktivitätsfaktor",
        paragraphs: [
          "Zum Grundumsatz kommt alles, was du dich bewegst: Arbeit, Alltag und Training. Dafür multiplizierst du den Grundumsatz mit einem Aktivitätsfaktor (PAL-Wert). Das Ergebnis ist dein Gesamtumsatz, also der Bedarf, bei dem dein Gewicht etwa gleich bleibt.",
        ],
        list: [
          "ca. 1,2: überwiegend sitzend, kaum Bewegung",
          "ca. 1,375: leichte Aktivität oder 1–3 Trainingseinheiten pro Woche",
          "ca. 1,55: mäßig aktiv, 3–5 Einheiten pro Woche",
          "ca. 1,725: sehr aktiv, fast tägliches Training oder körperliche Arbeit",
        ],
      },
      {
        heading: "Schritt 3: Kalorienziel festlegen",
        paragraphs: [
          "Zum Abnehmen isst du etwas weniger als deinen Gesamtumsatz, zum Muskelaufbau etwas mehr. Bewährt hat sich ein moderates Defizit von etwa 300 bis 500 kcal pro Tag beim Abnehmen und ein kleiner Überschuss von etwa 200 bis 300 kcal beim Muskelaufbau. Größere Sprünge führen beim Abnehmen oft zu Hunger und Leistungsverlust und beim Aufbau zu unnötigem Fettzuwachs.",
          "Wie du dein Kalorienziel auf Eiweiß, Kohlenhydrate und Fett verteilst, berechnest du mit dem [Makrorechner](/rechner/makros).",
        ],
      },
      {
        heading: "Ein Rechenbeispiel",
        paragraphs: [
          "Eine 30-jährige Frau, 168 cm groß, 65 kg schwer, trainiert dreimal pro Woche. Grundumsatz: 10 × 65 + 6,25 × 168 − 5 × 30 − 161 = 1.389 kcal. Gesamtumsatz mit Faktor 1,55: rund 2.150 kcal. Für eine Abnahme liegt ein sinnvolles Ziel bei etwa 1.700 bis 1.850 kcal pro Tag.",
        ],
      },
      {
        heading: "Warum der berechnete Wert nur ein Startpunkt ist",
        paragraphs: [
          "Jede Formel ist eine Schätzung. Der echte Bedarf kann um mehrere hundert Kalorien abweichen, etwa durch Muskelmasse, Alltagsbewegung oder Schlaf. Nutze den berechneten Wert deshalb als Start und beobachte zwei bis drei Wochen lang dein Gewicht im Wochendurchschnitt.",
          "Bleibt das Gewicht trotz Defizit gleich, senke das Ziel leicht. Nimmst du schneller ab als geplant, erhöhe es. Genau so arbeiten auch Coaches mit ihren Kunden: mit einem Startwert und regelmäßigen Anpassungen im Check-in.",
        ],
      },
      {
        heading: "Kalorien im Alltag erfassen",
        paragraphs: [
          "Ein Ernährungstagebuch hilft, das Ziel wirklich zu treffen. In der App von {product} trägst du Mahlzeiten per Suche oder Barcode-Scanner ein und siehst deine Wochenauswertung. Wenn du mit einem Coach arbeitest, sieht er deine Einträge direkt und kann dein Ziel anpassen.",
        ],
      },
    ],
    faq: [
      { q: "Wie genau ist die Mifflin-St-Jeor-Formel?", a: "Sie gilt als eine der genaueren Schätzformeln für gesunde Erwachsene, bleibt aber eine Schätzung. Einzelne Personen können deutlich abweichen." },
      { q: "Soll ich an Trainingstagen mehr essen?", a: "Das ist möglich, aber nicht nötig. Entscheidend ist der Durchschnitt über die Woche. Manche verteilen mehr Kohlenhydrate auf Trainingstage, weil es sich besser anfühlt." },
      { q: "Ist der Kalorienrechner ein medizinischer Rat?", a: "Nein. Bei Erkrankungen, in der Schwangerschaft oder bei Essstörungen sprich bitte mit einer Ärztin, einem Arzt oder einer Ernährungsfachkraft." },
    ],
  },

  "check-ins-im-online-coaching": {
    title: "Check-ins im Online-Coaching: Fragen, Ablauf und Vorlage",
    metaTitle: "Check-ins im Online-Coaching: Fragen und Vorlage",
    description: "Wöchentliche Check-ins richtig aufbauen: die besten Fragen, Messwerte und Fotos, ein fester Ablauf und Tipps für schnelles Feedback.",
    intro: "Im Online-Coaching siehst du deine Kunden selten live. Der Check-in ersetzt das Gespräch im Studio: Hier erfährst du, wie die Woche lief, und hier entscheidest du, was sich ändert. Gute Check-ins sind kurz für den Kunden und aussagekräftig für dich.",
    sections: [
      {
        heading: "Wie oft sollte ein Check-in stattfinden?",
        paragraphs: [
          "Für die meisten Kunden ist ein wöchentlicher Check-in ideal. Er ist häufig genug, um Probleme früh zu erkennen, und selten genug, um nicht lästig zu werden. Fortgeschrittene Kunden kommen auch mit einem Check-in alle zwei Wochen gut zurecht. Wichtig ist ein fester Tag, zum Beispiel jeden Sonntag.",
        ],
      },
      {
        heading: "Die besten Fragen für den wöchentlichen Check-in",
        paragraphs: ["Mische Skalen (schnell zu beantworten und vergleichbar) mit offenen Fragen (persönlich und aufschlussreich). Acht bis zwölf Fragen reichen."],
        list: [
          "Wie zufrieden bist du mit deiner Woche? (1–10)",
          "Wie viele geplante Trainingseinheiten hast du geschafft?",
          "Wie gut hast du dich an deinen Ernährungsplan gehalten? (1–10)",
          "Wie hast du geschlafen? (1–10)",
          "Wie hoch war dein Stress? (1–10)",
          "Wie war dein Hunger? (1–10)",
          "Gab es Schmerzen oder Beschwerden?",
          "Was lief diese Woche besonders gut?",
          "Wobei brauchst du Unterstützung?",
        ],
      },
      {
        heading: "Messwerte und Fortschrittsfotos",
        paragraphs: [
          "Das Gewicht schwankt von Tag zu Tag. Aussagekräftiger ist der Wochendurchschnitt aus mehreren Messungen morgens nach dem Aufstehen. Ergänze Umfänge, etwa Taille und Hüfte, alle zwei bis vier Wochen.",
          "Fortschrittsfotos zeigen Veränderungen, die die Waage nicht zeigt. Damit sie vergleichbar sind, sollten Licht, Ort, Kleidung und Pose gleich bleiben. Fotos sind sensible Daten: Sie gehören in eine geschützte Software, nicht in einen Messenger.",
        ],
      },
      {
        heading: "Ein Ablauf, der Zeit spart",
        paragraphs: ["Ein fester Ablauf macht den Check-in für dich planbar:"],
        list: [
          "Der Kunde wird am Check-in-Tag automatisch erinnert.",
          "Du siehst gesammelt, wer eingereicht hat und wer noch offen ist.",
          "Du liest Antworten, Messwerte und Fotos auf einer Seite, mit dem Verlauf der letzten Wochen.",
          "Du gibst kurzes Feedback: ein Lob, eine Beobachtung, eine konkrete Aufgabe für die nächste Woche.",
          "Wenn nötig, passt du Training oder Kalorienziel direkt an.",
        ],
      },
      {
        heading: "Feedback, das ankommt",
        paragraphs: [
          "Kunden lesen dein Feedback genau. Beginne mit etwas Positivem, sprich ein Thema klar an und gib höchstens ein bis zwei Aufgaben für die nächste Woche. Eine kurze Sprachnachricht wirkt oft persönlicher als ein langer Text.",
          "Bei vielen Kunden kann ein KI-Assistent helfen, einen ersten Entwurf vorzubereiten. In {product} gibt es dafür im Business-Tarif einen Check-in-Assistenten. Den Entwurf prüfst und änderst du immer selbst, bevor er an den Kunden geht.",
        ],
      },
      {
        heading: "Check-ins mit {product}",
        paragraphs: [
          "In {product} legst du Check-in-Vorlagen mit Skalen, Freitext, Messwerten und Fotos an, planst sie pro Kunde und siehst alle Einreichungen in einer Übersicht. Mehr dazu auf der Seite [Funktionen](/funktionen) oder im [Hilfe-Center](/hilfe/coach).",
        ],
      },
    ],
    faq: [
      { q: "Was ist ein Check-in im Coaching?", a: "Ein Check-in ist eine regelmäßige Rückmeldung des Kunden an den Coach, meist wöchentlich, mit Fragen zur Woche, Messwerten und oft Fotos. Der Coach antwortet mit Feedback und passt den Plan an." },
      { q: "Wie lange sollte ein Check-in für den Kunden dauern?", a: "Etwa fünf bis zehn Minuten. Dauert er länger, sinkt die Bereitschaft, ihn jede Woche auszufüllen." },
      { q: "Was tun, wenn ein Kunde keinen Check-in sendet?", a: "Erinnere freundlich und frage nach dem Grund. Oft steckt eine schwierige Woche dahinter. Genau dann ist der Kontakt besonders wichtig." },
    ],
  },
  ...guideDeMore,
  ...guideDeMore2,
};
