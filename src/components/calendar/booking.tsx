"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { addDaysIso } from "@/lib/calendar";
import { bookAppointmentAction, clientCancelAction, clientRescheduleAction, loadSlotsAction, payAppointmentAction } from "@/server/calendar-actions";
import { intlTag } from "@/i18n/config";
import { formatMoney } from "@/i18n/format";

interface BookType { id: string; name: string; duration_min: number; description: string | null; cancel_notice_hours: number; price_cents?: number | null; currency?: string }

function useFormatters(tz: string) {
  const { locale } = useT();
  const tag = intlTag(locale);
  return {
    dayLabel: (iso: string) => new Intl.DateTimeFormat(tag, { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)),
    time: (iso: string) => new Intl.DateTimeFormat(tag, { timeStyle: "short", timeZone: tz }).format(new Date(iso)),
    full: (iso: string) => new Intl.DateTimeFormat(tag, { dateStyle: "full", timeStyle: "short", timeZone: tz }).format(new Date(iso)),
    dayOf: (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso)),
  };
}

type SlotLoader = (from: string, to: string) => Promise<{ ok: true; slots: string[] } | { ok: false; error: string }>;

/** Wochenweise Auswahl freier Zeitfenster. `load` ersetzt die Standardabfrage (z. B. öffentliche Erstgespräch-Buchung). */
export function SlotPicker({ typeId, hostId, tz, today, value, onChange, load }: {
  typeId: string; hostId: string; tz: string; today: string; value: string | null; onChange: (iso: string | null) => void; load?: SlotLoader;
}) {
  const { t } = useT();
  const f = useFormatters(tz);
  const [offset, setOffset] = useState(0);
  const [slots, setSlots] = useState<string[] | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const from = addDaysIso(today, offset);
  const to = addDaysIso(from, 6);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDaysIso(from, i)), [from]);
  const [day, setDay] = useState(today);

  useEffect(() => {
    if (!typeId || !hostId) return;
    start(async () => {
      const r = load ? await load(from, to) : await loadSlotsAction(typeId, hostId, from, to);
      if (!r.ok) { setError(r.error); setSlots([]); return; }
      setError(undefined);
      setSlots(r.slots);
      const firstDay = r.slots.map(f.dayOf).find((d) => d >= from);
      setDay((current) => (current >= from && current <= to && r.slots.some((s) => f.dayOf(s) === current) ? current : firstDay ?? from));
    });
    // f.dayOf hängt nur von tz ab; load ist an typeId/hostId gebunden
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeId, hostId, from, to]);

  const daySlots = (slots ?? []).filter((s) => f.dayOf(s) === day);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" disabled={offset === 0} onClick={() => { setOffset((o) => Math.max(0, o - 7)); onChange(null); }}>
          <ChevronLeft className="size-4" aria-hidden />{t("calendar.book.prevDays")}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { setOffset((o) => o + 7); onChange(null); }}>
          {t("calendar.book.nextDays")}<ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
      <div role="tablist" aria-label={t("calendar.book.day")} className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const has = (slots ?? []).some((s) => f.dayOf(s) === d);
          return (
            <button key={d} type="button" role="tab" aria-selected={d === day} onClick={() => { setDay(d); onChange(null); }}
              className={cn("flex min-h-12 flex-col items-center justify-center rounded-lg border text-xs",
                d === day ? "border-gold bg-gold/10 text-fg" : "border-line text-fg-2 hover:border-fg-3", !has && "opacity-50")}>
              {f.dayLabel(d)}
            </button>
          );
        })}
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">{t("calendar.book.slots")}</p>
        {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
        {pending || slots === null ? <p role="status" className="text-sm text-fg-2">{t("calendar.book.loading")}</p>
          : daySlots.length === 0 ? <p className="text-sm text-fg-2">{t("calendar.book.noSlots")}</p> : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {daySlots.map((s) => (
                <button key={s} type="button" aria-pressed={value === s} onClick={() => onChange(s)}
                  className={cn("min-h-11 rounded-lg border text-sm tabular-nums", value === s ? "border-gold bg-gold text-on-gold" : "border-line hover:border-gold/60")}>
                  {f.time(s)}
                </button>
              ))}
            </div>
          )}
      </div>
    </div>
  );
}

export function BookingWidget({ types, hosts, tz, today }: { types: BookType[]; hosts: { user_id: string; display_name: string }[]; tz: string; today: string }) {
  const { t, locale } = useT();
  const router = useRouter();
  const f = useFormatters(tz);
  const [typeId, setTypeId] = useState(types[0]?.id ?? "");
  const [hostId, setHostId] = useState(hosts[0]?.user_id ?? "");
  const [slot, setSlot] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  if (!types.length) return <p className="text-sm text-fg-2">{t("calendar.book.noTypes")}</p>;
  if (!hosts.length) return <p className="text-sm text-fg-2">{t("calendar.book.noHosts")}</p>;
  const type = types.find((x) => x.id === typeId);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("calendar.book.type")}>{(p) => (
          <Select {...p} value={typeId} onChange={(e) => { setTypeId(e.target.value); setSlot(null); }}>
            {types.map((x) => <option key={x.id} value={x.id}>{x.name} · {t("calendar.types.minutes", { n: x.duration_min })}{x.price_cents != null ? ` · ${formatMoney(x.price_cents, locale, x.currency)}` : ""}</option>)}
          </Select>
        )}</Field>
        {hosts.length > 1 && (
          <Field label={t("calendar.book.host")}>{(p) => (
            <Select {...p} value={hostId} onChange={(e) => { setHostId(e.target.value); setSlot(null); }}>
              {hosts.map((h) => <option key={h.user_id} value={h.user_id}>{h.display_name}</option>)}
            </Select>
          )}</Field>
        )}
      </div>
      {type?.description && <p className="text-sm text-fg-2">{type.description}</p>}
      <SlotPicker typeId={typeId} hostId={hostId} tz={tz} today={today} value={slot} onChange={setSlot} />
      {slot && (
        <div className="space-y-3 rounded-lg border border-gold/40 p-3">
          <p className="text-sm font-medium">{t("calendar.book.selected", { time: f.full(slot) })}</p>
          {type?.price_cents != null
            ? <p className="text-sm text-fg-2">{t("bizTools.paidAppointments.payNotice", { price: formatMoney(type.price_cents, locale, type.currency) })}</p>
            : <p className="text-xs text-fg-3">{t("calendar.client.cancelHint", { hours: type?.cancel_notice_hours ?? 24 })}</p>}
          <Field label={t("calendar.book.note")}>{(p) => <Textarea {...p} rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
          <div className="flex justify-end">
            <Button loading={busy} onClick={() => start(async () => {
              setError(undefined);
              const r = await bookAppointmentAction(typeId, hostId, slot, note);
              if (!r.ok) { setError(r.error); setSlot(null); return; }
              // Bezahlter Termin: weiter zum Stripe-Checkout des Coaches (Rückkehr nach /kunde/kalender)
              if (r.checkoutUrl) { window.location.assign(r.checkoutUrl); return; }
              router.push(`/kunde/kalender?gebucht=1`);
            })}>{type?.price_cents != null ? t("bizTools.paidAppointments.bookAndPay") : t("calendar.book.confirm")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Reservierter, noch unbezahlter Termin: bezahlen oder Reservierung aufheben. */
export function PendingPaymentActions({ id, holdUntil, tz }: { id: string; holdUntil: string; tz: string }) {
  const { t } = useT();
  const router = useRouter();
  const f = useFormatters(tz);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  return (
    <div className="space-y-2 rounded-lg border border-gold/40 p-3">
      <p className="text-sm">{t("bizTools.paidAppointments.pendingText", { time: f.time(holdUntil) })}</p>
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" loading={busy} onClick={() => start(async () => {
          setError(undefined);
          const r = await payAppointmentAction(id);
          if (!r.ok) { setError(r.error); return; }
          window.location.assign(r.url);
        })}>{t("bizTools.paidAppointments.payNow")}</Button>
        <Button variant="ghost" size="sm" loading={busy} onClick={() => start(async () => {
          const r = await clientCancelAction(id, "");
          if (!r.ok) setError(r.error); else router.refresh();
        })}>{t("bizTools.paidAppointments.release")}</Button>
      </div>
    </div>
  );
}

export function ClientAppointmentActions({ id, typeId, hostId, tz, today, canChange }: {
  id: string; typeId: string | null; hostId: string; tz: string; today: string; canChange: boolean;
}) {
  const { t } = useT();
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "cancel" | "reschedule">("none");
  const [reason, setReason] = useState("");
  const [slot, setSlot] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  if (!canChange) return <p className="text-xs text-fg-3">{t("calendar.client.tooLate")}</p>;
  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      {mode === "none" && (
        <div className="flex flex-wrap gap-2">
          {typeId && <Button variant="secondary" size="sm" onClick={() => setMode("reschedule")}>{t("calendar.client.reschedule")}</Button>}
          <Button variant="ghost" size="sm" onClick={() => setMode("cancel")}>{t("calendar.client.cancel")}</Button>
        </div>
      )}
      {mode === "cancel" && (
        <div className="space-y-2">
          <label htmlFor={`cr-${id}`} className="block text-sm font-medium">{t("calendar.detail.reason")}</label>
          <Input id={`cr-${id}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setMode("none")}>{t("common.cancel")}</Button>
            <Button variant="danger" size="sm" loading={busy} onClick={() => start(async () => {
              const r = await clientCancelAction(id, reason);
              if (!r.ok) setError(r.error); else { setMode("none"); router.refresh(); }
            })}>{t("calendar.detail.confirmCancel")}</Button>
          </div>
        </div>
      )}
      {mode === "reschedule" && typeId && (
        <div className="space-y-3">
          <p className="text-sm font-medium">{t("calendar.client.rescheduleTitle")}</p>
          <SlotPicker typeId={typeId} hostId={hostId} tz={tz} today={today} value={slot} onChange={setSlot} />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setMode("none")}>{t("common.cancel")}</Button>
            <Button size="sm" disabled={!slot} loading={busy} onClick={() => start(async () => {
              if (!slot) return;
              const r = await clientRescheduleAction(id, slot);
              if (!r.ok) setError(r.error); else { setMode("none"); router.refresh(); }
            })}>{t("calendar.client.reschedule")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
