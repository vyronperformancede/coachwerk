"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";

const MAX = 50 * 1024 * 1024;
const ACCEPT = "video/mp4,video/webm,video/quicktime";

/** Eigenes Übungsvideo hochladen (direkt in den privaten Speicher), ansehen, ersetzen, löschen. */
export function ExerciseVideoManager({ exerciseId, exerciseName, video, isLibrary, deleteAction }: {
  exerciseId: string; exerciseName: string; video: { id: string } | null; isLibrary: boolean;
  deleteAction: (form: FormData) => Promise<void>;
}) {
  const { t } = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok?: boolean; error?: string }>({});

  const upload = async (file: File) => {
    setMsg({});
    if (file.size > MAX) { setMsg({ error: "files.errorTooLarge" }); return; }
    const mime = (file.type || "").split(";")[0] || "video/mp4";
    const post = (body: unknown) => fetch("/api/exercise-videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    setProgress(0);
    const start = await post({ action: "start", exerciseId, size: file.size, mime }).catch(() => null);
    const s = await start?.json().catch(() => null);
    if (!start?.ok || !s?.url) { setProgress(null); setMsg({ error: s?.error ?? "files.errorUpload" }); return; }
    const ok = await new Promise<boolean>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", s.url);
      xhr.setRequestHeader("Content-Type", mime);
      xhr.setRequestHeader("x-upsert", "false");
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(e.loaded / e.total); };
      xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
      xhr.onerror = () => resolve(false);
      xhr.send(file);
    });
    const done = await post({ action: "complete", id: s.id }).catch(() => null);
    const d = await done?.json().catch(() => null);
    setProgress(null);
    if (input.current) input.current.value = "";
    if (!ok || !done?.ok) { setMsg({ error: d?.error ?? "files.errorUpload" }); return; }
    setMsg({ ok: true });
    router.refresh();
  };

  return (
    <div className="space-y-3" data-testid="exercise-video-manager">
      <p className="text-sm text-fg-2">{t("trainingTools.video.hint")}</p>
      {isLibrary && <p className="text-sm text-fg-3">{t("trainingTools.video.libraryHint")}</p>}
      {video ? (
        <video key={video.id} src={`/api/exercise-videos/${video.id}`} controls playsInline preload="metadata"
          aria-label={t("trainingTools.video.playerLabel", { name: exerciseName })}
          className="aspect-video w-full rounded-lg border border-line bg-black" />
      ) : <p className="text-sm text-fg-3">{t("trainingTools.video.none")}</p>}
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label={t("trainingTools.video.upload")} data-testid="exercise-video-input"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
      {progress !== null && (
        <div className="space-y-1" role="status">
          <div className="h-2 rounded-full bg-surface-2" role="progressbar" aria-label={t("trainingTools.video.uploading")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className="h-2 rounded-full bg-gold transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className="text-xs text-fg-2">{t("trainingTools.video.uploading")} {Math.round(progress * 100)} %</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" loading={progress !== null} onClick={() => input.current?.click()}>
          <Upload className="size-4" aria-hidden />{video ? t("trainingTools.video.replace") : t("trainingTools.video.upload")}
        </Button>
        {video && (
          <ConfirmButton label={t("trainingTools.video.remove")} question={t("trainingTools.video.removeConfirm")} onConfirm={async () => {
            const f = new FormData(); f.set("id", video.id); f.set("exerciseId", exerciseId);
            await deleteAction(f); router.refresh();
          }} />
        )}
        {msg.ok && <p role="status" className="text-sm text-success">{t("trainingTools.video.uploaded")}</p>}
        {msg.error && <p role="alert" className="text-sm text-danger">{t(msg.error as MessageKey)}</p>}
      </div>
      <p className="text-xs text-fg-3">{t("trainingTools.video.formats")}</p>
    </div>
  );
}
