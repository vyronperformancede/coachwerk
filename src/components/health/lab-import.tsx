"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Sparkles, Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { directUpload } from "@/lib/files/direct-upload";
import { LabInfo } from "./lab-info";
import { formatLabRange, formatNum, parseLabRange, parseLabValue, type LabDraft } from "@/lib/ai/lab-prompt";
import { discardLabReportAction, extractLabReportAction, saveExtractedLabResultsAction } from "@/server/lab-ai-actions";

interface Row { id: number; include: boolean; marker: string; value: string; unit: string; range: string }

const MAX_EDGE = 2400;

/** Fotos im Browser verkleinern und neu kodieren (entfernt Metadaten wie Standort, spart Upload-Zeit). */
async function prepareImage(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    return blob ?? file;
  } catch {
    return file;
  }
}

/**
 * Laborbefund hochladen und per KI auslesen lassen. Ergebnis ist nur ein Vorschlag im Browser;
 * gespeichert wird erst nach Prüfung und Klick auf „Geprüft – Werte speichern“.
 */
export function LabImport({ locale, today }: { locale: string; today: string }) {
  const { t } = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [fileId, setFileId] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [measuredOn, setMeasuredOn] = useState(today);
  const [labName, setLabName] = useState("");
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [reading, startReading] = useTransition();
  const [saving, startSaving] = useTransition();

  const reset = () => { setFileId(null); setRows(null); setProgress(null); setLabName(""); setMeasuredOn(today); if (input.current) input.current.value = ""; };

  const fromDraft = (d: LabDraft) => {
    setRows(d.rows.map((r, i) => ({
      id: i, include: true, marker: r.marker, unit: r.unit ?? "",
      value: r.value != null ? formatNum(r.value, locale) : (r.value_text ?? ""), range: formatLabRange(r, locale),
    })));
    if (d.measuredOn) setMeasuredOn(d.measuredOn);
    setLabName(d.labName ?? "");
  };

  const upload = async (file: File) => {
    setError(undefined); setSaved(false); setRows(null);
    const blob = file.type.startsWith("image/") ? await prepareImage(file) : file;
    setProgress(0);
    const up = await directUpload(blob, { scope: "lab_report", onProgress: setProgress });
    setProgress(null);
    if (!up.ok) { setError(up.error); return; }
    setFileId(up.id);
    startReading(async () => {
      const res = await extractLabReportAction(up.id);
      if (!res.ok) { setError(res.error); return; }
      fromDraft(res.draft);
    });
  };

  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs?.map((r) => (r.id === id ? { ...r, ...patch } : r)) ?? null);

  const save = () => {
    if (!rows) return;
    setError(undefined);
    const chosen = rows.filter((r) => r.include && r.marker.trim());
    if (!chosen.length) { setError("health.ai.errors.nothingSelected"); return; }
    startSaving(async () => {
      const res = await saveExtractedLabResultsAction({
        fileId, measured_on: measuredOn, lab_name: labName.trim() || null,
        rows: chosen.map((r) => ({ marker: r.marker.trim(), unit: r.unit.trim() || null, ...parseLabValue(r.value), ...parseLabRange(r.range) })),
      });
      if (!res.ok) { setError(res.error ?? "errors.generic"); return; }
      setSaved(true); reset();
      router.refresh();
    });
  };

  const discard = () => {
    const id = fileId;
    reset(); setError(undefined);
    if (id) startSaving(async () => { await discardLabReportAction(id); });
  };

  const busy = progress !== null || reading;
  return (
    <div className="space-y-4" data-testid="lab-import">
      <p className="text-sm text-fg-2">{t("health.ai.intro")}</p>
      {!rows && (
        <div className="flex flex-wrap items-center gap-3">
          <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" id="lab-import-file"
            data-testid="lab-import-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} disabled={busy} />
          <Button type="button" onClick={() => input.current?.click()} loading={busy}>
            <FileUp className="size-4" aria-hidden />{t("health.ai.choose")}
          </Button>
          {progress !== null && <span className="text-sm text-fg-3" role="status">{t("health.ai.uploading", { percent: Math.round(progress * 100) })}</span>}
          {reading && <span className="text-sm text-fg-3" role="status"><Sparkles className="mr-1 inline size-4" aria-hidden />{t("health.ai.reading")}</span>}
        </div>
      )}
      {error && <Alert tone="warning">{t(error as MessageKey)}</Alert>}
      {saved && <Alert tone="success">{t("health.ai.saved")}</Alert>}
      {rows && (
        <div className="space-y-4" data-testid="lab-import-review">
          <Alert tone="warning">{t("health.ai.reviewHint")}</Alert>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("health.fields.date")} hint={t("health.ai.dateHint")}>{(p) => <Input {...p} type="date" required max={today} value={measuredOn} onChange={(e) => setMeasuredOn(e.target.value)} />}</Field>
            <Field label={t("health.fields.lab")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} maxLength={120} value={labName} onChange={(e) => setLabName(e.target.value)} />}</Field>
          </div>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {rows.map((r) => (
              <li key={r.id} className="grid grid-cols-[auto_1fr_1fr] gap-x-3 p-3 sm:grid-cols-[auto_2fr_1fr_1fr_1.5fr] sm:items-end" data-testid="lab-import-row">
                <div className="row-span-3 pt-6 sm:row-span-1 sm:pt-0">
                  <Checkbox label={<span className="sr-only">{t("health.ai.include", { marker: r.marker })}</span>} checked={r.include} onChange={(e) => update(r.id, { include: e.target.checked })} />
                </div>
                <div className="col-span-2 flex items-end gap-1 sm:col-span-1">
                  <div className="min-w-0 flex-1">
                    <Field label={t("health.fields.marker")}>{(p) => <Input {...p} maxLength={80} value={r.marker} onChange={(e) => update(r.id, { marker: e.target.value })} disabled={!r.include} />}</Field>
                  </div>
                  <span className="pb-1.5"><LabInfo marker={r.marker} /></span>
                </div>
                <Field label={t("health.fields.value")}>{(p) => <Input {...p} maxLength={80} value={r.value} onChange={(e) => update(r.id, { value: e.target.value })} disabled={!r.include} />}</Field>
                <Field label={t("health.fields.unit")}>{(p) => <Input {...p} maxLength={20} value={r.unit} onChange={(e) => update(r.id, { unit: e.target.value })} disabled={!r.include} />}</Field>
                <div className="col-span-2 sm:col-span-1">
                  <Field label={t("health.reference")}>{(p) => <Input {...p} maxLength={80} value={r.range} placeholder={t("health.ai.rangePlaceholder")} onChange={(e) => update(r.id, { range: e.target.value })} disabled={!r.include} />}</Field>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" onClick={discard} disabled={saving}><Trash2 className="size-4" aria-hidden />{t("health.ai.discard")}</Button>
            <Button type="button" onClick={save} loading={saving}>{t("health.ai.save", { count: rows.filter((r) => r.include).length })}</Button>
          </div>
        </div>
      )}
      <p className="text-xs text-fg-3">{t("health.ai.privacyNote")}</p>
    </div>
  );
}
