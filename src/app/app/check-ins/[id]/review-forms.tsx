"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mic, Square, Upload } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { uploadFile } from "@/lib/files/upload-client";
import { addCheckinFeedbackAction, addMediaFeedbackAction, createTaskFromCheckinAction } from "../actions";
import { DictationButton } from "@/components/dictation/dictation-button";
import type { DictationMode } from "@/lib/dictation";

export function FeedbackComposer({ checkinId, clientId, dictation = "off", textOnly = false }: { checkinId: string; clientId: string; dictation?: DictationMode; textOnly?: boolean }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addCheckinFeedbackAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <div className="space-y-4 border-t border-line pt-4">
      <form ref={ref} action={action} className="space-y-2">
        <input type="hidden" name="checkinId" value={checkinId} />
        <FormError error={state.error} />
        <Field label={t("checkins.review.writeFeedback")}>{(p) => <Textarea {...p} ref={body} name="body" rows={4} maxLength={8000} required />}</Field>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <DictationButton target={body} mode={dictation} />
          <Button type="submit" loading={pending} className="ml-auto">{t("checkins.review.send")}</Button>
        </div>
      </form>
      {!textOnly && <AudioRecorder checkinId={checkinId} clientId={clientId} />}
      {!textOnly && <VideoUpload checkinId={checkinId} clientId={clientId} />}
    </div>
  );
}

function useMediaSubmit(checkinId: string, clientId: string) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const submit = (blob: Blob, kind: "audio" | "video", filename: string, onDone?: () => void) => {
    setError(undefined);
    start(async () => {
      const up = await uploadFile(blob, kind === "audio" ? "checkin_feedback_audio" : "checkin_feedback_video", clientId, filename);
      if ("error" in up) { setError(up.error); return; }
      const res = await addMediaFeedbackAction(checkinId, up.id, kind);
      if (!res.ok) { setError(res.error); return; }
      onDone?.();
      router.refresh();
    });
  };
  return { error, pending, submit };
}

function AudioRecorder({ checkinId, clientId }: { checkinId: string; clientId: string }) {
  const { t } = useT();
  const { error, pending, submit } = useMediaSubmit(checkinId, clientId);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string>();
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((tr) => tr.stop()), []);

  const startRec = async () => {
    setLocalError(undefined);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) { setLocalError("checkins.review.noRecorder"); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const b = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
        setBlob(b);
        setPreview(URL.createObjectURL(b));
      };
      rec.start();
      recorder.current = rec;
      setSeconds(0);
      setRecording(true);
    } catch {
      setLocalError("checkins.review.micDenied");
    }
  };
  const stopRec = () => { recorder.current?.stop(); setRecording(false); };
  const discard = () => { setBlob(null); setPreview(null); };

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{t("checkins.review.audio")}</p>
      {(localError || error) && <p role="alert" className="text-sm text-danger">{t((localError ?? error) as MessageKey)}</p>}
      {!blob && !recording && <Button variant="secondary" size="sm" onClick={startRec}><Mic className="size-4" aria-hidden />{t("checkins.review.record")}</Button>}
      {recording && (
        <div className="flex items-center gap-3">
          <span role="status" className="text-sm text-danger">{t("checkins.review.recording", { seconds })}</span>
          <Button variant="secondary" size="sm" onClick={stopRec}><Square className="size-4" aria-hidden />{t("checkins.review.stop")}</Button>
        </div>
      )}
      {blob && preview && (
        <div className="space-y-2">
          <audio controls src={preview} className="w-full" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={discard}>{t("checkins.review.discard")}</Button>
            <Button size="sm" loading={pending} onClick={() => submit(blob, "audio", "feedback.webm", discard)}>{t("checkins.review.sendAudio")}</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function VideoUpload({ checkinId, clientId }: { checkinId: string; clientId: string }) {
  const { t } = useT();
  const { error, pending, submit } = useMediaSubmit(checkinId, clientId);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1">
      {error && <p role="alert" className="text-sm text-danger">{t(error as MessageKey)}</p>}
      <input ref={input} type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" id={`video-${checkinId}`}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) submit(f, "video", f.name, () => { if (input.current) input.current.value = ""; }); }} />
      <Button variant="secondary" size="sm" loading={pending} onClick={() => input.current?.click()}><Upload className="size-4" aria-hidden />{t("checkins.review.video")}</Button>
      <p className="text-xs text-fg-3">{t("checkins.review.videoHint")}</p>
    </div>
  );
}

export function TaskFromCheckinForm({ checkinId }: { checkinId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(createTaskFromCheckinAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="checkinId" value={checkinId} />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <Field label={t("checkins.review.taskTitle")}>{(p) => <Input {...p} name="title" maxLength={200} required />}</Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("checkins.review.taskFor")}>{(p) => (
          <Select {...p} name="audience" defaultValue="team">
            <option value="team">{t("checkins.review.taskForTeam")}</option>
            <option value="client">{t("checkins.review.taskForClient")}</option>
          </Select>
        )}</Field>
        <Field label={t("checkins.review.taskDue")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} type="date" name="due" />}</Field>
      </div>
      <div className="flex justify-end"><Button type="submit" variant="secondary" loading={pending}>{t("common.create")}</Button></div>
    </form>
  );
}
