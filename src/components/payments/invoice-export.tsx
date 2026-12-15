"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useState } from "react";
import { Download } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button, buttonClasses } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { saveDatevSettingsAction } from "@/server/datev-actions";

/** Zeitraum wählen und Rechnungsliste (CSV) bzw. DATEV-Buchungsstapel herunterladen. */
export function InvoiceExportForm({ defaultMonth, years, datevReady }: { defaultMonth: string; years: number[]; datevReady: boolean }) {
  const { t } = useT();
  const [kind, setKind] = useState<"month" | "year">("month");
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(String(years[0]));
  const [payments, setPayments] = useState(true);
  const period = kind === "month" ? month : year;
  const href = (format: "csv" | "datev") => `/app/zahlungen/export/datei?format=${format}&period=${encodeURIComponent(period)}&payments=${payments ? 1 : 0}`;
  const valid = kind === "month" ? /^\d{4}-\d{2}$/.test(month) : /^\d{4}$/.test(year);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("bizTools.datev.periodKind")}>{(p) => (
          <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as "month" | "year")}>
            <option value="month">{t("bizTools.datev.month")}</option>
            <option value="year">{t("bizTools.datev.year")}</option>
          </Select>
        )}</Field>
        {kind === "month"
          ? <Field label={t("bizTools.datev.month")}>{(p) => <Input {...p} type="month" value={month} onChange={(e) => setMonth(e.target.value)} required />}</Field>
          : <Field label={t("bizTools.datev.year")}>{(p) => (
            <Select {...p} value={year} onChange={(e) => setYear(e.target.value)}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select>
          )}</Field>}
      </div>
      <Checkbox checked={payments} onChange={(e) => setPayments(e.target.checked)} label={t("bizTools.datev.includePayments")} />
      <div className="flex flex-wrap gap-2">
        <a href={valid ? href("datev") : undefined} aria-disabled={!valid || !datevReady} download
          className={buttonClasses("primary", "md", !valid || !datevReady ? "pointer-events-none opacity-50" : undefined)}>
          <Download className="size-4" aria-hidden />{t("bizTools.datev.downloadDatev")}
        </a>
        <a href={valid ? href("csv") : undefined} aria-disabled={!valid} download className={buttonClasses("secondary", "md", !valid ? "pointer-events-none opacity-50" : undefined)}>
          <Download className="size-4" aria-hidden />{t("bizTools.datev.downloadCsv")}
        </a>
      </div>
      {!datevReady && <p className="text-xs text-fg-3">{t("bizTools.datev.needsNumbers")}</p>}
    </div>
  );
}

export interface DatevFormInitial {
  consultant: string; client: string; chart: "SKR03" | "SKR04"; accountLength: number; fiscalYearStart: number;
  revenue: string; debtor: string; bank: string; stripe: string;
  defaults: { revenue: number; debtor: number; bank: number; stripe: number };
}

export function DatevSettingsForm({ initial, canManage }: { initial: DatevFormInitial; canManage: boolean }) {
  const { t, locale } = useT();
  const [state, action, pending] = useActionState(saveDatevSettingsAction, initialState);
  const keep = useKeepForm(action, state);
  const fe = useFieldError(state.fieldErrors);
  const months = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, i, 1))));
  const acct = (name: "revenue" | "debtor" | "bank" | "stripe") => (
    <Field label={t(`bizTools.datev.accounts.${name}` as MessageKey)} optionalLabel={t("common.optional")} hint={t("bizTools.datev.defaultAccount", { n: initial.defaults[name] })} error={fe(name)}>
      {(p) => <Input {...p} name={name} inputMode="numeric" pattern="[0-9]*" maxLength={9} defaultValue={initial[name]} placeholder={String(initial.defaults[name])} disabled={!canManage} />}
    </Field>
  );
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      {state.ok && state.message && <Alert tone="success">{t(state.message as MessageKey)}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("bizTools.datev.consultant")} hint={t("bizTools.datev.consultantHint")} error={fe("consultant")}>
          {(p) => <Input {...p} name="consultant" inputMode="numeric" pattern="[0-9]*" maxLength={7} defaultValue={initial.consultant} disabled={!canManage} />}
        </Field>
        <Field label={t("bizTools.datev.client")} hint={t("bizTools.datev.clientHint")} error={fe("client")}>
          {(p) => <Input {...p} name="client" inputMode="numeric" pattern="[0-9]*" maxLength={5} defaultValue={initial.client} disabled={!canManage} />}
        </Field>
        <Field label={t("bizTools.datev.chart")}>{(p) => (
          <Select {...p} name="chart" defaultValue={initial.chart} disabled={!canManage}>
            <option value="SKR03">SKR 03</option><option value="SKR04">SKR 04</option>
          </Select>
        )}</Field>
        <Field label={t("bizTools.datev.accountLength")}>{(p) => (
          <Select {...p} name="accountLength" defaultValue={String(initial.accountLength)} disabled={!canManage}>
            {[4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
        )}</Field>
        <Field label={t("bizTools.datev.fiscalYearStart")}>{(p) => (
          <Select {...p} name="fiscalYearStart" defaultValue={String(initial.fiscalYearStart)} disabled={!canManage}>
            {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </Select>
        )}</Field>
      </div>
      <p className="text-sm text-fg-2">{t("bizTools.datev.accountsIntro")}</p>
      <div className="grid gap-4 sm:grid-cols-2">{acct("revenue")}{acct("debtor")}{acct("bank")}{acct("stripe")}</div>
      {canManage && <div className="flex justify-end"><Button type="submit" loading={pending}>{t("common.save")}</Button></div>}
    </form>
  );
}
