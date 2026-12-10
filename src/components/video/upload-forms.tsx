"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { directUpload } from "@/lib/files/direct-upload";
import type { ActionState } from "@/lib/action-state";
import { createAnalysisAction, setCompareVideoAction } from "@/app/app/videos/actions";
import { requestAnalysisAction } from "@/app/kunde/videos/actions";

const MAX = 50 * 1024 * 1024;
const ACCEPT = "video/mp4,video/webm,video/quicktime";

function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="space-y-1" role="status">
      <div className="h-2 rounded-full bg-surface-2" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
        <div className="h-2 rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
      <p className="text-xs text-fg-2">{label} {Math.round(value * 100)} %</p>
    </div>
  );
}

function useUpload() {
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (file: File | null, clientId: string | undefined, then: (fileId: string) => Promise<ActionState>) => {
    setError(null);
    if (!file || !file.size) { setError("videoAnalysis.errors.noFile"); return; }
    if (file.size > MAX) { setError("files.errorTooLarge"); return; }
    setProgress(0);
    const up = await directUpload(file, { scope: "analysis_video", clientId, onProgress: setProgress });
    if (!up.ok) { setError(up.error); setProgress(null); return; }
    const res = await then(up.id);
    setProgress(null);
    if (!res.ok) setError(res.error ?? "errors.generic");
    return res;
  };
  return { progress, error, run };
}

export function NewAnalysisForm({ clients, defaultClientId }: { clients: { id: string; name: string }[]; defaultClientId?: string }) {
  const { t } = useT();
  const router = useRouter();
  const { progress, error, run } = useUpload();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const clientId = String(f.get("clientId") ?? "");
    const title = String(f.get("title") ?? "").trim();
    const res = await run(f.get("video") as File | null, clientId, (fileId) => createAnalysisAction({ clientId, title, videoFileId: fileId }));
    if (res?.ok && res.data?.id) router.push(`/app/videoanalyse/${res.data.id}`);
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
      <Field label={t("videoAnalysis.client")}>{(p) => (
        <Select {...p} name="clientId" required defaultValue={defaultClientId ?? ""}>
          <option value="" disabled>{t("videoAnalysis.chooseClient")}</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      )}</Field>
      <Field label={t("videoAnalysis.title")}>{(p) => <Input {...p} name="title" required maxLength={160} defaultValue={t("videoAnalysis.defaultTitle")} />}</Field>
      <Field label={t("videoAnalysis.video")} hint={t("videoAnalysis.videoHint")}>{(p) => <Input {...p} type="file" name="video" accept={ACCEPT} required className="py-2" />}</Field>
      {progress != null ? <Progress value={progress} label={t("videoAnalysis.uploading")} /> : <Button type="submit">{t("videoAnalysis.create")}</Button>}
    </form>
  );
}

export function CompareVideoForm({ analysisId, clientId, hasCompare }: { analysisId: string; clientId: string; hasCompare: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const { progress, error, run } = useUpload();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await run(new FormData(e.currentTarget).get("video") as File | null, clientId, (fileId) => setCompareVideoAction({ id: analysisId, fileId }));
    if (res?.ok) router.refresh();
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
      <Field label={t("videoAnalysis.compareVideo")} hint={t("videoAnalysis.compareHint")}>{(p) => <Input {...p} type="file" name="video" accept={ACCEPT} required className="py-2" />}</Field>
      {progress != null ? <Progress value={progress} label={t("videoAnalysis.uploading")} /> : (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" variant="secondary">{hasCompare ? t("videoAnalysis.replaceCompare") : t("videoAnalysis.addCompare")}</Button>
          {hasCompare && <Button type="button" size="sm" variant="ghost" loading={busy} onClick={async () => { setBusy(true); await setCompareVideoAction({ id: analysisId, fileId: null }); setBusy(false); router.refresh(); }}>{t("videoAnalysis.removeCompare")}</Button>}
        </div>
      )}
    </form>
  );
}

export function RequestAnalysisForm() {
  const { t } = useT();
  const router = useRouter();
  const { progress, error, run } = useUpload();
  const [done, setDone] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const title = String(f.get("title") ?? "").trim(), note = String(f.get("note") ?? "").trim();
    const res = await run(f.get("video") as File | null, undefined, (fileId) => requestAnalysisAction({ title, note, videoFileId: fileId }));
    if (res?.ok) { setDone(true); form.reset(); router.refresh(); }
  };
  return (
    <form onSubmit={submit} className="space-y-3">
      {error && <Alert tone="danger">{t(error as MessageKey)}</Alert>}
      {done && <Alert tone="success">{t("clientVideos.requested")}</Alert>}
      <Field label={t("clientVideos.requestTitle")}>{(p) => <Input {...p} name="title" required maxLength={160} placeholder={t("clientVideos.requestTitlePlaceholder")} />}</Field>
      <Field label={t("clientVideos.note")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="note" maxLength={2000} rows={2} />}</Field>
      <Field label={t("videoAnalysis.video")} hint={t("videoAnalysis.videoHint")}>{(p) => <Input {...p} type="file" name="video" accept={ACCEPT} required className="py-2" />}</Field>
      {progress != null ? <Progress value={progress} label={t("videoAnalysis.uploading")} /> : <Button type="submit">{t("clientVideos.send")}</Button>}
    </form>
  );
}
