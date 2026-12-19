"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button, buttonClasses } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { createFamilyShareAction, revokeFamilyShareAction } from "@/server/s4-actions";

const STATS = ["workouts", "streak", "weight", "activities"] as const;
const DAYS = ["7", "30", "90", "365", "never"] as const;

export function FamilyShareForm() {
  const { t } = useT();
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [stats, setStats] = useState<Record<(typeof STATS)[number], boolean>>({ workouts: true, streak: true, weight: false, activities: false });
  const [days, setDays] = useState<(typeof DAYS)[number]>("90");
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [pending, run] = useTransition();

  if (url) return <CreatedLink url={url} onDone={() => { setUrl(null); setLabel(""); }} />;
  return (
    <form className="space-y-4" data-testid="family-form" onSubmit={(e) => {
      e.preventDefault();
      setError(null);
      run(async () => {
        const r = await createFamilyShareAction({ label, displayName, ...stats, days: days === "never" ? null : Number(days) });
        if (r.ok && r.url) { setUrl(r.url); router.refresh(); } else if (!r.ok) setError(r.error);
      });
    }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("sAll.family.label")} hint={t("sAll.family.labelHint")}>
          {(p) => <Input {...p} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} required placeholder={t("sAll.family.labelPlaceholder")} data-testid="family-label" />}
        </Field>
        <Field label={t("sAll.family.displayName")}>
          {(p) => <Input {...p} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} placeholder={t("sAll.family.displayNamePlaceholder")} data-testid="family-name" />}
        </Field>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">{t("sAll.family.show")}</legend>
        {STATS.map((s) => (
          <Checkbox key={s} label={t(`sAll.family.stats.${s}`)} checked={stats[s]} data-testid={`family-stat-${s}`}
            onChange={(e) => setStats((v) => ({ ...v, [s]: e.target.checked }))} />
        ))}
      </fieldset>
      <Field label={t("sAll.family.days")}>
        {(p) => <Select {...p} value={days} onChange={(e) => setDays(e.target.value as (typeof DAYS)[number])} data-testid="family-days">
          {DAYS.map((d) => <option key={d} value={d}>{t(`sAll.family.dayOptions.${d}`)}</option>)}
        </Select>}
      </Field>
      {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
      <Button type="submit" loading={pending} data-testid="family-create">{t("sAll.family.create")}</Button>
    </form>
  );
}

function CreatedLink({ url, onDone }: { url: string; onDone: () => void }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, { margin: 1, width: 200, color: { dark: "#080808", light: "#ffffff" } }).then((d) => { if (alive) setQr(d); }, () => setQr(null));
    return () => { alive = false; };
  }, [url]);
  return (
    <div className="space-y-3" data-testid="family-created">
      <Alert tone="success">{t("sAll.family.created")}</Alert>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="min-w-0 space-y-3">
          <div className="flex gap-2">
            <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={t("sAll.family.copy")} data-testid="family-url" />
            <Button variant="secondary" aria-label={t("sAll.family.copy")} onClick={async () => { await navigator.clipboard?.writeText(url).catch(() => undefined); setCopied(true); }}>
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            </Button>
          </div>
          {copied && <p className="text-xs text-success" role="status">{t("sAll.family.copied")}</p>}
          <div className="flex flex-wrap gap-2">
            <a className={buttonClasses("secondary", "sm")} href={`https://wa.me/?text=${encodeURIComponent(`${t("sAll.family.whatsappText")} ${url}`)}`} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-4" aria-hidden /> {t("sAll.family.whatsapp")}
            </a>
            <Button variant="ghost" size="sm" onClick={onDone}>{t("common.close")}</Button>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- lokal erzeugte data:-URL */}
        {qr && <img src={qr} width={140} height={140} alt={t("sAll.family.qrAlt")} className="rounded-lg" />}
      </div>
    </div>
  );
}

export function RevokeShareButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  return (
    <ConfirmButton variant="secondary" label={t("sAll.family.revoke")} question={t("sAll.family.revokeQuestion")}
      onConfirm={async () => { await revokeFamilyShareAction(id); router.refresh(); }} />
  );
}
