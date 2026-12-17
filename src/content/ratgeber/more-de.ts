import type { GuideArticleText } from "./types";
import type { GuideSlugMore } from "./registry";

/** Weitere Ratgeber-Artikel auf Deutsch (Quelle, Dezember 2026). Keine Heilversprechen, keine erfundenen Zahlen. */
export const guideDeMore: Record<GuideSlugMore, GuideArticleText> = {
  "fitness-coaching-plattform": {
    title: "Fitness-Coaching-Plattform: was sie können muss und was sie kostet",
    metaTitle: "Fitness-Coaching-Plattform: Funktionen und Kosten",
    description: "Was eine Coaching-Plattform für Fitness- und Ernährungscoaches können muss, welche Preismodelle es gibt und worauf du beim Datenschutz achtest.",
    intro: "Eine Coaching-Plattform ist mehr als eine Trainings-App. Sie verbindet Kundenverwaltung, Trainings- und Ernährungspläne, Check-ins, Nachrichten und Zahlungen in einem System, und deine Kunden nutzen sie über eine eigene App. Hier erfährst du, welche Funktionen eine Plattform für Fitness- und Ernährungscoaches wirklich braucht, welche Preismodelle es gibt und wie du die Kosten realistisch einschätzt.",
    sections: [
      {
        heading: "Coaching-Plattform, Coaching-Software, Coaching-App: was ist was?",
        paragraphs: [
          "Die Begriffe werden oft gleich verwendet. Mit Coaching-Software ist meist der Arbeitsbereich für dich als Coach gemeint: Kunden, Pläne, Termine, Auswertungen. Die Coaching-App ist das, was deine Kunden auf dem Handy sehen. Eine Coaching-Plattform verbindet beides, sodass Daten nicht zwischen Programmen hin- und herkopiert werden müssen.",
          "Wichtig ist die Abgrenzung zu Plattformen für Business- und Führungskräfte-Coaching. Diese vermitteln oft Coaches an Unternehmen und haben andere Schwerpunkte. Für Fitness- und Ernährungscoaching brauchst du Werkzeuge für Training, Ernährung und messbaren Fortschritt.",
        ],
      },
      {
        heading: "Diese Funktionen braucht eine Fitness-Coaching-Plattform",
        paragraphs: [
          "Die folgenden Bausteine decken den Alltag der meisten Online-Coaches und Personal Trainer ab. Fehlt einer davon, landest du schnell wieder bei Tabellen und Messengern.",
        ],
        list: [
          "Kundenverwaltung mit Zielen, Notizen, Status und Aufgaben",
          "Trainingsplaner mit Übungsbibliothek, Sätzen, Wiederholungen, Pausen und Vorlagen",
          "Workout-Tracker in der Kunden-App, der auch ohne Internetverbindung funktioniert",
          "Ernährungspläne mit Kalorien- und Makrozielen sowie ein Ernährungstagebuch",
          "Check-in-Formulare mit festen Fragen, Fotos und Messwerten",
          "Fortschrittsansicht mit Gewichtsverlauf, Umfängen und Fotovergleich",
          "Nachrichten direkt in der App statt über private Messenger",
          "Pakete, Verträge und Zahlungen",
        ],
      },
      {
        heading: "Datenschutz: Gesundheitsdaten richtig schützen",
        paragraphs: [
          "Gewicht, Fotos, Verletzungen oder Schlaf sind Gesundheitsdaten und nach Art. 9 DSGVO besonders geschützt. Achte deshalb darauf, dass die Plattform einen Vertrag zur Auftragsverarbeitung (AVV) anbietet, Daten in der EU speichert, Rollen und Rechte im Team trennt und Daten auf Wunsch exportiert und löscht.",
          "Prüfe auch, was in Push-Nachrichten und E-Mails steht. Gute Plattformen schicken dort nur allgemeine Hinweise wie „Du hast eine neue Nachricht“ und keine Inhalte. Wie {product} mit diesen Punkten umgeht, siehst du auf der Seite [Funktionen](/funktionen).",
        ],
      },
      {
        heading: "Preismodelle im Überblick",
        paragraphs: [
          "Coaching-Plattformen rechnen meist monatlich ab. Die Modelle unterscheiden sich vor allem darin, was den Preis steigen lässt. Vergleiche deshalb nicht nur den Einstiegspreis, sondern den Preis bei der Kundenzahl, die du in einem Jahr erwartest.",
        ],
        list: [
          "Staffeln nach Anzahl aktiver Kunden: einfach zu planen, der Preis steigt mit deinem Wachstum",
          "Preis pro Kunde: günstig am Anfang, bei vielen Kunden oft teurer",
          "Funktionsstufen: Grundfunktionen günstig, Ernährung, Automatisierungen oder Team erst in höheren Tarifen",
          "Zusatzkosten: eigene App mit deinem Logo, zusätzliche Teammitglieder, Zahlungsgebühren",
        ],
      },
      {
        heading: "Kosten realistisch einschätzen",
        paragraphs: [
          "Rechne die Plattform gegen die Zeit, die sie dir spart. Ein Beispiel mit angenommenen Werten: Sparst du pro Kunde und Woche zehn Minuten für das Zusammensuchen von Daten und Nachrichten, sind das bei 20 Kunden über 14 Stunden im Monat. Diese Zeit kannst du für neue Kunden oder bessere Betreuung nutzen.",
          "Plane außerdem die Umstellung ein: Kundendaten importieren, Vorlagen anlegen und Kunden einladen dauert ein paar Stunden. Eine kostenlose Testphase hilft, das vorher auszuprobieren. Die Tarife von {product} findest du auf der Seite [Preise](/preise).",
        ],
      },
      {
        heading: "So testest du eine Plattform richtig",
        paragraphs: [
          "Spiele in der Testphase eine echte Coaching-Woche durch, statt nur durch Menüs zu klicken. Lege einen Testkunden an, erstelle einen Plan, fülle als Kunde einen Check-in aus und antworte darauf. So merkst du schnell, ob die Abläufe zu deiner Arbeitsweise passen.",
        ],
        list: [
          "Wie schnell ist ein Trainingsplan aus einer Vorlage erstellt?",
          "Wie fühlt sich die App für deine Kunden an, auch auf älteren Handys?",
          "Kannst du deine Daten jederzeit exportieren?",
          "Gibt es Hilfe und Anleitungen auf Deutsch?",
        ],
      },
    ],
    faq: [
      { q: "Brauche ich als Personal Trainer eine Coaching-Plattform?", a: "Sobald du Kunden auch zwischen den Terminen betreust, lohnt sie sich meist. Trainingspläne, Hausaufgaben und Fortschritt liegen dann an einem Ort, und Kunden trainieren auch ohne dich nach Plan." },
      { q: "Kann ich mit einer Plattform auch Ernährungscoaching anbieten?", a: "Ja, wenn sie Ernährungspläne mit Makrozielen und ein Ernährungstagebuch hat. Achte auf eine Lebensmitteldatenbank mit nachvollziehbaren Quellen und auf einen Barcode-Scanner für deine Kunden." },
      { q: "Wie wechsle ich von Tabellen zu einer Plattform?", a: "Importiere zuerst deine Kundenliste, lege zwei oder drei Vorlagen für Pläne an und lade dann die Kunden Schritt für Schritt ein. Neue Kunden startest du direkt auf der Plattform." },
    ],
  },

  "kunden-gewinnen-online-coaching": {
    title: "Kunden gewinnen als Online-Coach: 8 Wege, die ohne Werbebudget funktionieren",
    metaTitle: "Kunden gewinnen als Online-Coach: 8 Wege",
    description: "So gewinnst du als Fitness- oder Ernährungscoach neue Online-Kunden: Nische, Inhalte, Empfehlungen, Coach-Webseite und ein klares Erstgespräch.",
    intro: "Die meisten Online-Coaches scheitern nicht am Fachwissen, sondern daran, regelmäßig neue Kunden zu finden. Gute Nachricht: Für die ersten 10 bis 20 Kunden brauchst du kein großes Werbebudget. Du brauchst ein klares Angebot, sichtbare Arbeit und einen einfachen Weg vom ersten Kontakt zur Buchung. Diese acht Wege haben sich bewährt.",
    sections: [
      {
        heading: "1. Eine klare Nische wählen",
        paragraphs: [
          "Wer alle anspricht, wird von niemandem gefunden. Eine Nische wie „Krafttraining für Berufstätige über 40“ oder „Ernährungscoaching für Schichtarbeiter“ macht deine Inhalte konkreter und deine Empfehlungen treffsicherer. Du kannst die Nische später erweitern.",
        ],
      },
      {
        heading: "2. Inhalte zeigen, wie du arbeitest",
        paragraphs: [
          "Vorher-nachher-Bilder allein überzeugen kaum noch. Zeige stattdessen deinen Ablauf: wie ein Check-in aussieht, wie du einen Plan anpasst, wie du auf Rückschläge reagierst. Kurze Videos und Karussell-Beiträge mit einem einzigen Tipp funktionieren in sozialen Netzwerken gut.",
          "Bilder und Ergebnisse von Kunden zeigst du nur mit deren schriftlicher Einwilligung. Verzichte auf Heilversprechen und garantierte Ergebnisse. Das ist rechtlich sicherer und wirkt glaubwürdiger.",
        ],
      },
      {
        heading: "3. Kostenlose Hilfe als Einstieg anbieten",
        paragraphs: [
          "Ein nützliches Werkzeug bringt Menschen dazu, sich mit dir zu beschäftigen. Verlinke zum Beispiel einen [Kalorienrechner](/rechner/kalorienbedarf) oder einen [Makrorechner](/rechner/makros) und erkläre in einem Beitrag, wie man das Ergebnis im Alltag nutzt. Wer danach Fragen hat, schreibt dir.",
        ],
      },
      {
        heading: "4. Eine eigene Coach-Webseite mit Paketen",
        paragraphs: [
          "Ein Instagram-Profil allein ist kein Angebot. Eine eigene Seite mit deinen Paketen, deinem Ablauf und einem Kontaktformular beantwortet die wichtigsten Fragen, bevor jemand schreibt. In {product} erstellst du so eine Seite ohne Programmierkenntnisse, Interessenten landen direkt in deiner Kundenverwaltung.",
        ],
      },
      {
        heading: "5. Empfehlungen aktiv anstoßen",
        paragraphs: [
          "Zufriedene Kunden empfehlen dich gern, sie denken nur selten von selbst daran. Frage nach einem erreichten Zwischenziel, ob sie jemanden kennen, dem dein Coaching helfen würde. Ein kleiner Bonus für beide Seiten, etwa ein Gratismonat, gibt den Anstoß.",
        ],
      },
      {
        heading: "6. Lokal sichtbar werden",
        paragraphs: [
          "Auch Online-Coaches profitieren von ihrer Region. Ein Unternehmensprofil bei Google, Kooperationen mit Physiotherapiepraxen oder Studios und ein Probetraining vor Ort schaffen Vertrauen. Viele Kunden starten mit persönlichem Kontakt und wechseln dann ins Online-Coaching.",
        ],
      },
      {
        heading: "7. Das Erstgespräch strukturieren",
        paragraphs: [
          "Im Erstgespräch entscheidet sich, ob aus Interesse ein Kunde wird. Höre mehr zu, als du redest, und führe das Gespräch mit einer festen Reihenfolge.",
        ],
        list: [
          "Ziel und Grund: Was soll sich ändern, und warum gerade jetzt?",
          "Bisherige Versuche: Was hat schon funktioniert, was nicht?",
          "Alltag: Zeit, Arbeit, Familie, Trainingsmöglichkeiten",
          "Dein Vorschlag: passendes Paket mit Ablauf und Preis",
          "Nächster Schritt: Starttermin und Anamnesebogen",
        ],
      },
      {
        heading: "8. Kunden halten statt nur gewinnen",
        paragraphs: [
          "Jeder Kunde, der bleibt, muss nicht neu gewonnen werden. Regelmäßige [Check-ins](/ratgeber/check-ins-im-online-coaching), sichtbarer Fortschritt und schnelle Antworten halten Kunden länger als jede Rabattaktion. Frage vor dem Ende einer Laufzeit aktiv, wie es weitergehen soll.",
        ],
      },
    ],
    faq: [
      { q: "Wie viele Beiträge sollte ich pro Woche posten?", a: "Lieber drei gute Beiträge pro Woche über Monate als jeden Tag für zwei Wochen. Regelmäßigkeit ist wichtiger als Menge." },
      { q: "Lohnt sich bezahlte Werbung am Anfang?", a: "Meist erst, wenn dein Angebot und dein Erstgespräch funktionieren. Sonst bezahlst du für Kontakte, die nicht zu Kunden werden." },
      { q: "Wie gehe ich mit Interessenten um, die nicht sofort buchen?", a: "Halte sie als Interessenten fest, frag nach einem passenden Zeitpunkt und melde dich dann wieder. Viele buchen nach dem zweiten oder dritten Kontakt." },
    ],
  },

  "online-coaching-preise-kalkulieren": {
    title: "Preise im Online-Coaching kalkulieren: so findest du den richtigen Preis",
    metaTitle: "Online-Coaching Preise kalkulieren: Anleitung",
    description: "So kalkulierst du Preise für dein Online-Coaching: Zeit pro Kunde, Stundensatz, Fixkosten, Pakete und Laufzeiten, mit Rechenbeispiel.",
    intro: "Viele Coaches setzen ihren Preis nach Gefühl oder kopieren den der Konkurrenz. Das führt oft zu Preisen, die sich nicht tragen. Besser ist eine einfache Rechnung aus deiner Zeit, deinen Kosten und deinem Ziel. Hier lernst du, wie du einen Preis kalkulierst, der für dich und deine Kunden fair ist.",
    sections: [
      {
        heading: "1. Zeit pro Kunde messen",
        paragraphs: [
          "Schreibe zwei Wochen lang auf, wie viel Zeit du pro Kunde brauchst: Check-in lesen und beantworten, Pläne anpassen, Nachrichten, Termine. Dazu kommt der einmalige Aufwand beim Start, etwa für Anamnese und den ersten Plan.",
        ],
      },
      {
        heading: "2. Stundensatz und Fixkosten festlegen",
        paragraphs: [
          "Überlege, was du im Monat verdienen willst und wie viele Stunden du tatsächlich coachen kannst. Rechne nicht mit 40 Stunden Coaching pro Woche: Inhalte, Kundengewinnung, Buchhaltung und Weiterbildung kosten ebenfalls Zeit.",
          "Zu den Fixkosten gehören Software, Webseite, Versicherungen, Steuerberatung und Weiterbildungen. Teile sie durch die Zahl der Kunden, die du realistisch betreust.",
        ],
      },
      {
        heading: "3. Rechenbeispiel",
        paragraphs: [
          "Ein Beispiel mit angenommenen Werten: Du brauchst pro Kunde und Woche 30 Minuten, also etwa 2 Stunden im Monat. Bei einem Stundensatz von 60 € sind das 120 €. Deine Fixkosten von 300 € im Monat verteilen sich auf 20 Kunden, also 15 € pro Kunde. Die Untergrenze liegt damit bei rund 135 € im Monat, vor Steuern.",
          "Diese Zahl ist deine Untergrenze, nicht dein Preis. Den Preis bestimmt auch, welchen Wert dein Coaching für die Zielgruppe hat und wie viel persönliche Betreuung du bietest.",
        ],
      },
      {
        heading: "4. Pakete statt Einzelleistungen",
        paragraphs: [
          "Pakete machen die Entscheidung leichter und sorgen für planbare Einnahmen. Zwei bis drei Pakete reichen. Ein Paket sollte immer ein Ergebnis und einen Ablauf beschreiben, nicht nur Leistungen aufzählen.",
        ],
        list: [
          "Basis: Trainingsplan, monatlicher Check-in, Antworten per Nachricht",
          "Komplett: Training und Ernährung, wöchentlicher Check-in, schnellere Antwortzeiten",
          "Premium: zusätzlich Videoanalyse oder Termine vor Ort",
        ],
      },
      {
        heading: "5. Laufzeiten und Zahlungsweise",
        paragraphs: [
          "Laufzeiten von drei bis sechs Monaten passen zu realistischen Zielen und geben dir Planungssicherheit. Monatliche Zahlung senkt die Einstiegshürde, Zahlung im Voraus kannst du mit einem kleinen Vorteil belohnen. Halte die Kündigungsbedingungen schriftlich fest.",
          "Im Online-Coaching mit festem Lehrplan und Lernkontrolle kann das Fernunterrichtsschutzgesetz greifen. Prüfe deine Verträge deshalb mit einer Fachperson, bevor du sie einsetzt.",
        ],
      },
      {
        heading: "6. Steuern nicht vergessen",
        paragraphs: [
          "Ob du Umsatzsteuer ausweisen musst, hängt unter anderem von der Kleinunternehmerregelung ab. Seit 2025 gelten dafür in Deutschland 25.000 € Umsatz im Vorjahr und 100.000 € im laufenden Jahr als Grenzen. Lass dich von einer Steuerberatung beraten, bevor du Preise veröffentlichst.",
        ],
      },
      {
        heading: "7. Preise regelmäßig überprüfen",
        paragraphs: [
          "Überprüfe deine Preise zweimal im Jahr. Steigt deine Auslastung oder hast du eine Warteliste, ist das ein Zeichen für eine Erhöhung. Bestehende Kunden kannst du zu ihrem bisherigen Preis weiterbetreuen, neue Kunden starten zum neuen Preis.",
        ],
      },
    ],
    faq: [
      { q: "Soll ich meine Preise auf der Webseite zeigen?", a: "Meist ja. Sichtbare Preise sortieren Interessenten vor, die nicht zu deinem Angebot passen, und sparen dir Zeit im Erstgespräch." },
      { q: "Sind Rabatte sinnvoll?", a: "Nur gezielt, zum Beispiel für Empfehlungen oder Vorauszahlung. Dauerhafte Rabatte senken den wahrgenommenen Wert deines Coachings." },
      { q: "Was mache ich, wenn Kunden den Preis zu hoch finden?", a: "Erkläre den Ablauf und das Ergebnis statt den Preis zu senken. Passt das Budget nicht, kann ein kleineres Paket die bessere Lösung sein." },
    ],
  },

  "makros-berechnen": {
    title: "Makros berechnen: Protein, Fett und Kohlenhydrate richtig verteilen",
    metaTitle: "Makros berechnen: Protein, Fett, Kohlenhydrate",
    description: "Makros berechnen in 4 Schritten: Kalorienziel, Protein pro kg Körpergewicht, Fettanteil und Kohlenhydrate. Mit Rechenbeispiel und Rechner.",
    intro: "Makronährstoffe, kurz Makros, sind Protein, Fett und Kohlenhydrate. Ihre Verteilung bestimmt, wie satt du bist, wie gut du trainierst und wie viel Muskulatur du beim Abnehmen behältst. Hier erfährst du Schritt für Schritt, wie du deine Makros berechnest. Wenn du direkt rechnen willst, nutze unseren kostenlosen [Makrorechner](/rechner/makros).",
    sections: [
      {
        heading: "Schritt 1: Kalorienziel festlegen",
        paragraphs: [
          "Makros sind die Aufteilung deiner Kalorien. Deshalb brauchst du zuerst ein Kalorienziel für dein Ziel: Abnehmen, Halten oder Muskelaufbau. Wie das geht, erklärt unser Ratgeber [Kalorienbedarf berechnen](/ratgeber/kalorienbedarf-berechnen).",
        ],
      },
      {
        heading: "Schritt 2: Protein pro Kilogramm Körpergewicht",
        paragraphs: [
          "Für Menschen, die Krafttraining machen, empfehlen Fachgesellschaften etwa 1,4 bis 2,0 g Protein pro Kilogramm Körpergewicht am Tag. Beim Abnehmen hilft eine Menge im oberen Bereich, Muskulatur zu erhalten. Bei starkem Übergewicht rechnen viele Coaches mit dem Zielgewicht statt mit dem aktuellen Gewicht.",
          "Bei Nierenerkrankungen oder anderen gesundheitlichen Einschränkungen sprich die Proteinmenge vorher mit deiner Ärztin oder deinem Arzt ab.",
        ],
      },
      {
        heading: "Schritt 3: Fett nicht zu niedrig ansetzen",
        paragraphs: [
          "Fett liefert essenzielle Fettsäuren und hilft bei der Aufnahme fettlöslicher Vitamine. Ein Anteil von etwa 25 bis 35 Prozent der Kalorien ist für die meisten Menschen ein guter Rahmen. Sehr fettarme Ernährung über lange Zeit ist nicht sinnvoll.",
        ],
      },
      {
        heading: "Schritt 4: Kohlenhydrate füllen den Rest",
        paragraphs: [
          "Die Kalorien, die nach Protein und Fett übrig bleiben, gehen an die Kohlenhydrate. Sie sind die wichtigste Energiequelle für intensives Training. Für die Umrechnung gelten diese Werte:",
        ],
        list: [
          "1 g Protein: ca. 4 kcal",
          "1 g Kohlenhydrate: ca. 4 kcal",
          "1 g Fett: ca. 9 kcal",
          "1 g Alkohol: ca. 7 kcal",
        ],
      },
      {
        heading: "Rechenbeispiel",
        paragraphs: [
          "Eine Person mit 75 kg möchte abnehmen und hat ein Kalorienziel von 2.000 kcal. Mit 2,0 g Protein pro kg ergeben sich 150 g Protein, also 600 kcal. 30 Prozent Fett sind 600 kcal, also etwa 67 g Fett. Für Kohlenhydrate bleiben 800 kcal, also 200 g.",
        ],
      },
      {
        heading: "Makros im Alltag umsetzen",
        paragraphs: [
          "Niemand trifft seine Makros jeden Tag aufs Gramm. Wichtiger ist der Wochenschnitt. Plane zuerst die Proteinquellen für jede Mahlzeit, der Rest ergibt sich oft von selbst. Ein Ernährungstagebuch mit Barcode-Scanner macht das Eintragen schnell und zeigt dir, wo du stehst.",
          "Prüfe nach zwei bis drei Wochen, ob sich Gewicht und Leistung in die gewünschte Richtung entwickeln, und passe dann an. Einzelne Tage mit Abweichungen sind normal.",
        ],
      },
    ],
    faq: [
      { q: "Muss ich Makros zählen, um abzunehmen?", a: "Nein. Für das Abnehmen ist die Kalorienbilanz entscheidend. Makros helfen dir aber, satt zu bleiben und Muskulatur zu erhalten." },
      { q: "Wie viel Protein ist zu viel?", a: "Für gesunde Erwachsene gelten auch Mengen über 2 g pro kg als unbedenklich, bringen für den Muskelaufbau aber meist keinen zusätzlichen Vorteil. Bei Erkrankungen sprich mit deiner Ärztin oder deinem Arzt." },
      { q: "Sollte ich an Trainingstagen anders essen?", a: "Das kann sinnvoll sein, zum Beispiel mehr Kohlenhydrate an Trainingstagen und weniger an Ruhetagen. Für den Anfang reicht aber ein gleiches Ziel an allen Tagen." },
    ],
  },

  "trainingsplan-erstellen": {
    title: "Trainingsplan erstellen: Aufbau, Volumen und Progression für Kraft und Muskelaufbau",
    metaTitle: "Trainingsplan erstellen: Aufbau und Progression",
    description: "Trainingsplan erstellen in 6 Schritten: Ziel, Trainingssplit, Übungsauswahl, Sätze und Wiederholungen, Progression und Deload-Wochen.",
    intro: "Ein guter Trainingsplan ist kein Zufall. Er passt zum Ziel, zur verfügbaren Zeit und zur Trainingserfahrung, und er wird mit der Zeit schwerer. In diesem Ratgeber lernst du, wie du einen Trainingsplan für Kraft und Muskelaufbau erstellst, für dich selbst oder für deine Kunden.",
    sections: [
      {
        heading: "1. Ziel und Rahmen klären",
        paragraphs: [
          "Am Anfang stehen drei Fragen: Was ist das Ziel, wie viele Tage pro Woche sind realistisch, und welche Geräte stehen zur Verfügung? Ein Plan mit drei Einheiten, die wirklich stattfinden, bringt mehr als einer mit fünf, die regelmäßig ausfallen.",
        ],
      },
      {
        heading: "2. Den passenden Trainingssplit wählen",
        paragraphs: [
          "Für Muskelaufbau hat sich bewährt, jede Muskelgruppe etwa zweimal pro Woche zu trainieren. Daraus ergeben sich je nach Zeit unterschiedliche Aufteilungen.",
        ],
        list: [
          "2 bis 3 Tage: Ganzkörpertraining",
          "4 Tage: Oberkörper und Unterkörper im Wechsel",
          "5 bis 6 Tage: Drücken, Ziehen, Beine (Push, Pull, Legs)",
        ],
      },
      {
        heading: "3. Übungen auswählen",
        paragraphs: [
          "Baue jede Einheit um wenige Grundübungen auf, etwa Kniebeuge, Kreuzheben, Bankdrücken, Rudern und Schulterdrücken oder passende Varianten an Geräten. Ergänze sie mit Isolationsübungen für kleinere Muskeln. Wähle Übungen, die die Person sicher und schmerzfrei ausführen kann.",
        ],
      },
      {
        heading: "4. Sätze, Wiederholungen und Intensität",
        paragraphs: [
          "Für Muskelaufbau zeigen Studien gute Ergebnisse mit etwa 10 bis 20 harten Sätzen pro Muskelgruppe und Woche. Einsteiger kommen mit weniger aus. Wiederholungen zwischen 6 und 15 funktionieren gut, für Kraft liegt der Schwerpunkt eher bei 3 bis 6.",
          "Die Intensität steuerst du mit RIR (Wiederholungen in Reserve) oder RPE. Ein Satz mit 1 bis 3 Wiederholungen in Reserve ist fordernd, aber gut kontrollierbar. Pausen von 2 bis 3 Minuten bei Grundübungen helfen, die Leistung zu halten.",
        ],
      },
      {
        heading: "5. Progression einplanen",
        paragraphs: [
          "Muskeln wachsen, wenn die Anforderung langsam steigt. Erhöhe zuerst die Wiederholungen innerhalb eines Bereichs, zum Beispiel von 8 auf 12, und danach das Gewicht. Halte jede Einheit fest, damit du die letzte Leistung kennst. Ein Workout-Tracker zeigt sie beim nächsten Training automatisch an.",
        ],
      },
      {
        heading: "6. Deload und Planwechsel",
        paragraphs: [
          "Nach vier bis acht Wochen harter Arbeit hilft eine leichtere Woche mit weniger Sätzen, Ermüdung abzubauen. Danach geht es mit einem angepassten Plan weiter. Wechsle Übungen nicht zu oft: Fortschritt lässt sich nur messen, wenn die Übungen einige Wochen gleich bleiben.",
          "Als Coach sparst du Zeit, wenn du mit Vorlagen arbeitest und sie pro Kunde anpasst. Fertige Pläne findest du in der Vorlagen-Bibliothek, mehr dazu auf der Seite [Funktionen](/funktionen).",
        ],
      },
    ],
    faq: [
      { q: "Wie lange sollte ein Training dauern?", a: "Für die meisten reichen 45 bis 75 Minuten. Entscheidend ist die Zahl der harten Sätze, nicht die Zeit im Studio." },
      { q: "Wie oft sollte ich meinen Trainingsplan ändern?", a: "Etwa alle vier bis acht Wochen, oder wenn der Fortschritt über mehrere Wochen stehen bleibt. Kleine Anpassungen wie mehr Gewicht gehören in jede Woche." },
      { q: "Brauche ich als Anfänger einen Split?", a: "Nein. Für Einsteiger ist ein Ganzkörperplan mit zwei bis drei Einheiten pro Woche meist die beste Wahl." },
    ],
  },
};
