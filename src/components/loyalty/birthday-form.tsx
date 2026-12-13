"use client";
import { useT } from "@/i18n/client";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Input } from "@/components/ui/form";
import { setOwnBirthDateAction } from "@/server/birthday-actions";

/** Geburtstag in den Kunden-Einstellungen (freiwillig, leer lassen = löschen). */
export function BirthdayForm({ value }: { value: string | null }) {
  const { t } = useT();
  return (
    <ActionForm action={setOwnBirthDateAction} submitLabel={t("common.save")} variant="secondary">
      <Field label={t("clients.birthDate")} optionalLabel={t("common.optional")}>
        {(p) => <Input {...p} name="birth_date" type="date" min="1900-01-01" max={new Date().toISOString().slice(0, 10)} defaultValue={value ?? ""} data-testid="birth-date" />}
      </Field>
    </ActionForm>
  );
}
