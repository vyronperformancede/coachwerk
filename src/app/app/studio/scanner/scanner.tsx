"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, CameraOff, CheckCircle2, XCircle } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { checkInAction, type CheckInResult } from "../actions";

interface DetectedBarcode { rawValue: string }
interface BarcodeDetectorLike { detect(source: CanvasImageSource): Promise<DetectedBarcode[]> }
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

/** QR-Scanner (Kamera über BarcodeDetector, sonst Handscanner/Eingabe). Jeder Code ist ein Einmal-Token. */
export function Scanner({ locations, classes, initialLocation, initialClass }: {
  locations: { id: string; name: string }[]; classes: { id: string; label: string; location_id: string }[];
  initialLocation: string; initialClass: string;
}) {
  const { t } = useT();
  const [location, setLocation] = useState(initialLocation);
  const [classId, setClassId] = useState(initialClass);
  const [result, setResult] = useState<CheckInResult | null>(null);
  const [camera, setCamera] = useState<"off" | "on" | "unsupported" | "denied">("off");
  const [pending, start] = useTransition();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastRef = useRef<string>("");
  const inputRef = useRef<HTMLInputElement>(null);

  const submit = (payload: string) => {
    if (!payload || !location) return;
    start(async () => setResult(await checkInAction(payload, location, classId)));
  };

  const stop = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setCamera("off");
  };

  const startCamera = async () => {
    const Ctor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) { setCamera("unsupported"); inputRef.current?.focus(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); }
      setCamera("on");
    } catch {
      setCamera("denied");
    }
  };

  useEffect(() => {
    if (camera !== "on") return;
    const Ctor = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Ctor) return;
    const detector = new Ctor({ formats: ["qr_code"] });
    const timer = setInterval(async () => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      try {
        const codes = await detector.detect(v);
        const raw = codes[0]?.rawValue;
        if (raw && raw !== lastRef.current) { lastRef.current = raw; submit(raw); }
      } catch { /* einzelner Frame nicht lesbar */ }
    }, 400);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- submit liest aktuelle Auswahl über Closure bei jedem Intervall neu
  }, [camera, location, classId]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((tr) => tr.stop()), []);

  const visibleClasses = classes.filter((c) => c.location_id === location);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("studio.fields.location")}>{(p) => (
          <Select {...p} value={location} onChange={(e) => { setLocation(e.target.value); setClassId(""); }}>
            {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        )}</Field>
        <Field label={t("studio.fields.class")}>{(p) => (
          <Select {...p} value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">{t("studio.freeVisit")}</option>
            {visibleClasses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        )}</Field>
      </div>

      <div className="space-y-2">
        {camera === "on"
          ? <Button type="button" variant="secondary" onClick={stop}><CameraOff className="size-4" aria-hidden />{t("studio.cameraStop")}</Button>
          : <Button type="button" variant="secondary" onClick={startCamera}><Camera className="size-4" aria-hidden />{t("studio.cameraStart")}</Button>}
        <p className="text-xs text-fg-3">{t("studio.cameraHint")}</p>
        {camera === "unsupported" && <p role="status" className="text-sm text-warning">{t("studio.cameraUnsupported")}</p>}
        {camera === "denied" && <p role="status" className="text-sm text-warning">{t("studio.cameraDenied")}</p>}
        <video ref={videoRef} muted playsInline aria-label={t("studio.cameraPreview")} className={camera === "on" ? "aspect-square w-full max-w-sm rounded-xl bg-black object-cover" : "hidden"} />
      </div>

      <form onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); submit(String(f.get("payload") ?? "")); e.currentTarget.reset(); }} className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1"><Field label={t("studio.manualCode")} hint={t("studio.manualHint")}>{(p) => <Input {...p} ref={inputRef} name="payload" autoComplete="off" />}</Field></div>
        <Button type="submit" loading={pending}>{t("studio.checkIn")}</Button>
      </form>

      <div aria-live="polite" data-testid="checkin-result">
        {result && (result.ok
          ? <p className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 p-3 text-sm"><CheckCircle2 className="size-5 text-success" aria-hidden />{t(`studio.checkedIn.${result.kind}` as MessageKey, { name: result.name })}</p>
          : <p className="flex items-center gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-sm"><XCircle className="size-5 text-danger" aria-hidden />{t(result.error as MessageKey)}</p>)}
      </div>
    </div>
  );
}
