import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { formatDateTime } from "@/i18n/format";

export interface AnamnesisRow {
  goals: string; experience: string; training_days: number | null; available_times: string | null; facilities: string[];
  equipment: string | null; nutrition_preferences: string | null; restrictions: string | null; health_consent_at: string | null;
  submitted_at: string; updated_at: string;
}

/** Anzeige des Anamnesebogens (Team und Kunde). Gesundheitsangaben nur, wenn freiwillig mit Einwilligung gemacht. */
export async function AnamnesisView({ data }: { data: AnamnesisRow | null }) {
  const { t, locale } = await getT();
  if (!data) return <p className="text-sm text-fg-3">{t("anamnesis.notSubmitted")}</p>;
  const rows: [string, string | null][] = [
    [t("anamnesis.goals"), data.goals],
    [t("anamnesis.experience"), t(`anamnesis.experiences.${data.experience}` as MessageKey)],
    [t("anamnesis.trainingDays"), data.training_days === null ? null : String(data.training_days)],
    [t("anamnesis.availableTimes"), data.available_times],
    [t("anamnesis.facilities"), data.facilities.length ? data.facilities.map((f) => t(`anamnesis.facilityOptions.${f}` as MessageKey)).join(", ") : null],
    [t("anamnesis.equipment"), data.equipment],
    [t("anamnesis.nutrition"), data.nutrition_preferences],
    [t("anamnesis.restrictions"), data.restrictions],
  ];
  return (
    <div className="space-y-3 text-sm">
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label}><dt className="text-xs text-fg-3">{label}</dt><dd className="whitespace-pre-wrap">{value || "–"}</dd></div>
        ))}
      </dl>
      {data.health_consent_at && <p className="text-xs text-fg-3">{t("anamnesis.consentGiven", { date: formatDateTime(data.health_consent_at, locale) })}</p>}
      <p className="text-xs text-fg-3">{t("anamnesis.submittedOn", { date: formatDateTime(data.updated_at, locale) })}</p>
    </div>
  );
}
