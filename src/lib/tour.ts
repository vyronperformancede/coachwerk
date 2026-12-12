/** Einführungstouren: Coach-Portal, Kunden-App mit Coach, persönlicher Bereich (Selbst-Tracker). */
export const TOUR_KINDS = ["coach", "client", "self"] as const;
export type TourKind = (typeof TOUR_KINDS)[number];

/** Schritte je Tour; `target` verweist auf ein Element mit passendem data-tour-Attribut (fehlt es, wird der Schritt übersprungen). */
export const TOUR_STEPS: Record<TourKind, { key: string; target?: string }[]> = {
  coach: [
    { key: "welcome" },
    { key: "nav", target: "nav" },
    { key: "search", target: "search" },
    { key: "notifications", target: "notifications" },
    { key: "help", target: "help" },
    { key: "checklist", target: "checklist" },
    { key: "done" },
  ],
  client: [
    { key: "welcome" },
    { key: "quick", target: "quick" },
    { key: "nav", target: "nav" },
    { key: "search", target: "search" },
    { key: "notifications", target: "notifications" },
    { key: "help", target: "help" },
    { key: "done" },
  ],
  self: [
    { key: "welcome" },
    { key: "quick", target: "quick" },
    { key: "nav", target: "nav" },
    { key: "checklist", target: "checklist" },
    { key: "help", target: "help" },
    { key: "done" },
  ],
};
