-- DATEV-fähiger Rechnungsexport (Buchungsstapel im DATEV-Format, EXTF 700) je Monat oder Jahr.
-- Die Datei erzeugt der Server aus den ausgestellten Rechnungen (coaching_payments.invoice); hier liegen nur die
-- Kontierungsangaben, die Steuerberatung bzw. Buchhaltung vorgibt. Alle Angaben sind optional; ohne Berater- und
-- Mandantennummer steht der einfache CSV-Export zur Verfügung, der DATEV-Export fragt die Nummern ab.

alter table public.payment_settings
  add column datev_consultant_number int check (datev_consultant_number between 1001 and 9999999),
  add column datev_client_number int check (datev_client_number between 1 and 99999),
  add column datev_chart text not null default 'SKR03' check (datev_chart in ('SKR03', 'SKR04')),
  add column datev_account_length smallint not null default 4 check (datev_account_length between 4 and 8),
  add column datev_fiscal_year_start smallint not null default 1 check (datev_fiscal_year_start between 1 and 12),
  -- leer = Standard nach Kontenrahmen und Steuermodus (siehe src/lib/datev.ts)
  add column datev_revenue_account int check (datev_revenue_account between 1 and 999999999),
  add column datev_debtor_account int check (datev_debtor_account between 1 and 999999999),
  add column datev_bank_account int check (datev_bank_account between 1 and 999999999),
  add column datev_stripe_account int check (datev_stripe_account between 1 and 999999999);
