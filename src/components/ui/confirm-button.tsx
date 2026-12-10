"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { Button } from "./button";

/** Zweistufige Bestätigung ohne Browser-Dialog: erster Klick zeigt Rückfrage, zweiter führt aus. */
export function ConfirmButton({ label, question, confirmLabel, onConfirm, variant = "ghost", size = "sm" }: {
  label: ReactNode; question: ReactNode; confirmLabel?: ReactNode; onConfirm: () => Promise<unknown>;
  variant?: "ghost" | "secondary" | "danger"; size?: "sm" | "md";
}) {
  const { t } = useT();
  const [asking, setAsking] = useState(false);
  const [busy, start] = useTransition();
  if (!asking) return <Button variant={variant} size={size} onClick={() => setAsking(true)}>{label}</Button>;
  return (
    <span role="group" className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span className="text-fg-2">{question}</span>
      <Button variant="danger" size="sm" loading={busy} onClick={() => start(async () => { await onConfirm(); setAsking(false); })}>{confirmLabel ?? t("common.confirm")}</Button>
      <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>{t("common.cancel")}</Button>
    </span>
  );
}
