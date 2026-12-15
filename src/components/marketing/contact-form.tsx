"use client";

import { useKeepForm } from "@/components/ui/use-keep-form";
import Link from "next/link";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { submitContactAction } from "@/server/contact-actions";

const TOPICS = ["general", "sales", "support", "privacy", "feedback", "feature"] as const;

export function ContactForm() {
  const { t } = useT();
  const [state, action, pending] = useActionState(submitContactAction, initialState);
  const keep = useKeepForm(action, state);
  if (state.ok) return <Alert tone="success">{t(state.message as MessageKey)}</Alert>;
  const d = state.data ?? {};
  return (
    <form {...keep} className="space-y-4" aria-label={t("site.contact.title")}>
      <FormError error={state.error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("site.contact.name")}>{(p) => <Input {...p} name="name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={d.name} />}</Field>
        <Field label={t("site.contact.email")}>{(p) => <Input {...p} name="email" type="email" required maxLength={254} autoComplete="email" defaultValue={d.email} />}</Field>
      </div>
      <Field label={t("site.contact.topic")}>{(p) => (
        <Select {...p} name="topic" defaultValue={d.topic || "general"}>
          {TOPICS.map((k) => <option key={k} value={k}>{t(`site.contact.topics.${k}`)}</option>)}
        </Select>
      )}</Field>
      <Field label={t("site.contact.message")}>{(p) => <Textarea {...p} name="message" rows={6} required minLength={10} maxLength={4000} defaultValue={d.message} />}</Field>
      {/* Honeypot (für Menschen unsichtbar) */}
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <Checkbox name="consent" required label={<>{t("site.contact.consent")} <Link href="/datenschutz" className="text-gold underline underline-offset-2">{t("marketing.footer.privacy")}</Link></>} />
      <Button type="submit" disabled={pending}>{t("site.contact.submit")}</Button>
    </form>
  );
}
