/** Steuer-Export als CSV für den Steuerberater (Semikolon, deutsches Zahlenformat, UTF-8 mit BOM für Excel). */
export interface TaxRow {
  paidAt: string;
  number: string | null;
  stripeId: string;
  customer: string;
  kind: string;
  amountCents: number;
  currency: string;
  periodStart: string | null;
  periodEnd: string | null;
}

const cell = (v: string) => {
  // Formel-Injektion in Tabellenprogrammen verhindern und Trennzeichen escapen
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const euro = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");
const date = (iso: string | null) => {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
};

export function taxCsv(rows: TaxRow[], headers: string[], kindLabel: (kind: string) => string, totalLabel: string): string {
  const lines = [headers.map(cell).join(";")];
  for (const r of rows) {
    lines.push([date(r.paidAt), r.number ?? "", r.stripeId, r.customer, kindLabel(r.kind), euro(r.amountCents), r.currency, date(r.periodStart), date(r.periodEnd)].map((v) => cell(String(v))).join(";"));
  }
  lines.push(["", "", "", totalLabel, "", euro(rows.reduce((s, r) => s + r.amountCents, 0)), rows[0]?.currency ?? "EUR", "", ""].map(cell).join(";"));
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/** Gültiger Zeitraum: YYYY-MM oder YYYY (nicht in der Zukunft). */
export function parseTaxPeriod(v: string | null | undefined, now: Date): string | null {
  if (!v) return null;
  const m = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/.exec(v);
  if (!m) return null;
  const year = Number(m[1]);
  if (year < 2024 || year > now.getUTCFullYear()) return null;
  return v;
}

/** Die letzten n Monate (neuester zuerst) als YYYY-MM, Berliner Zeit. */
export function recentMonths(now: Date, n: number): string[] {
  const [y, m] = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }).split("-").map(Number);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return out;
}
