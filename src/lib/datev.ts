/**
 * DATEV-Format (Buchungsstapel, „EXTF“ Version 700, Formatversion 13) für den Import in DATEV Rechnungswesen bzw.
 * DATEV Unternehmen online. Reine Funktionen ohne Datenbankzugriff (unit-getestet).
 *
 * Aufbau: Zeile 1 Kopfzeile (31 Felder), Zeile 2 Spaltenüberschriften (125 Felder), danach je Buchung eine Zeile.
 * Trennzeichen Semikolon, Dezimalkomma, Texte in Anführungszeichen, Zeilenende CRLF, Zeichensatz Windows-1252 (ANSI).
 * Kontierung (Kontenrahmen, Erlös-/Debitoren-/Geldkonten) ist eine Vorbelegung – maßgeblich ist die Steuerberatung.
 */

export type DatevChart = "SKR03" | "SKR04";
export type TaxMode = "standard" | "small_business" | "none";

export const DATEV_COLUMNS = [
  "Umsatz (ohne Soll/Haben-Kz)", "Soll/Haben-Kennzeichen", "WKZ Umsatz", "Kurs", "Basisumsatz", "WKZ Basisumsatz", "Konto",
  "Gegenkonto (ohne BU-Schlüssel)", "BU-Schlüssel", "Belegdatum", "Belegfeld 1", "Belegfeld 2", "Skonto", "Buchungstext",
  "Postensperre", "Diverse Adressnummer", "Geschäftspartnerbank", "Sachverhalt", "Zinssperre", "Beleglink", "Beleginfo – Art 1",
  "Beleginfo – Inhalt 1", "Beleginfo – Art 2", "Beleginfo – Inhalt 2", "Beleginfo – Art 3", "Beleginfo – Inhalt 3",
  "Beleginfo – Art 4", "Beleginfo – Inhalt 4", "Beleginfo – Art 5", "Beleginfo – Inhalt 5", "Beleginfo – Art 6",
  "Beleginfo – Inhalt 6", "Beleginfo – Art 7", "Beleginfo – Inhalt 7", "Beleginfo – Art 8", "Beleginfo – Inhalt 8",
  "KOST1 – Kostenstelle", "KOST2 – Kostenstelle", "Kost Menge", "EU-Land u. USt-IdNr.", "EU-Steuersatz", "Abw. Versteuerungsart",
  "Sachverhalt L+L", "Funktionsergänzung L+L", "BU 49 Hauptfunktionstyp", "BU 49 Hauptfunktionsnummer", "BU 49 Funktionsergänzung",
  "Zusatzinformation – Art 1", "Zusatzinformation – Inhalt 1", "Zusatzinformation – Art 2", "Zusatzinformation – Inhalt 2",
  "Zusatzinformation – Art 3", "Zusatzinformation – Inhalt 3", "Zusatzinformation – Art 4", "Zusatzinformation – Inhalt 4",
  "Zusatzinformation – Art 5", "Zusatzinformation – Inhalt 5", "Zusatzinformation – Art 6", "Zusatzinformation – Inhalt 6",
  "Zusatzinformation – Art 7", "Zusatzinformation – Inhalt 7", "Zusatzinformation – Art 8", "Zusatzinformation – Inhalt 8",
  "Zusatzinformation – Art 9", "Zusatzinformation – Inhalt 9", "Zusatzinformation – Art 10", "Zusatzinformation – Inhalt 10",
  "Zusatzinformation – Art 11", "Zusatzinformation – Inhalt 11", "Zusatzinformation – Art 12", "Zusatzinformation – Inhalt 12",
  "Zusatzinformation – Art 13", "Zusatzinformation – Inhalt 13", "Zusatzinformation – Art 14", "Zusatzinformation – Inhalt 14",
  "Zusatzinformation – Art 15", "Zusatzinformation – Inhalt 15", "Zusatzinformation – Art 16", "Zusatzinformation – Inhalt 16",
  "Zusatzinformation – Art 17", "Zusatzinformation – Inhalt 17", "Zusatzinformation – Art 18", "Zusatzinformation – Inhalt 18",
  "Zusatzinformation – Art 19", "Zusatzinformation – Inhalt 19", "Zusatzinformation – Art 20", "Zusatzinformation – Inhalt 20",
  "Stück", "Gewicht", "Zahlweise", "Forderungsart", "Veranlagungsjahr", "Zugeordnete Fälligkeit", "Skontotyp", "Auftragsnummer",
  "Buchungstyp", "USt-Schlüssel (Anzahlungen)", "EU-Mitgliedstaat (Anzahlungen)", "Sachverhalt L+L (Anzahlungen)",
  "EU-Steuersatz (Anzahlungen)", "Erlöskonto (Anzahlungen)", "Herkunft-Kz", "Leerfeld", "KOST-Datum", "SEPA-Mandatsreferenz",
  "Skontosperre", "Gesellschaftername", "Beteiligtennummer", "Identifikationsnummer", "Zeichnernummer", "Postensperre bis",
  "Bezeichnung", "Kennzeichen", "Festschreibung", "Leistungsdatum", "Datum Zuord.", "Fälligkeit", "Generalumkehr", "Steuersatz",
  "Land", "Abrechnungsreferent", "BVV-Position", "EU-Mitgliedstaat u. UStID (Ursprung)", "EU-Steuersatz (Ursprung)",
  "Abw. Skontokonto",
] as const;

export interface DatevAccounts { revenue: number; debtor: number; bank: number; stripe: number }

/**
 * Vorbelegung der Konten nach Kontenrahmen und Steuermodus:
 * Erlöse 19 % (8400/4400) und 7 % (8300/4300) sind Automatikkonten (ohne BU-Schlüssel), Kleinunternehmer 8195/4185,
 * sonst Erlöse ohne Steuerautomatik 8200/4200; Sammeldebitor 10000 (bei 4-stelligen Sachkonten), Bank 1200/1800,
 * Geldtransit für Stripe-Auszahlungen 1360/1460.
 */
export function defaultAccounts(chart: DatevChart, taxMode: TaxMode, taxRateBps: number, accountLength = 4): DatevAccounts {
  const skr3 = chart === "SKR03";
  const revenue = taxMode === "small_business" ? (skr3 ? 8195 : 4185)
    : taxMode === "standard" && taxRateBps === 1900 ? (skr3 ? 8400 : 4400)
      : taxMode === "standard" && taxRateBps === 700 ? (skr3 ? 8300 : 4300)
        : (skr3 ? 8200 : 4200);
  return { revenue, debtor: 10 ** Math.min(8, Math.max(4, accountLength)), bank: skr3 ? 1200 : 1800, stripe: skr3 ? 1360 : 1460 };
}

export interface DatevPeriod { from: string; to: string; fiscalYearStart: string }

const pad = (n: number, l = 2) => String(n).padStart(l, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Zeitraum eines Monats („2026-11“) oder Wirtschaftsjahres („2026“, Beginn im Monat `startMonth`). */
export function datevPeriod(value: string, startMonth = 1): DatevPeriod | null {
  const sm = Math.min(12, Math.max(1, Math.trunc(startMonth)));
  const month = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  if (month) {
    const y = Number(month[1]);
    const m = Number(month[2]);
    const fyYear = m >= sm ? y : y - 1;
    return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(lastDay(y, m))}`, fiscalYearStart: `${fyYear}-${pad(sm)}-01` };
  }
  const year = /^(\d{4})$/.exec(value);
  if (year) {
    const y = Number(year[1]);
    const endY = sm === 1 ? y : y + 1;
    const endM = sm === 1 ? 12 : sm - 1;
    return { from: `${y}-${pad(sm)}-01`, to: `${endY}-${pad(endM)}-${pad(lastDay(endY, endM))}`, fiscalYearStart: `${y}-${pad(sm)}-01` };
  }
  return null;
}

export interface DatevBooking {
  amountCents: number;
  /** S = Soll, H = Haben – bezogen auf `account` */
  side: "S" | "H";
  currency: string;
  account: number;
  contraAccount: number;
  /** Belegdatum JJJJ-MM-TT */
  date: string;
  /** Belegfeld 1 (Rechnungsnummer, Schlüssel für offene Posten) */
  document: string;
  text: string;
  /** Generalumkehr (Storno) */
  reversal?: boolean;
}

export interface DatevHeader {
  consultantNumber: number;
  clientNumber: number;
  accountLength: number;
  period: DatevPeriod;
  label: string;
  exportedBy?: string;
  createdAt?: Date;
}

const money = (cents: number) => `${Math.trunc(Math.abs(cents) / 100)},${pad(Math.abs(cents) % 100)}`;
const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, "");
const ddmm = (iso: string) => `${iso.slice(8, 10)}${iso.slice(5, 7)}`;
/** Text in Anführungszeichen; Anführungszeichen verdoppelt, Zeilenumbrüche und Semikolons entfernt, Länge begrenzt. */
const text = (v: string, max: number) => `"${v.replace(/[\r\n\t;]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max).replace(/"/g, '""')}"`;
/** Belegfeld 1 erlaubt nur Buchstaben, Ziffern und $ & % * + - / (max. 36 Zeichen). */
export const datevDocument = (v: string) => v.replace(/[^a-zA-Z0-9$&%*+\-/]/g, "").slice(0, 36);

function timestamp(d: Date) {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}${pad(d.getUTCMilliseconds(), 3)}`;
}

/** Vollständige DATEV-Datei als Text (vor der Kodierung in Windows-1252). */
export function buildDatevCsv(header: DatevHeader, bookings: DatevBooking[]): string {
  const h = [
    '"EXTF"', "700", "21", '"Buchungsstapel"', "13", timestamp(header.createdAt ?? new Date()), "", '"RE"', text(header.exportedBy ?? "", 25), "",
    String(header.consultantNumber), String(header.clientNumber), ymd(header.period.fiscalYearStart), String(header.accountLength),
    ymd(header.period.from), ymd(header.period.to), text(header.label, 30), "", "1", "", "0", '"EUR"', "", "", "", "", "", "", "", "", "",
  ];
  const lines = [h.join(";"), DATEV_COLUMNS.join(";")];
  const width = DATEV_COLUMNS.length;
  const reversalIdx = DATEV_COLUMNS.indexOf("Generalumkehr");
  for (const b of bookings) {
    const row = new Array<string>(width).fill("");
    row[0] = money(b.amountCents);
    row[1] = `"${b.side}"`;
    row[2] = `"${b.currency.toUpperCase().slice(0, 3)}"`;
    row[6] = String(b.account);
    row[7] = String(b.contraAccount);
    row[9] = ddmm(b.date);
    row[10] = `"${datevDocument(b.document)}"`;
    row[13] = text(b.text, 60);
    if (b.reversal) row[reversalIdx] = '"1"';
    lines.push(row.join(";"));
  }
  return lines.join("\r\n") + "\r\n";
}

// Windows-1252: Zeichen 0x80–0x9F weichen von Latin-1 ab
const CP1252: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f,
};
const FALLBACK: Record<string, string> = { "ş": "s", "Ş": "S", "ğ": "g", "Ğ": "G", "ı": "i", "İ": "I", "ł": "l", "Ł": "L", "ő": "ö", "ű": "ü" };

/** Text → Windows-1252; nicht darstellbare Zeichen (z. B. türkisches ş, ğ, ı) werden umschrieben, sonst „?“. */
export function encodeCp1252(input: string): Uint8Array {
  const out: number[] = [];
  for (const ch of input.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) out.push(c);
    else if (CP1252[ch] !== undefined) out.push(CP1252[ch]);
    else {
      const f = FALLBACK[ch] ?? ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      for (const fc of f) {
        const code = fc.codePointAt(0)!;
        out.push(code < 0x100 ? code : 0x3f);
      }
    }
  }
  return Uint8Array.from(out);
}

export interface InvoiceForExport {
  number: string;
  /** Rechnungsdatum JJJJ-MM-TT (Zeitzone der Organisation) */
  issuedAt: string;
  recipient: string;
  description: string;
  grossCents: number;
  netCents: number;
  taxCents: number;
  taxRateBps: number;
  currency: string;
  status: string;
  /** Zahlungsdatum JJJJ-MM-TT */
  paidAt: string | null;
  method: string | null;
  refundedCents: number;
}

/** Storno- bzw. Korrekturbeleg (Stornorechnung oder Rechnungskorrektur bei Erstattung). */
export interface CorrectionForExport {
  number: string;
  /** Nummer der Originalrechnung (Belegfeld 1, damit der offene Posten ausgeglichen wird) */
  invoiceNumber: string;
  kind: "cancellation" | "refund";
  /** Belegdatum JJJJ-MM-TT (Zeitzone der Organisation) */
  issuedAt: string;
  recipient: string;
  description: string;
  /** positiver Bruttobetrag des Belegs */
  grossCents: number;
  netCents: number;
  taxCents: number;
  taxRateBps: number;
  currency: string;
  method: string | null;
}

/**
 * Buchungen aus Rechnungen (Debitor an Erlös), optional Zahlungseingängen (Geldkonto an Debitor) und aus
 * Storno-/Korrekturbelegen: Storno als Generalumkehr der Rechnung am Stornodatum, Erstattung als Erlösminderung
 * (Erlös an Debitor) und – mit Zahlungen – als Auszahlung (Debitor an Geldkonto).
 */
export function invoiceBookings(invoices: InvoiceForExport[], accounts: DatevAccounts, period: DatevPeriod, opts: { payments: boolean }, corrections: CorrectionForExport[] = []): DatevBooking[] {
  const inPeriod = (d: string | null) => Boolean(d && d >= period.from && d <= period.to);
  const out: DatevBooking[] = [];
  for (const inv of invoices) {
    const label = `${inv.recipient} ${inv.description}`.trim();
    if (inPeriod(inv.issuedAt)) {
      const base: DatevBooking = {
        amountCents: inv.grossCents, side: "S", currency: inv.currency, account: accounts.debtor, contraAccount: accounts.revenue,
        date: inv.issuedAt, document: inv.number, text: label,
      };
      out.push(base);
      // Stornierte Rechnung ohne Stornobeleg (vor Einführung der Belege): Generalumkehr im selben Zeitraum
      const hasCancellation = corrections.some((c) => c.kind === "cancellation" && c.invoiceNumber === inv.number);
      if (inv.status === "void" && !hasCancellation) out.push({ ...base, reversal: true, text: `Storno ${label}` });
    }
    if (opts.payments && inv.status !== "void" && inv.paidAt && inPeriod(inv.paidAt)) {
      out.push({
        amountCents: inv.grossCents, side: "S", currency: inv.currency, account: inv.method === "stripe" ? accounts.stripe : accounts.bank,
        contraAccount: accounts.debtor, date: inv.paidAt, document: inv.number, text: `Zahlung ${label}`,
      });
    }
  }
  for (const c of corrections) {
    if (!inPeriod(c.issuedAt)) continue;
    const label = `${c.number} ${c.recipient} ${c.description}`.trim();
    if (c.kind === "cancellation") {
      out.push({ amountCents: c.grossCents, side: "S", currency: c.currency, account: accounts.debtor, contraAccount: accounts.revenue,
        date: c.issuedAt, document: c.invoiceNumber, text: `Storno ${label}`, reversal: true });
    } else {
      out.push({ amountCents: c.grossCents, side: "H", currency: c.currency, account: accounts.debtor, contraAccount: accounts.revenue,
        date: c.issuedAt, document: c.invoiceNumber, text: `Erstattung ${label}` });
      if (opts.payments) {
        out.push({ amountCents: c.grossCents, side: "H", currency: c.currency, account: c.method === "stripe" ? accounts.stripe : accounts.bank,
          contraAccount: accounts.debtor, date: c.issuedAt, document: c.invoiceNumber, text: `Auszahlung ${label}` });
      }
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.document.localeCompare(b.document));
}
