"use client";
import { useKeepForm } from "@/components/ui/use-keep-form";
import { useActionState, useEffect, useState } from "react";
import QRCode from "qrcode";
import { useT } from "@/i18n/client";
import { locales } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { brand } from "@/config/brand";
import type { DeletionBlock } from "@/server/account-deletion";
import { PortalButton } from "@/components/billing/billing-buttons";
import { ConsumerPortalButton } from "@/components/billing/consumer-billing";
import { deleteAccountNowAction, saveOnboardingFormAction, updateOrganizationAction, updateProfileAction } from "./actions";

function Saved({ message }: { message?: string }) {
  const { t } = useT();
  return message ? <Alert tone="success">{t(message as MessageKey)}</Alert> : null;
}

export function ProfileForm({ initial }: { initial: { full_name: string; locale: string; theme: string; unit_system: string } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(updateProfileAction, initialState);
  const keep = useKeepForm(action, state, { resetOnSuccess: false });
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      <Saved message={state.ok ? state.message : undefined} />
      <Field label={t("settings.fullName")}>{(p) => <Input {...p} name="full_name" defaultValue={initial.full_name} required maxLength={120} />}</Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("common.language")}>{(p) => (
          <Select {...p} name="locale" defaultValue={initial.locale}>{locales.map((l) => <option key={l} value={l} lang={l}>{t(`common.localeNames.${l}`)}</option>)}</Select>
        )}</Field>
        <Field label={t("settings.theme")}>{(p) => (
          <Select {...p} name="theme" defaultValue={initial.theme === "light" ? "light" : "dark"}><option value="dark">{t("settings.themeDark")}</option><option value="light">{t("settings.themeLight")}</option></Select>
        )}</Field>
        <Field label={t("settings.units")}>{(p) => (
          <Select {...p} name="unit_system" defaultValue={initial.unit_system}><option value="metric">{t("settings.metric")}</option><option value="imperial">{t("settings.imperial")}</option></Select>
        )}</Field>
      </div>
      <Button type="submit" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}

export interface OrgValues { name: string; legal_name: string | null; address_line1: string | null; postal_code: string | null; city: string | null; vat_id: string | null; accent_color: string | null }

export function OrganizationForm({ initial }: { initial: OrgValues }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(updateOrganizationAction, initialState);
  const keep = useKeepForm(action, state, { resetOnSuccess: false });
  return (
    <form {...keep} className="space-y-4">
      <FormError error={state.error} />
      <Saved message={state.ok ? state.message : undefined} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("settings.orgName")}>{(p) => <Input {...p} name="name" defaultValue={initial.name} required maxLength={120} />}</Field>
        <Field label={t("settings.legalName")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="legal_name" defaultValue={initial.legal_name ?? ""} />}</Field>
        <Field label={t("settings.address")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="address_line1" defaultValue={initial.address_line1 ?? ""} />}</Field>
        <div className="grid grid-cols-[120px_1fr] gap-3">
          <Field label={t("settings.postalCode")}>{(p) => <Input {...p} name="postal_code" defaultValue={initial.postal_code ?? ""} />}</Field>
          <Field label={t("settings.city")}>{(p) => <Input {...p} name="city" defaultValue={initial.city ?? ""} />}</Field>
        </div>
        <Field label={t("settings.vatId")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="vat_id" defaultValue={initial.vat_id ?? ""} />}</Field>
        <Field label={t("settings.accentColor")} hint={t("settings.accentHint")}>{(p) => <Input {...p} name="accent_color" defaultValue={initial.accent_color ?? ""} pattern="#[0-9A-Fa-f]{6}" placeholder="#CFAE5A" />}</Field>
      </div>
      <Button type="submit" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}

/** TOTP-2FA einrichten/deaktivieren (Supabase Auth MFA). */
export function MfaPanel() {
  const { t } = useT();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [verified, setVerified] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.mfa.listFactors().then(({ data }) => setVerified(data?.totp.find((f) => f.status === "verified")?.id ?? null));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function enroll() {
    setBusy(true); setError(null);
    // Unbestätigte alte Faktoren entfernen
    const { data: list } = await supabase.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `${brand.shortName} ${Date.now()}` });
    setBusy(false);
    if (error || !data) return setError(t("errors.generic"));
    setFactorId(data.id);
    setSecret(data.totp.secret);
    setQr(await QRCode.toDataURL(data.totp.uri, { margin: 1, width: 200 }));
  }
  async function verify() {
    if (!factorId) return;
    setBusy(true); setError(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    setBusy(false);
    if (error) return setError(t("auth.mfa.invalidCode"));
    setVerified(factorId); setFactorId(null); setQr(null); setSecret(null);
  }
  async function disable() {
    if (!verified) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: verified });
    setBusy(false);
    if (error) return setError(t("errors.generic"));
    setVerified(null);
  }

  if (verified)
    return (
      <div className="space-y-3">
        <Alert tone="success">{t("auth.mfa.enabled")}</Alert>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button variant="secondary" onClick={disable} loading={busy}>{t("auth.mfa.disable")}</Button>
      </div>
    );
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2">{t("auth.mfa.intro")}</p>
      {error && <Alert tone="danger">{error}</Alert>}
      {!qr ? (
        <Button onClick={enroll} loading={busy}>{t("auth.mfa.enable")}</Button>
      ) : (
        <div className="space-y-3">
          <p className="text-sm">{t("auth.mfa.scan")}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR" width={200} height={200} className="rounded-lg bg-white p-2" />
          <p className="text-xs text-fg-3">{t("auth.mfa.secret")} <code className="break-all text-fg-2">{secret}</code></p>
          <div className="flex gap-2">
            <label htmlFor="mfa-code" className="sr-only">{t("auth.mfa.code")}</label>
            <Input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} className="w-36" />
            <Button onClick={verify} loading={busy}>{t("auth.mfa.verify")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

export type DeletionInfo = { blocks: DeletionBlock[]; inApp: boolean };

export function PrivacyPanel({ deletion }: { deletion: DeletionInfo }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(deleteAccountNowAction, initialState);
  const keep = useKeepForm(action, state, { resetOnSuccess: false });
  const [asking, setAsking] = useState(false);
  const blocked = deletion.blocks.length > 0;
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-2">{t("settings.exportHint")}</p>
      <a href="/api/me/export" className="inline-flex h-11 items-center rounded-lg border border-line bg-surface px-4 text-sm hover:border-gold/60">{t("settings.exportData")}</a>
      {deletion.blocks.map((b, i) => (
        <Alert key={i} tone="warning" title={b.kind === "subscription" ? t("settings.deleteNow.subscriptionTitle") : undefined}>
          {b.kind === "subscription" ? (
            <div className="space-y-3">
              <p>{t(deletion.inApp ? "settings.deleteNow.subscriptionApp" : "settings.deleteNow.subscription")}</p>
              {!deletion.inApp && (b.personal ? <ConsumerPortalButton label={t("settings.deleteNow.manage")} /> : <PortalButton label={t("settings.deleteNow.manage")} />)}
            </div>
          ) : b.kind === "members" ? t("settings.deleteNow.members", { org: b.orgName, count: b.count }) : t("settings.deleteNow.admin")}
        </Alert>
      ))}
      <form {...keep} className="space-y-2">
        <FormError error={state.error} />
        {/* Zweistufig: erst Rückfrage mit Häkchen, dann endgültig löschen. */}
        {!asking ? (
          <Button type="button" variant="danger" disabled={blocked} onClick={() => setAsking(true)}>{t("settings.deleteNow.button")}</Button>
        ) : (
          <div role="group" className="space-y-3 rounded-lg border border-danger/40 p-3">
            <p className="text-sm text-fg-2">{t("settings.deleteNow.confirm")}</p>
            <Checkbox name="confirm" value="1" required label={t("settings.deleteNow.check")} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="danger" size="sm" loading={pending}>{t("settings.deleteNow.yes")}</Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>{t("common.cancel")}</Button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

export function OnboardingFormSettings({ initial }: { initial: { enabled: boolean; ask_restrictions: boolean; intro: string | null } }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(saveOnboardingFormAction, initialState);
  const keep = useKeepForm(action, state, { resetOnSuccess: false });
  return (
    <form {...keep} className="space-y-3">
      <FormError error={state.error} />
      <Saved message={state.ok ? state.message : undefined} />
      <Checkbox name="enabled" defaultChecked={initial.enabled} label={t("anamnesis.settings.enabled")} />
      <Checkbox name="ask_restrictions" defaultChecked={initial.ask_restrictions} label={t("anamnesis.settings.askRestrictions")} />
      <Field label={t("anamnesis.settings.intro")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="intro" maxLength={2000} defaultValue={initial.intro ?? ""} />}</Field>
      <Button type="submit" loading={pending}>{t("common.save")}</Button>
    </form>
  );
}
