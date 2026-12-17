import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { isoDateInTz } from "@/server/training";
import { loadCycleState } from "@/server/cycle-sync";
import { CyclePhaseCard } from "@/components/cycle/phase-card";
import { loadRecoveryState } from "@/server/recovery";
import { RecoveryCard } from "@/components/recovery/recovery-card";
import { formatSleep } from "@/lib/recovery/score";

export const generateMetadata = () => pageMetadata("sharedHealthData");

/** Nur lesend: Daten, die der Kunde diesem Teammitglied ausdrücklich freigegeben hat (RLS erzwingt die Freigabe). */
export default async function SharedHealthPage({ params }: PageProps<"/app/kunden/[id]/gesundheit">) {
  await requireStaff();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name, organization_id").eq("id", id).maybeSingle();
  if (!client) notFound();
  const [{ data: lab }, { data: cycle }] = await Promise.all([
    supabase.from("lab_results").select("id, measured_on, marker, value, value_text, unit, ref_low, ref_high, ref_text, lab_name, notes, file_id").eq("client_id", id).order("marker").order("measured_on", { ascending: false }).limit(500),
    supabase.from("cycle_entries").select("id, entry_date, flow, symptoms, wellbeing, notes").eq("client_id", id).order("entry_date", { ascending: false }).limit(120),
  ]);
  // Phase nur, wenn die Kundin den Zyklus freigegeben hat (RLS auf Einstellungen und Einträgen)
  const cycleState = cycle?.length ? await loadCycleState(id, client.organization_id, isoDateInTz(new Date())) : null;
  // Erholung nur mit Freigabe des Kunden (RLS auf Einstellungen und Werten)
  const today = isoDateInTz(new Date());
  const recovery = await loadRecoveryState(id, today);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={`/app/kunden/${id}`} className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{[client.first_name, client.last_name].filter(Boolean).join(" ")}</Link>
      <PageHeader title={t("health.staffTitle")} description={t("health.staffSubtitle")} />
      <Alert tone="warning">{t("health.staffDisclaimer")}</Alert>
      {!lab?.length && !cycle?.length && !recovery && <p className="text-sm text-fg-3">{t("health.nothingShared")}</p>}
      {!!lab?.length && (
        <Card>
          <CardHeader title={t("health.labTitle")} />
          <CardBody className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-fg-3"><tr><th className="py-1 pr-3 font-medium">{t("health.fields.marker")}</th><th className="pr-3 font-medium">{t("health.fields.date")}</th><th className="pr-3 font-medium">{t("health.fields.value")}</th><th className="pr-3 font-medium">{t("health.reference")}</th><th className="font-medium">{t("health.fields.notes")}</th></tr></thead>
              <tbody className="divide-y divide-line">
                {lab.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3">{r.marker}</td><td className="pr-3">{formatDate(r.measured_on, locale)}</td>
                    <td className="pr-3">{r.value ?? r.value_text} {r.unit ?? ""}</td>
                    <td className="pr-3 text-fg-3">{r.ref_text ?? (r.ref_low != null || r.ref_high != null ? `${r.ref_low ?? "…"} – ${r.ref_high ?? "…"}` : "–")}</td>
                    <td className="text-fg-3">{r.notes ?? ""}{r.file_id && <a href={`/api/files/${r.file_id}`} className="ml-1 text-gold underline">{t("health.report")}</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}
      {cycleState && (
        <div className="space-y-2">
          <CyclePhaseCard state={cycleState} audience="coach" />
          <p className="text-xs text-fg-3">
            {t("cycleSync.coach.adaptTraining", { state: t(cycleState.settings.adapt_training && cycleState.settings.sync_consent_at ? "cycleSync.coach.on" : "cycleSync.coach.off") })}
            {" · "}
            {t("cycleSync.coach.adaptNutrition", { state: cycleState.settings.adapt_nutrition && cycleState.settings.sync_consent_at ? `+${cycleState.settings.luteal_kcal} kcal` : t("cycleSync.coach.off") })}
          </p>
          <p className="text-xs text-fg-3">{t("cycleSync.coach.hint")}</p>
        </div>
      )}
      {!!cycle?.length && (
        <Card>
          <CardHeader title={t("health.cycleTitle")} />
          <CardBody>
            <ul className="divide-y divide-line text-sm">
              {cycle.map((e) => (
                <li key={e.id} className="py-2">{formatDate(e.entry_date, locale)} · {[e.flow ? t(`health.flows.${e.flow}` as MessageKey) : null, e.wellbeing ? t(`health.wellbeing.${e.wellbeing}` as MessageKey) : null, ...(e.symptoms ?? [])].filter(Boolean).join(" · ")}{e.notes ? ` · ${e.notes}` : ""}</li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
      {recovery && (
        <div className="space-y-2" data-testid="recovery-shared">
          <h2 className="text-lg font-semibold">{t("recovery.coach.title")}</h2>
          <RecoveryCard state={recovery} date={today} audience="coach" />
          <p className="text-xs text-fg-3">{t("recovery.coach.adapt", { state: t(recovery.settings.adapt_training ? "recovery.coach.on" : "recovery.coach.off") })}</p>
          {recovery.logs.length > 0 && (
            <Card>
              <CardBody className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-fg-3"><tr><th className="py-1 pr-3 font-medium">{t("recovery.coach.table.date")}</th><th className="pr-3 font-medium">{t("recovery.metrics.sleep")}</th><th className="pr-3 font-medium">{t("recovery.metrics.rhr")}</th><th className="font-medium">{t("recovery.metrics.hrv")}</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {[...recovery.logs].reverse().slice(0, 14).map((l) => (
                      <tr key={l.log_date}>
                        <td className="py-2 pr-3">{formatDate(l.log_date, locale)}</td>
                        <td className="pr-3">{l.sleep_minutes != null ? formatSleep(l.sleep_minutes) : "–"}</td>
                        <td className="pr-3">{l.resting_hr != null ? t("recovery.units.bpm", { value: l.resting_hr }) : "–"}</td>
                        <td>{l.hrv_ms != null ? t("recovery.units.ms", { value: l.hrv_ms }) : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardBody>
            </Card>
          )}
          <p className="text-xs text-fg-3">{t("recovery.coach.hint")}</p>
        </div>
      )}
    </div>
  );
}
