import { cache } from "react";

/** Zeitpunkt der aktuellen Anfrage (pro Request stabil, für Server Components). */
export const requestTime = cache(() => Date.now());
