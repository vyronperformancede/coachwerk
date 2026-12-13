"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Field, Select, Textarea } from "@/components/ui/form";
import { CANCEL_REASONS, PAUSE_MONTHS } from "@/lib/cancel-flow";
import { acceptRetentionOfferAction, cancelSubscriptionAction, pauseSubscriptionAction, resumeSubscriptionAction } from "@/server/cancel-actions";

interface Props {
  audience: "coach" | "personal";
  options: { canCancel: boolean; canPause: boolean; canDiscount: boolean; canResume: boolean };
  periodEnd: string | null;
  pausedUntil: string | null;
  percent: number | null;
  backHref: string;
  /** Tarifwechsel (Kundenportal bzw. Tarifliste); null = nicht anbieten */
  planHref: string | null;
}

/**
 * Kündigung mit einem Klick (§ 312k BGB) plus freiwillige Alternativen. „Jetzt kündigen“ steht immer
 * sichtbar vor den Angeboten; Grund und Kommentar sind freiwillig.
 */
export function CancelFlow({ audience, options, periodEnd, pausedUntil, percent, backHref, planHref }: Props) {
  const { t, locale } = useT();
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [months, setMonths] = useState(1);
  const [result, setResult] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const fmt = (iso: string) => new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(iso));

  function run(fn: () => Promise<{ ok: true; message: string; data?: Record<string, string> } | { ok: false; error: string }>) {
    start(async () => {
      const r = await fn();
      if (r.ok) {
        const data = { ...r.data, ...(r.data?.date ? { date: fmt(r.data.date) } : {}) };
        setResult({ tone: "success", text: t(r.message as MessageKey, data) });
      } else setResult({ tone: "danger", text: t(r.error as MessageKey) });
    });
  }
  const input = () => ({ reason: reason || undefined, comment: comment || undefined });

  if (result?.tone === "success") {
    return (
      <div className="space-y-4">
        <Alert tone="success">{result.text}</Alert>
        <Link href={backHref} className={buttonClasses("secondary")}>{t("loyalty.cancel.back")}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {result && <Alert tone="danger">{result.text}</Alert>}
      {options.canResume && pausedUntil && (
        <Card>
          <CardBody className="space-y-3">
            <p className="text-sm">{t("loyalty.cancel.pausedUntil", { date: fmt(pausedUntil) })}</p>
            <Button onClick={() => run(() => resumeSubscriptionAction(audience))} loading={pending} data-testid="cancel-resume">{t("loyalty.cancel.resumeButton")}</Button>
          </CardBody>
        </Card>
      )}
      {!options.canCancel && !options.canResume && <Alert tone="info">{t("loyalty.cancel.nothing")}</Alert>}

      {options.canCancel && (
        <Card>
          <CardBody className="space-y-4">
            <p className="text-sm text-fg-2">{t("loyalty.cancel.intro")}</p>
            {periodEnd && !pausedUntil && <p className="text-sm">{t("loyalty.cancel.runsUntil", { date: fmt(periodEnd) })}</p>}
            <fieldset>
              <legend className="text-sm font-medium">{t("loyalty.cancel.reasonLabel")}</legend>
              <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
                {CANCEL_REASONS.map((r) => (
                  <label key={r} className="flex min-h-11 items-center gap-2 text-sm text-fg-2">
                    <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--cw-accent)]" />
                    {t(`loyalty.cancel.reasons.${r}` as MessageKey)}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={t("loyalty.cancel.commentLabel")}>
              {(p) => <Textarea {...p} rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />}
            </Field>
            <Button variant="danger" onClick={() => run(() => cancelSubscriptionAction(audience, input()))} loading={pending} data-testid="cancel-now">
              {t("loyalty.cancel.cancelNow")}
            </Button>
          </CardBody>
        </Card>
      )}

      {(options.canPause || options.canDiscount || (options.canCancel && planHref)) && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("loyalty.cancel.alternatives")}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {options.canDiscount && percent !== null && (
              <Card className="border-gold/60">
                <CardHeader title={t("loyalty.cancel.discountTitle")} description={t("loyalty.cancel.discountText", { percent })} />
                <CardBody>
                  <Button onClick={() => run(() => acceptRetentionOfferAction(audience, input()))} loading={pending} data-testid="cancel-discount">{t("loyalty.cancel.discountButton")}</Button>
                </CardBody>
              </Card>
            )}
            {options.canPause && (
              <Card>
                <CardHeader title={t("loyalty.cancel.pauseTitle")} description={t("loyalty.cancel.pauseText")} />
                <CardBody className="flex flex-wrap items-end gap-3">
                  <Field label={t("loyalty.cancel.pauseMonths")}>
                    {(p) => (
                      <Select {...p} value={months} onChange={(e) => setMonths(Number(e.target.value))} data-testid="cancel-pause-months">
                        {PAUSE_MONTHS.map((m) => <option key={m} value={m}>{t("loyalty.cancel.months", { count: m })}</option>)}
                      </Select>
                    )}
                  </Field>
                  <Button variant="secondary" onClick={() => run(() => pauseSubscriptionAction(audience, months, input()))} loading={pending} data-testid="cancel-pause">{t("loyalty.cancel.pauseButton")}</Button>
                </CardBody>
              </Card>
            )}
            {options.canCancel && planHref && (
              <Card>
                <CardHeader title={t("loyalty.cancel.planTitle")} description={t("loyalty.cancel.planText")} />
                <CardBody><Link href={planHref} className={buttonClasses("secondary")}>{t("loyalty.cancel.planButton")}</Link></CardBody>
              </Card>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
