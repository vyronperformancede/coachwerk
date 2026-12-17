import type { GuideArticleText } from "./types";
import type { GuideSlugMore2 } from "./registry";

/** Dritte Ratgeber-Runde auf Deutsch (Quelle, Dezember 2026). Keine Heilversprechen, keine Rechtsberatung. */
export const guideDeMore2: Record<GuideSlugMore2, GuideArticleText> = {
  "personal-trainer-online-coaching": {
    title: "Vom Personal Trainer zum Online-Coach: so gelingt das hybride Coaching",
    metaTitle: "Personal Trainer und Online-Coaching kombinieren",
    description: "Wie du als Personal Trainer Online-Coaching ergänzt: hybride Pakete, Abläufe zwischen den Terminen, Preise und die passende Software.",
    intro: "Als Personal Trainer ist dein Kalender die Grenze: Mehr als eine bestimmte Zahl an Terminen pro Woche geht nicht. Online-Coaching löst diese Grenze, ohne dass du den persönlichen Kontakt aufgeben musst. Am besten funktioniert für viele Trainer eine Mischung aus beidem, das hybride Coaching. Hier erfährst du, wie du es aufbaust.",
    sections: [
      {
        heading: "Was hybrides Coaching bedeutet",
        paragraphs: [
          "Beim hybriden Coaching trainierst du deine Kunden weiterhin persönlich, aber seltener. Dazwischen trainieren sie selbstständig nach deinem Plan, tragen ihre Einheiten in einer App ein und melden sich über Check-ins. Du siehst, was zwischen den Terminen passiert, und kannst die persönlichen Einheiten gezielter nutzen.",
        ],
      },
      {
        heading: "Drei Modelle, die sich bewährt haben",
        paragraphs: [
          "Welches Modell passt, hängt von deinen Kunden und deinem Standort ab. Viele Trainer bieten zwei davon parallel an.",
        ],
        list: [
          "Präsenz plus App: wie bisher persönlich, zusätzlich Plan und Tracking für Einheiten ohne dich",
          "Hybrid: zum Beispiel zwei persönliche Termine im Monat und wöchentliche Online-Check-ins",
          "Reines Online-Coaching: für Kunden, die weiter weg wohnen oder flexibel trainieren wollen",
        ],
      },
      {
        heading: "Bestehende Kunden mitnehmen",
        paragraphs: [
          "Am einfachsten startest du mit Kunden, die du schon kennst. Biete ihnen an, ihre Trainings zwischen den Terminen mit einem Plan in der App festzuhalten. So gewöhnen sie sich an die App, und du lernst die Abläufe kennen, bevor du neue Online-Kunden aufnimmst.",
          "Erkläre den Mehrwert konkret: Der Kunde weiß bei jedem Training, was zu tun ist, sieht seine letzte Leistung und kann dir Fragen schicken, ohne auf den nächsten Termin zu warten.",
        ],
      },
      {
        heading: "Preise für hybride Pakete",
        paragraphs: [
          "Hybride Pakete liegen meist zwischen reinem Personal Training und reinem Online-Coaching. Rechne aus, wie viel Zeit ein persönlicher Termin samt Anfahrt kostet und wie viel Zeit die Online-Betreuung pro Woche braucht. Wie du daraus einen Preis ableitest, liest du im Ratgeber [Preise im Online-Coaching kalkulieren](/ratgeber/online-coaching-preise-kalkulieren).",
        ],
      },
      {
        heading: "Die passende Software",
        paragraphs: [
          "Für hybrides Coaching brauchst du Terminbuchung und Online-Werkzeuge in einem System: Kalender mit Verfügbarkeiten, Trainingspläne, Workout-Tracker, Check-ins und Pakete. Sonst pflegst du Termine in einem Programm und Pläne in einem anderen. Wie {product} das für Personal Trainer löst, zeigt die Seite [Software für Personal Trainer](/fuer-personal-trainer).",
        ],
      },
    ],
    faq: [
      { q: "Verliere ich Kunden, wenn ich weniger persönliche Termine anbiete?", a: "Nicht, wenn du es als Zusatz anbietest. Kunden, die persönliche Termine wollen, behalten sie. Andere schätzen die Flexibilität und den niedrigeren Preis." },
      { q: "Wie viele Online-Kunden kann ich neben dem Studio betreuen?", a: "Das hängt von deinen festen Terminen ab. Plane feste Zeitblöcke für Check-ins und Nachrichten ein, statt sie zwischen Terminen zu erledigen." },
      { q: "Brauche ich für Online-Coaching eine andere Ausbildung?", a: "Fachlich nicht unbedingt. Neu sind Kommunikation auf Distanz, klare Abläufe und das Arbeiten mit Daten aus der App." },
    ],
  },

  "ernaehrungscoaching-online": {
    title: "Ernährungscoaching online anbieten: Ablauf, Werkzeuge und Grenzen",
    metaTitle: "Ernährungscoaching online anbieten: Leitfaden",
    description: "So bietest du Ernährungscoaching online an: Erstgespräch, Ernährungsrahmen, Tagebuch, Feedback zu Mahlzeiten und klare fachliche Grenzen.",
    intro: "Ernährung ist für viele Kunden der schwierigste Teil auf dem Weg zum Ziel. Online lässt sich Ernährungscoaching gut begleiten: Kunden protokollieren ihre Mahlzeiten, du siehst Muster und gibst gezieltes Feedback. Damit das funktioniert, brauchst du einen klaren Ablauf und die richtigen Werkzeuge, und du musst wissen, wo deine fachlichen Grenzen liegen.",
    sections: [
      {
        heading: "1. Erstgespräch und Ausgangslage",
        paragraphs: [
          "Frag nach Zielen, Tagesablauf, Essgewohnheiten, Vorlieben, Unverträglichkeiten und bisherigen Diäten. Lass deine Kunden vor dem Start drei bis sieben Tage wie gewohnt essen und alles eintragen. So siehst du die echte Ausgangslage statt einer geschönten.",
        ],
      },
      {
        heading: "2. Einen Rahmen statt eines starren Plans",
        paragraphs: [
          "Starre Speisepläne scheitern oft am Alltag. Ein Rahmen aus Kalorienziel, Proteinmenge und einigen Grundregeln ist flexibler. Den Bedarf kannst du mit dem [Kalorienrechner](/rechner/kalorienbedarf) schätzen und mit dem Ratgeber [Makros berechnen](/ratgeber/makros-berechnen) aufteilen. Beispieltage und Rezepte helfen beim Umsetzen.",
        ],
      },
      {
        heading: "3. Protokoll mit wenig Aufwand",
        paragraphs: [
          "Je einfacher das Eintragen, desto länger bleiben Kunden dabei. Ein Ernährungstagebuch mit Lebensmitteldatenbank, Barcode-Scanner und häufig gegessenen Lebensmitteln spart Zeit. Für manche Kunden reichen Fotos der Mahlzeiten, die du kommentierst, statt Gramm genau zu zählen.",
        ],
      },
      {
        heading: "4. Feedback, das ankommt",
        paragraphs: [
          "Schau auf Wochenmuster statt auf einzelne Tage. Gib pro Woche ein oder zwei konkrete Hinweise, zum Beispiel mehr Protein am Frühstück oder ein Plan für den Feierabendhunger. Zu viele Änderungen auf einmal überfordern.",
        ],
      },
      {
        heading: "5. Fachliche Grenzen kennen",
        paragraphs: [
          "Ernährungscoaching für gesunde Menschen ist etwas anderes als Ernährungstherapie. Bei Erkrankungen wie Diabetes, Nierenerkrankungen oder bei Verdacht auf eine Essstörung gehört die Betreuung in die Hände von Ärztinnen, Ärzten und qualifizierten Ernährungsfachkräften. Stelle keine Diagnosen und verweise in solchen Fällen weiter.",
          "Gesundheitsdaten deiner Kunden sind besonders geschützt. Mehr dazu liest du im Ratgeber [Datenschutz im Fitness-Coaching](/ratgeber/datenschutz-im-fitness-coaching).",
        ],
      },
    ],
    faq: [
      { q: "Muss ich ausgebildete Ernährungsberaterin oder ausgebildeter Ernährungsberater sein?", a: "Der Begriff ist in Deutschland nicht geschützt. Eine fundierte Ausbildung ist trotzdem wichtig, für deine Kunden und für deine Glaubwürdigkeit." },
      { q: "Sollen meine Kunden jeden Tag alles eintragen?", a: "Am Anfang hilft ein vollständiges Protokoll. Später reicht oft ein vereinfachtes Protokoll mit Fokus auf Protein und Mahlzeitenfotos." },
      { q: "Wie gehe ich mit Wochenenden um?", a: "Plane sie mit ein, statt sie zu verbieten. Ein flexibler Rahmen über die ganze Woche hält länger als strenge Werktage und unkontrollierte Wochenenden." },
    ],
  },

  "abnehmen-ohne-muskelverlust": {
    title: "Abnehmen ohne Muskelverlust: Defizit, Protein und Krafttraining richtig kombinieren",
    metaTitle: "Abnehmen ohne Muskelverlust: so klappt es",
    description: "Abnehmen ohne Muskelverlust: das passende Kaloriendefizit, genug Protein, Krafttraining und Schlaf. Verständlich erklärt mit praktischen Tipps.",
    intro: "Beim Abnehmen soll Fett verschwinden, nicht Muskulatur. Muskeln machen dich stärker, verbessern deine Figur und helfen, das neue Gewicht zu halten. Mit vier Stellschrauben schützt du sie: einem moderaten Defizit, ausreichend Protein, Krafttraining und genug Schlaf.",
    sections: [
      {
        heading: "1. Ein moderates Kaloriendefizit",
        paragraphs: [
          "Je größer das Defizit, desto höher das Risiko, Muskulatur zu verlieren und das Gewicht nicht halten zu können. Ein guter Richtwert ist ein Gewichtsverlust von etwa 0,5 bis 1 Prozent des Körpergewichts pro Woche. Dein Kalorienziel berechnest du mit dem [Kalorienrechner](/rechner/kalorienbedarf).",
        ],
      },
      {
        heading: "2. Genug Protein",
        paragraphs: [
          "Protein liefert die Bausteine für deine Muskulatur und macht satt. Im Defizit ist eine Menge im oberen Bereich der Empfehlungen sinnvoll, für viele Menschen etwa 1,6 bis 2,2 g pro Kilogramm Körpergewicht. Verteile es auf drei bis fünf Mahlzeiten. Wie du die übrigen Makros festlegst, erklärt der Ratgeber [Makros berechnen](/ratgeber/makros-berechnen).",
          "Bei Nierenerkrankungen oder anderen gesundheitlichen Einschränkungen sprich die Proteinmenge vorher mit deiner Ärztin oder deinem Arzt ab.",
        ],
      },
      {
        heading: "3. Krafttraining beibehalten",
        paragraphs: [
          "Krafttraining ist das wichtigste Signal an deinen Körper, die Muskulatur zu behalten. Trainiere jede Muskelgruppe mindestens zweimal pro Woche und versuche, die Gewichte zu halten. Ausdauertraining ist eine gute Ergänzung, ersetzt das Krafttraining aber nicht. Wie ein Plan aufgebaut ist, zeigt der Ratgeber [Trainingsplan erstellen](/ratgeber/trainingsplan-erstellen).",
        ],
      },
      {
        heading: "4. Schlaf und Alltag",
        paragraphs: [
          "Wenig Schlaf erschwert die Erholung und steigert bei vielen den Hunger. Für Erwachsene werden mindestens sieben Stunden Schlaf pro Nacht empfohlen. Auch Alltagsbewegung wie Gehen zählt: Sie sinkt beim Abnehmen oft unbemerkt und verkleinert das Defizit.",
        ],
      },
      {
        heading: "5. Fortschritt richtig deuten",
        paragraphs: [
          "Das Gewicht schwankt von Tag zu Tag durch Wasser und Mageninhalt. Schau deshalb auf den Wochenschnitt und ergänze ihn um Taillenumfang, Fotos und deine Kraftwerte. Bleiben die Kraftwerte stabil, während das Gewicht sinkt, ist das ein gutes Zeichen. Mehr dazu im Ratgeber [Fortschritt richtig messen](/ratgeber/fortschritt-messen).",
        ],
      },
    ],
    faq: [
      { q: "Kann man gleichzeitig Fett abbauen und Muskeln aufbauen?", a: "Ja, vor allem Einsteiger, Wiedereinsteiger und Menschen mit höherem Körperfettanteil. Mit mehr Trainingserfahrung wird das schwieriger." },
      { q: "Sollte ich beim Abnehmen weniger trainieren?", a: "Das Volumen kann etwas sinken, die Intensität sollte bleiben. Wer die Gewichte hält, gibt dem Körper einen Grund, die Muskulatur zu behalten." },
      { q: "Was tun, wenn das Gewicht stagniert?", a: "Prüfe zuerst zwei bis drei Wochen lang den Wochenschnitt und die Einträge. Bleibt der Trend flach, senke die Kalorien leicht oder erhöhe die Alltagsbewegung." },
    ],
  },

  "muskelaufbau-anfaenger": {
    title: "Muskelaufbau für Anfänger: die ersten 12 Wochen richtig planen",
    metaTitle: "Muskelaufbau für Anfänger: die ersten 12 Wochen",
    description: "Muskelaufbau für Anfänger: Trainingsplan, Technik, Steigerung, Ernährung und Erholung für die ersten 12 Wochen im Kraftsport, einfach erklärt.",
    intro: "Die ersten Monate im Krafttraining sind die Zeit, in der du am schnellsten Fortschritte machst. Dafür brauchst du keinen komplizierten Plan, sondern wenige Grundübungen, saubere Technik und eine stetige Steigerung. Dieser Ratgeber zeigt dir, wie du die ersten zwölf Wochen aufbaust.",
    sections: [
      {
        heading: "Wochen 1 bis 4: Technik und Routine",
        paragraphs: [
          "Starte mit zwei bis drei Ganzkörpereinheiten pro Woche. Lerne die Bewegungen mit leichten Gewichten, bis sie sich sicher anfühlen. Lass dir die Technik am besten von einer Trainerin oder einem Trainer zeigen oder filme dich zur Kontrolle.",
        ],
        list: [
          "Beine: Kniebeuge oder Beinpresse",
          "Hüfte: Rumänisches Kreuzheben oder Hip Thrust",
          "Drücken: Bankdrücken, Liegestütze oder Brustpresse",
          "Ziehen: Rudern und Latzug",
          "Rumpf: Plank oder Dead Bug",
        ],
      },
      {
        heading: "Wochen 5 bis 8: kontinuierlich steigern",
        paragraphs: [
          "Jetzt geht es um Progression. Arbeite in einem Wiederholungsbereich, zum Beispiel 8 bis 12. Schaffst du in allen Sätzen 12 saubere Wiederholungen, erhöhst du beim nächsten Mal das Gewicht. Notiere jede Einheit, damit du weißt, was du letztes Mal geschafft hast.",
        ],
      },
      {
        heading: "Wochen 9 bis 12: Volumen anpassen",
        paragraphs: [
          "Wenn das Training zur Routine geworden ist, kannst du einen Satz pro Übung ergänzen oder auf vier Einheiten pro Woche wechseln, zum Beispiel Oberkörper und Unterkörper im Wechsel. Wie ein solcher Plan aussieht, erklärt der Ratgeber [Trainingsplan erstellen](/ratgeber/trainingsplan-erstellen).",
        ],
      },
      {
        heading: "Ernährung für den Muskelaufbau",
        paragraphs: [
          "Muskeln brauchen Baumaterial und Energie. Ein leichter Kalorienüberschuss und ausreichend Protein, etwa 1,6 g pro Kilogramm Körpergewicht oder etwas mehr, unterstützen den Aufbau. Deinen Bedarf berechnest du mit dem [Kalorienrechner](/rechner/kalorienbedarf) und dem [Makrorechner](/rechner/makros).",
        ],
      },
      {
        heading: "Erholung und typische Fehler",
        paragraphs: [
          "Muskeln wachsen in der Erholung. Plane mindestens einen Ruhetag zwischen zwei Ganzkörpereinheiten ein und schlafe ausreichend. Diese Fehler bremsen Anfänger am häufigsten:",
        ],
        list: [
          "Zu oft den Plan wechseln, statt eine Übung über Wochen zu steigern",
          "Zu schwere Gewichte auf Kosten der Technik",
          "Unregelmäßiges Training",
          "Zu wenig Protein und Schlaf",
        ],
      },
    ],
    faq: [
      { q: "Wie schnell sieht man als Anfänger Ergebnisse?", a: "Kraft steigt oft schon in den ersten Wochen, sichtbare Veränderungen brauchen meist einige Monate. Fotos und Maße zeigen Fortschritte früher als der Spiegel." },
      { q: "Brauche ich Nahrungsergänzungsmittel?", a: "Nicht zwingend. Eine ausgewogene Ernährung mit genug Protein ist die Grundlage. Proteinpulver kann helfen, die Menge zu erreichen." },
      { q: "Kann ich auch zu Hause Muskeln aufbauen?", a: "Ja. Mit Kurzhanteln, Widerstandsbändern oder dem eigenen Körpergewicht funktioniert das gut, solange du die Übungen schrittweise schwerer machst." },
    ],
  },

  "fortschritt-messen": {
    title: "Fortschritt richtig messen: Gewicht, Umfänge, Fotos und Kraft",
    metaTitle: "Fortschritt messen: Gewicht, Umfänge, Fotos",
    description: "So misst du Fortschritt im Training richtig: Gewicht im Wochenschnitt, Umfänge, Fortschrittsfotos, Körperfett und Kraftwerte im Überblick.",
    intro: "Die Waage allein zeigt nur einen Teil der Wahrheit. Wer Muskeln aufbaut und gleichzeitig Fett verliert, sieht manchmal wochenlang keine Veränderung auf der Waage und macht trotzdem Fortschritte. Mit diesen fünf Messgrößen erkennst du, was wirklich passiert.",
    sections: [
      {
        heading: "1. Gewicht im Wochenschnitt",
        paragraphs: [
          "Wiege dich mehrmals pro Woche unter gleichen Bedingungen, am besten morgens nach dem Toilettengang und vor dem Frühstück. Vergleiche nicht einzelne Tage, sondern den Durchschnitt der Woche. Schwankungen von ein bis zwei Kilogramm durch Wasser, Salz und Mageninhalt sind normal.",
        ],
      },
      {
        heading: "2. Umfänge",
        paragraphs: [
          "Miss Taille, Hüfte, Brust, Oberarm und Oberschenkel alle zwei bis vier Wochen mit einem Maßband, immer an derselben Stelle und zur selben Tageszeit. Ein sinkender Taillenumfang ist eines der zuverlässigsten Zeichen für Fettabbau.",
        ],
      },
      {
        heading: "3. Fortschrittsfotos",
        paragraphs: [
          "Fotos zeigen Veränderungen, die Zahlen übersehen. Mach sie alle zwei bis vier Wochen von vorn, seitlich und von hinten, mit gleichem Licht, gleichem Abstand und gleicher Kleidung. Eine App, die Fotos privat speichert und nebeneinander vergleicht, macht das einfach.",
        ],
      },
      {
        heading: "4. Körperfettanteil",
        paragraphs: [
          "Den Körperfettanteil kannst du mit einem Maßband nach der Navy-Methode schätzen, zum Beispiel mit unserem [Körperfettrechner](/rechner/koerperfett). Körperfettwaagen schwanken stark je nach Wasserhaushalt. Jede Methode ist eine Schätzung, wichtig ist der Verlauf mit derselben Methode.",
        ],
      },
      {
        heading: "5. Kraft und Leistung",
        paragraphs: [
          "Steigen deine Gewichte oder Wiederholungen, baust du Kraft und meist auch Muskulatur auf. Halte deine Trainings fest, damit du Bestleistungen erkennst. Auch Ausdauerwerte, Energie im Alltag und Schlafqualität gehören zum Fortschritt.",
          "Als Coach siehst du alle Werte deiner Kunden in einem Verlauf, wenn sie über Check-ins erfasst werden. Wie du Check-ins aufbaust, liest du im Ratgeber [Check-ins im Online-Coaching](/ratgeber/check-ins-im-online-coaching).",
        ],
      },
    ],
    faq: [
      { q: "Wie oft sollte ich mich wiegen?", a: "Täglich oder mehrmals pro Woche, wenn dich die Zahl nicht belastet, und dann den Wochenschnitt betrachten. Wem das Wiegen nicht guttut, misst lieber seltener und nutzt Umfänge und Fotos." },
      { q: "Warum nehme ich trotz Training nicht ab?", a: "Häufige Gründe sind ein zu kleines Defizit, unterschätzte Portionen oder Wassereinlagerungen nach neuem Training. Prüfe den Verlauf über mindestens zwei bis drei Wochen." },
      { q: "Welche Messgröße ist die wichtigste?", a: "Keine allein. Die Kombination aus Gewichtstrend, Taillenumfang, Fotos und Kraftwerten gibt das zuverlässigste Bild." },
    ],
  },

  "kunden-motivieren-online-coaching": {
    title: "Kunden im Online-Coaching motiviert halten: 7 Strategien gegen Abbrüche",
    metaTitle: "Kunden im Online-Coaching motivieren: 7 Tipps",
    description: "So hältst du Kunden im Online-Coaching motiviert: klare Ziele, kleine Erfolge, schnelle Antworten, Gewohnheiten und frühes Erkennen von Abbrüchen.",
    intro: "Die meisten Kunden hören nicht wegen eines schlechten Plans auf, sondern weil der Alltag dazwischenkommt und der Kontakt einschläft. Motivation lässt sich nicht verordnen, aber du kannst Bedingungen schaffen, unter denen Kunden dranbleiben. Diese sieben Strategien helfen dabei.",
    sections: [
      {
        heading: "1. Ziele in Etappen teilen",
        paragraphs: [
          "Ein großes Ziel wie zehn Kilogramm weniger ist weit weg. Teile es in Etappen von vier bis sechs Wochen mit eigenen, messbaren Zwischenzielen. Jede erreichte Etappe ist ein Erfolg, den du gemeinsam mit dem Kunden feierst.",
        ],
      },
      {
        heading: "2. Fortschritt sichtbar machen",
        paragraphs: [
          "Kunden sehen ihren eigenen Fortschritt oft nicht. Zeige ihnen Verläufe, Fotovergleiche und neue Bestleistungen, besonders in Phasen, in denen die Waage stillsteht. Wie du Fortschritt vollständig erfasst, steht im Ratgeber [Fortschritt richtig messen](/ratgeber/fortschritt-messen).",
        ],
      },
      {
        heading: "3. Schnell und persönlich antworten",
        paragraphs: [
          "Lege feste Antwortzeiten fest und halte sie ein. Eine kurze, persönliche Antwort am selben Tag wirkt stärker als eine lange Nachricht drei Tage später. Sprachnachrichten können Nähe schaffen, wo Text unpersönlich wirkt.",
        ],
      },
      {
        heading: "4. Gewohnheiten statt Willenskraft",
        paragraphs: [
          "Willenskraft schwankt, Gewohnheiten tragen. Vereinbare mit deinen Kunden wenige, einfache Gewohnheiten, etwa tägliche Schritte oder Protein zum Frühstück, und lass sie abhaken. Mehr dazu im Ratgeber [Gewohnheiten aufbauen](/ratgeber/gewohnheiten-aufbauen).",
        ],
      },
      {
        heading: "5. Warnsignale früh erkennen",
        paragraphs: [
          "Abbrüche kündigen sich an. Achte auf diese Zeichen und melde dich, bevor der Kunde sich zurückzieht:",
        ],
        list: [
          "Check-ins kommen später, kürzer oder gar nicht",
          "Trainings werden seltener eingetragen",
          "Antworten werden knapper",
          "Der Kunde öffnet die App kaum noch",
        ],
      },
      {
        heading: "6. Gemeinschaft nutzen",
        paragraphs: [
          "Challenges und eine Community-Gruppe verbinden Kunden untereinander. Wer sieht, dass andere ähnliche Hürden haben, gibt seltener auf. Achte darauf, dass niemand gezwungen wird, persönliche Daten öffentlich zu teilen.",
        ],
      },
      {
        heading: "7. Das Ende der Laufzeit planen",
        paragraphs: [
          "Sprich rechtzeitig vor dem Laufzeitende über die nächste Etappe: Was wurde erreicht, was ist das nächste Ziel? Kunden verlängern eher, wenn sie einen klaren Plan für die Zeit danach sehen.",
        ],
      },
    ],
    faq: [
      { q: "Wie oft sollte ich mich bei Kunden melden?", a: "Mindestens einmal pro Woche über den Check-in. Zusätzliche kurze Nachrichten bei Erfolgen oder nach schwierigen Wochen stärken die Bindung." },
      { q: "Was tun, wenn ein Kunde gar nicht mehr reagiert?", a: "Melde dich freundlich und ohne Vorwurf, frage nach dem Grund und biete eine Pause oder ein angepasstes Programm an." },
      { q: "Helfen Belohnungen und Abzeichen?", a: "Sie können kleine Erfolge sichtbar machen. Wichtiger bleiben echte Fortschritte und der persönliche Kontakt zu dir." },
    ],
  },

  "datenschutz-im-fitness-coaching": {
    title: "Datenschutz im Fitness-Coaching: DSGVO-Checkliste für Coaches",
    metaTitle: "Datenschutz im Fitness-Coaching: DSGVO-Checkliste",
    description: "DSGVO im Fitness- und Ernährungscoaching: Gesundheitsdaten, Einwilligung, Auftragsverarbeitung, sichere Kommunikation und Löschfristen im Überblick.",
    intro: "Als Coach verarbeitest du sensible Daten: Gewicht, Fotos, Verletzungen, Ernährung, Schlaf. Diese Gesundheitsdaten sind nach der DSGVO besonders geschützt. Diese Checkliste gibt dir einen Überblick über die wichtigsten Punkte. Sie ersetzt keine Rechtsberatung: Lass deine Unterlagen von einer Fachperson prüfen.",
    sections: [
      {
        heading: "1. Welche Daten sind Gesundheitsdaten?",
        paragraphs: [
          "Gesundheitsdaten sind alle Angaben, aus denen sich etwas über die körperliche oder geistige Gesundheit eines Menschen ableiten lässt. Im Coaching sind das zum Beispiel Gewicht, Körperfett, Fortschrittsfotos, Verletzungen, Erkrankungen, Medikamente, Zyklus oder Schlaf. Für sie gelten nach Art. 9 DSGVO strengere Regeln.",
        ],
      },
      {
        heading: "2. Ausdrückliche Einwilligung einholen",
        paragraphs: [
          "Für Gesundheitsdaten brauchst du in der Regel eine ausdrückliche Einwilligung deiner Kunden. Sie muss freiwillig sein, sich auf einen klaren Zweck beziehen und jederzeit widerrufen werden können. Dokumentiere, wann und wofür die Einwilligung erteilt wurde.",
        ],
      },
      {
        heading: "3. Informieren und dokumentieren",
        paragraphs: [
          "Deine Kunden müssen wissen, welche Daten du wofür verarbeitest, wer sie erhält und wie lange du sie speicherst. Dafür brauchst du eine Datenschutzerklärung. Halte außerdem in einem Verzeichnis fest, welche Verarbeitungen es in deinem Coaching gibt.",
        ],
      },
      {
        heading: "4. Dienstleister mit Vertrag",
        paragraphs: [
          "Nutzt du eine Coaching-Software, einen E-Mail-Dienst oder einen Cloud-Speicher, verarbeiten diese Anbieter Daten in deinem Auftrag. Dafür brauchst du einen Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO. Achte auf Speicherorte in der EU und darauf, dass der Anbieter die Daten nur für dich verarbeitet.",
        ],
      },
      {
        heading: "5. Sichere Kommunikation",
        paragraphs: [
          "Private Messenger, offene Gruppen und geteilte Tabellen sind für Gesundheitsdaten ungeeignet. Nutze eine Lösung, in der nur berechtigte Personen Zugriff haben, Fotos privat gespeichert werden und Benachrichtigungen keine Inhalte zeigen. Worauf du bei der Auswahl achtest, steht im Ratgeber [Fitness-Coaching-Plattform](/ratgeber/fitness-coaching-plattform).",
        ],
      },
      {
        heading: "6. Rechte der Kunden und Löschung",
        paragraphs: [
          "Kunden haben das Recht auf Auskunft, Berichtigung, Löschung und Datenübertragung. Du solltest ihre Daten auf Anfrage exportieren und löschen können. Lösche Daten, sobald du sie nicht mehr brauchst. Ausnahmen gelten für Unterlagen mit gesetzlicher Aufbewahrungspflicht, etwa Rechnungen.",
        ],
      },
      {
        heading: "7. Wenn etwas passiert",
        paragraphs: [
          "Gehen Daten verloren oder gelangen sie an Unbefugte, musst du das in vielen Fällen innerhalb von 72 Stunden der zuständigen Aufsichtsbehörde melden. Bei hohem Risiko sind auch die betroffenen Kunden zu informieren. Lege vorher fest, wer was tut.",
        ],
      },
    ],
    faq: [
      { q: "Darf ich Fortschrittsfotos meiner Kunden auf Instagram zeigen?", a: "Nur mit einer gesonderten, ausdrücklichen und schriftlichen Einwilligung für genau diesen Zweck. Der Kunde kann sie jederzeit widerrufen." },
      { q: "Brauche ich einen Datenschutzbeauftragten?", a: "Das hängt unter anderem von der Größe deines Teams und der Art der Verarbeitung ab. Lass das im Einzelfall von einer Fachperson prüfen." },
      { q: "Ist WhatsApp für die Kommunikation mit Kunden erlaubt?", a: "Für Gesundheitsdaten ist es aus Datenschutzsicht problematisch, unter anderem wegen der Weitergabe von Metadaten. Eine Coaching-App mit eigenem Chat ist die sicherere Lösung." },
    ],
  },

  "gewohnheiten-aufbauen": {
    title: "Gewohnheiten aufbauen: so werden Training und Ernährung zur Routine",
    metaTitle: "Gewohnheiten aufbauen: Training zur Routine machen",
    description: "Gewohnheiten aufbauen für Training und Ernährung: klein anfangen, feste Auslöser, Wenn-dann-Pläne, Gewohnheitsketten und realistische Erwartungen.",
    intro: "Erfolg im Training und bei der Ernährung entsteht nicht durch eine perfekte Woche, sondern durch viele gewöhnliche Wochen. Gewohnheiten machen den Unterschied: Was zur Routine geworden ist, kostet kaum noch Überwindung. Hier erfährst du, wie du neue Gewohnheiten aufbaust und wie lange das dauert.",
    sections: [
      {
        heading: "1. Klein anfangen",
        paragraphs: [
          "Die häufigste Falle ist, zu viel auf einmal zu wollen. Starte mit einer oder zwei Gewohnheiten, die so klein sind, dass sie auch an schlechten Tagen klappen: zehn Minuten Spaziergang, ein Glas Wasser zum Frühstück, zwei Trainings pro Woche. Steigern kannst du später.",
        ],
      },
      {
        heading: "2. Feste Auslöser nutzen",
        paragraphs: [
          "Gewohnheiten entstehen, wenn ein bestimmter Moment immer dieselbe Handlung auslöst. Verknüpfe die neue Gewohnheit mit einer bestehenden: nach dem Zähneputzen dehnen, nach der Arbeit direkt ins Studio, beim Kaffee das Mittagessen planen.",
        ],
      },
      {
        heading: "3. Wenn-dann-Pläne schmieden",
        paragraphs: [
          "Formuliere konkrete Pläne nach dem Muster „Wenn Situation X eintritt, dann mache ich Y“. Zum Beispiel: „Wenn es nach 19 Uhr wird und ich das Training noch nicht gemacht habe, dann mache ich 20 Minuten zu Hause.“ Solche Pläne helfen, Ausreden vorwegzunehmen.",
        ],
      },
      {
        heading: "4. Abhaken und dranbleiben",
        paragraphs: [
          "Eine sichtbare Strichliste oder ein Häkchen in einer App macht Fortschritt greifbar. Fällt ein Tag aus, ist das kein Problem. Wichtig ist, nicht zwei Tage hintereinander auszusetzen. Eine Untersuchung zur Gewohnheitsbildung fand im Schnitt rund 66 Tage, bis ein Verhalten automatisch ablief, mit großen Unterschieden von Mensch zu Mensch.",
        ],
      },
      {
        heading: "5. Die Umgebung gestalten",
        paragraphs: [
          "Mach die gewünschte Gewohnheit leicht und die unerwünschte schwer. Lege die Trainingstasche abends bereit, stelle Obst sichtbar hin und Süßes außer Sichtweite. Kleine Änderungen in der Umgebung wirken oft stärker als gute Vorsätze.",
          "Als Coach kannst du deinen Kunden Gewohnheiten zuweisen und sehen, wie regelmäßig sie abgehakt werden. Das ist oft aussagekräftiger als einzelne Messwerte. Wie du Kunden dabei begleitest, steht im Ratgeber [Kunden im Online-Coaching motivieren](/ratgeber/kunden-motivieren-online-coaching).",
        ],
      },
    ],
    faq: [
      { q: "Wie viele Gewohnheiten sollte ich gleichzeitig aufbauen?", a: "Eine bis zwei. Sitzen sie, kommt die nächste dazu. Mehr gleichzeitig führt oft dazu, dass keine richtig hält." },
      { q: "Was mache ich nach einem Rückfall?", a: "Einfach am nächsten Tag weitermachen, ohne Schuldgefühle. Ein einzelner Ausfall macht eine Gewohnheit nicht kaputt." },
      { q: "Welche Gewohnheiten bringen für die Fitness am meisten?", a: "Für die meisten Menschen: regelmäßiges Krafttraining, genug Protein, täglich Bewegung im Alltag und ausreichend Schlaf." },
    ],
  },
};
