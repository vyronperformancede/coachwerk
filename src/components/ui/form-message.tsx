"use client";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Alert } from "./feedback";

/** Zeigt einen Fehler-/Erfolgsschlüssel aus einem ActionState übersetzt an. */
export function FormError({ error }: { error?: string }) {
  const { t } = useT();
  if (!error) return null;
  return <Alert tone="danger">{t(error as MessageKey)}</Alert>;
}

export function useFieldError(fieldErrors?: Record<string, string>) {
  const { t } = useT();
  return (field: string) => (fieldErrors?.[field] ? t(fieldErrors[field] as MessageKey) : undefined);
}
