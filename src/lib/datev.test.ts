import { describe, expect, it } from "vitest";
import { buildDatevCsv, datevDocument, datevPeriod, DATEV_COLUMNS, defaultAccounts, encodeCp1252, invoiceBookings, type CorrectionForExport, type InvoiceForExport } from "./datev";

const inv = (over: Partial<InvoiceForExport> = {}): InvoiceForExport => ({
  number: "RE-00012", issuedAt: "2026-11-03", recipient: "Mia Muster", description: "Online-Coaching November", grossCents: 14900,
  netCents: 12521, taxCents: 2379, taxRateBps: 1900, currency: "EUR", status: "paid", paidAt: "2026-11-05", method: "stripe", refundedCents: 0, ...over,
});

describe("DATEV-Export", () => {
  it("Zeiträume: Monat, Kalenderjahr und abweichendes Wirtschaftsjahr", () => {
    expect(datevPeriod("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28", fiscalYearStart: "2026-01-01" });
    expect(datevPeriod("2028-02")?.to).toBe("2028-02-29");
    expect(datevPeriod("2026")).toEqual({ from: "2026-01-01", to: "2026-12-31", fiscalYearStart: "2026-01-01" });
    expect(datevPeriod("2026", 7)).toEqual({ from: "2026-07-01", to: "2027-06-30", fiscalYearStart: "2026-07-01" });
    expect(datevPeriod("2026-03", 7)?.fiscalYearStart).toBe("2025-07-01");
    expect(datevPeriod("2026-13")).toBeNull();
    expect(datevPeriod("x")).toBeNull();
  });

  it("Kontenvorbelegung nach SKR und Steuermodus", () => {
    expect(defaultAccounts("SKR03", "standard", 1900)).toEqual({ revenue: 8400, debtor: 10000, bank: 1200, stripe: 1360 });
    expect(defaultAccounts("SKR04", "standard", 1900).revenue).toBe(4400);
    expect(defaultAccounts("SKR03", "standard", 700).revenue).toBe(8300);
    expect(defaultAccounts("SKR03", "small_business", 0).revenue).toBe(8195);
    expect(defaultAccounts("SKR04", "small_business", 0).revenue).toBe(4185);
    expect(defaultAccounts("SKR04", "none", 0, 5)).toMatchObject({ revenue: 4200, debtor: 100000, bank: 1800, stripe: 1460 });
  });

  it("Buchungen: Rechnung, Zahlung und Storno als Generalumkehr", () => {
    const acc = defaultAccounts("SKR03", "standard", 1900);
    const period = datevPeriod("2026-11")!;
    const b = invoiceBookings([inv(), inv({ number: "RE-00013", status: "void", paidAt: null }), inv({ number: "RE-00009", issuedAt: "2026-10-30", paidAt: "2026-11-02", method: "bank_transfer" })],
      acc, period, { payments: true });
    expect(b.map((x) => [x.date, x.document, x.account, x.contraAccount, x.reversal ?? false])).toEqual([
      ["2026-11-02", "RE-00009", 1200, 10000, false],
      ["2026-11-03", "RE-00012", 10000, 8400, false],
      ["2026-11-03", "RE-00013", 10000, 8400, false],
      ["2026-11-03", "RE-00013", 10000, 8400, true],
      ["2026-11-05", "RE-00012", 1360, 10000, false],
    ]);
    expect(invoiceBookings([inv()], acc, period, { payments: false })).toHaveLength(1);
  });

  it("Storno- und Korrekturbelege: Generalumkehr am Stornodatum, Erstattung als Erlösminderung und Auszahlung", () => {
    const acc = defaultAccounts("SKR03", "standard", 1900);
    const period = datevPeriod("2026-11")!;
    const corr = (o: Partial<CorrectionForExport>): CorrectionForExport => ({
      number: "RK-00001", invoiceNumber: "RE-00013", kind: "cancellation", issuedAt: "2026-11-10", recipient: "Mia Muster", description: "Online-Coaching November",
      grossCents: 14900, netCents: 12521, taxCents: 2379, taxRateBps: 1900, currency: "EUR", method: null, ...o,
    });
    const b = invoiceBookings([inv({ number: "RE-00013", status: "void", paidAt: null })], acc, period, { payments: true }, [
      corr({}),
      corr({ number: "RK-00002", invoiceNumber: "RE-00012", kind: "refund", issuedAt: "2026-11-20", grossCents: 5000, method: "bank_transfer" }),
      corr({ number: "RK-00003", kind: "refund", issuedAt: "2026-12-01", grossCents: 100 }),
    ]);
    expect(b.map((x) => [x.date, x.document, x.side, x.account, x.contraAccount, x.amountCents, x.reversal ?? false])).toEqual([
      ["2026-11-03", "RE-00013", "S", 10000, 8400, 14900, false],
      ["2026-11-10", "RE-00013", "S", 10000, 8400, 14900, true],
      ["2026-11-20", "RE-00012", "H", 10000, 8400, 5000, false],
      ["2026-11-20", "RE-00012", "H", 1200, 10000, 5000, false],
    ]);
    expect(b[1].text).toContain("RK-00001");
  });

  it("Datei: Kopfzeile mit 31 Feldern, 125 Spalten, Dezimalkomma, DDMM, CRLF", () => {
    const period = datevPeriod("2026-11")!;
    const csv = buildDatevCsv({ consultantNumber: 1001, clientNumber: 456, accountLength: 4, period, label: "Rechnungen 2026-11", exportedBy: "Coach", createdAt: new Date(Date.UTC(2026, 11, 1, 8, 30, 0, 5)) },
      invoiceBookings([inv({ recipient: 'Mia "M." Muster; GmbH' })], defaultAccounts("SKR03", "standard", 1900), period, { payments: false }));
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe('"EXTF";700;21;"Buchungsstapel";13;20261201083000005;;"RE";"Coach";;1001;456;20260101;4;20261101;20261130;"Rechnungen 2026-11";;1;;0;"EUR";;;;;;;;;');
    expect(lines[0].split(";")).toHaveLength(31);
    expect(lines[1].split(";")).toHaveLength(125);
    expect(DATEV_COLUMNS).toHaveLength(125);
    const row = lines[2].split(";");
    expect(row).toHaveLength(125);
    expect(row.slice(0, 11)).toEqual(["149,00", '"S"', '"EUR"', "", "", "", "10000", "8400", "", "0311", '"RE-00012"']);
    expect(lines[2]).toContain('"Mia ""M."" Muster GmbH Online-Coaching November"');
    expect(csv.endsWith("\r\n")).toBe(true);
  });

  it("Belegfeld nur mit erlaubten Zeichen; Windows-1252-Kodierung", () => {
    expect(datevDocument("RE_2026.0001 ä")).toBe("RE20260001");
    expect(Array.from(encodeCp1252("Ü€ş"))).toEqual([0xdc, 0x80, 0x73]);
    expect(Array.from(encodeCp1252("日"))).toEqual([0x3f]);
  });
});
