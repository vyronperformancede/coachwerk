/** Hilfsfunktionen für Verträge (ohne Server-Abhängigkeiten, unit-getestet). */

export const CONTRACT_PLACEHOLDERS = [
  "kunde", "kunde_vorname", "organisation", "anbieter_adresse", "coach", "paket", "leistungen", "preis", "zahlungsweise",
  "start", "ende", "mindestlaufzeit_ende", "kuendigungsfrist", "testphase", "verlaengerung", "individuelle_vereinbarungen", "datum",
] as const;
export type ContractVars = Partial<Record<(typeof CONTRACT_PLACEHOLDERS)[number], string>>;

/** Ersetzt bekannte Platzhalter {name}; unbekannte bleiben sichtbar stehen, damit sie auffallen. */
export function renderContract(template: string, vars: ContractVars): string {
  return template.replace(/\{([a-z_]+)\}/g, (match, key: string) => {
    const v = (vars as Record<string, string | undefined>)[key];
    return v === undefined ? match : v;
  });
}

/** Datum (YYYY-MM-DD) plus Monate; Monatsende wird wie in PostgreSQL begrenzt (31.01. + 1 Monat = 28./29.02.). */
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** Laufzeitende aus Start und Laufzeit (exklusiv des Starttags: 01.01. + 3 Monate → 31.03.). */
export function termEnd(start: string, months: number | null | undefined): string | null {
  if (!months) return null;
  const end = new Date(`${addMonthsIso(start, months)}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}
