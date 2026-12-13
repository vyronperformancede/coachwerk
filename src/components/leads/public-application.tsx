"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError, useFieldError } from "@/components/ui/form-message";
import { SlotPicker } from "@/components/calendar/booking";
import { initialState } from "@/lib/action-state";
import { leadBookAction, leadSlotsAction, submitLeadAction } from "@/server/lead-actions";
import { intlTag } from "@/i18n/config";

interface Question { key: string; label: string; kind: string; required: boolean; options?: string[] }

export function PublicApplication({ org, form, questions, waitlist, booking, tz, today, source, referral }: {
  org: string; form: string; questions: Question[]; waitlist: boolean; booking: boolean; tz: string; today: string; source: string; referral: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState(submitLeadAction, initialState);
  const keep = useKeepForm(action, state);
  const err = useFieldError(state.fieldErrors);

  if (state.ok) {
    const token = state.data?.token ?? "";
    const isWaitlist = state.data?.waitlist === "1";
    return (
      <div className="space-y-6">
        <div role="status" className="flex items-start gap-3 rounded-xl border border-gold/40 bg-gold/5 p-4">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-gold" aria-hidden />
          <div>
            <p className="font-medium">{isWaitlist ? t("leads.public.thanksWaitlist") : t("leads.public.thanks")}</p>
            <p className="mt-1 whitespace-pre-line text-sm text-fg-2">{state.data?.success || t("leads.public.thanksText")}</p>
          </div>
        </div>
        {token && booking && <LeadBooking token={token} tz={tz} today={today} />}
      </div>
    );
  }

  return (
    <form {...keep} className="space-y-4" noValidate={false}>
      <FormError error={state.error} />
      <input type="hidden" name="org" value={org} />
      <input type="hidden" name="form" value={form} />
      <input type="hidden" name="source" value={source} />
      {/* Honeypot für Bots – für Menschen unsichtbar */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("leads.fields.firstName")} error={err("firstName")}>{(p) => <Input {...p} name="firstName" required maxLength={80} autoComplete="given-name" />}</Field>
        <Field label={t("leads.fields.lastName")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="lastName" maxLength={80} autoComplete="family-name" />}</Field>
        <Field label={t("leads.fields.email")} error={err("email")}>{(p) => <Input {...p} type="email" name="email" required maxLength={200} autoComplete="email" />}</Field>
        <Field label={t("leads.fields.phone")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="tel" name="phone" maxLength={40} autoComplete="tel" />}</Field>
      </div>
      {questions.map((q) => <QuestionField key={q.key} q={q} error={err(`q_${q.key}`)} />)}
      <Field label={t("leads.public.referral")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="referral" maxLength={24} defaultValue={referral} className="uppercase" />}</Field>
      <p className="text-xs text-fg-3">{t("leads.public.healthNote")}</p>
      <Checkbox name="consent" required error={err("consent")} label={<>{t("leads.public.consent")} <Link href="/datenschutz" className="text-gold underline" target="_blank">{t("leads.public.privacyLink")}</Link></>} />
      <Checkbox name="adult" required error={err("adult")} label={t("leads.public.adult")} />
      <Button type="submit" size="lg" className="w-full" loading={pending}>{waitlist ? t("leads.public.waitlistSubmit") : t("leads.public.submit")}</Button>
    </form>
  );
}

function QuestionField({ q, error }: { q: Question; error?: string }) {
  const { t } = useT();
  const name = `q_${q.key}`;
  const optional = q.required ? undefined : t("common.optional");
  if (q.kind === "multi_choice") {
    return (
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">{q.label}{optional && <span className="ml-1 font-normal text-fg-3">({optional})</span>}</legend>
        {(q.options ?? []).map((o) => <Checkbox key={o} name={name} value={o} label={o} />)}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </fieldset>
    );
  }
  return (
    <Field label={q.label} optionalLabel={optional} error={error}>{(p) => {
      switch (q.kind) {
        case "long_text": return <Textarea {...p} name={name} rows={4} maxLength={4000} required={q.required} />;
        case "number": return <Input {...p} name={name} inputMode="decimal" required={q.required} maxLength={20} />;
        case "yes_no": return (
          <Select {...p} name={name} required={q.required} defaultValue="">
            <option value="">–</option>
            <option value="yes">{t("common.yes")}</option>
            <option value="no">{t("common.no")}</option>
          </Select>
        );
        case "single_choice": return (
          <Select {...p} name={name} required={q.required} defaultValue="">
            <option value="">–</option>
            {(q.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
          </Select>
        );
        default: return <Input {...p} name={name} maxLength={4000} required={q.required} />;
      }
    }}</Field>
  );
}

/** Erstgespräch per Einmal-Token buchen (Token bleibt nur im Browser-Speicher dieser Seite). */
function LeadBooking({ token, tz, today }: { token: string; tz: string; today: string }) {
  const { t, locale } = useT();
  const [slot, setSlot] = useState<string | null>(null);
  const [booked, setBooked] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  const full = (iso: string) => new Intl.DateTimeFormat(intlTag(locale), { dateStyle: "full", timeStyle: "short", timeZone: tz }).format(new Date(iso));
  if (booked) return <p role="status" className="rounded-xl border border-line p-4 text-sm">{t("leads.public.booked", { time: full(booked) })}</p>;
  return (
    <section className="space-y-4 rounded-xl border border-line p-4" aria-labelledby="lead-book">
      <div>
        <h2 id="lead-book" className="font-semibold">{t("leads.public.bookTitle")}</h2>
        <p className="text-sm text-fg-2">{t("leads.public.bookText", { tz })}</p>
      </div>
      <SlotPicker typeId="lead" hostId={token} tz={tz} today={today} value={slot} onChange={setSlot} load={(from, to) => leadSlotsAction(token, from, to)} />
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      {slot && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gold/40 p-3">
          <p className="text-sm font-medium">{t("leads.public.selected", { time: full(slot) })}</p>
          <Button loading={busy} onClick={() => start(async () => {
            setError(undefined);
            const r = await leadBookAction(token, slot);
            if (!r.ok) { setError(r.error); setSlot(null); return; }
            setBooked(slot);
          })}>{t("leads.public.book")}</Button>
        </div>
      )}
      <p className="text-xs text-fg-3">{t("leads.public.skipBooking")}</p>
    </section>
  );
}
