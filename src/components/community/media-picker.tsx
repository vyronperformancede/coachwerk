"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Play, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { COMMUNITY_MEDIA_TYPES, MAX_POST_MEDIA } from "@/lib/community";
import { MAX_BYTES } from "@/lib/files/sniff";

interface Item { key: string; id?: string; preview: string; kind: "image" | "video"; progress: number; error?: string }

const MAX_EDGE = 2048;

/** Bild im Browser verkleinern und neu kodieren – entfernt dabei EXIF-/Standortdaten. */
async function reencodeImage(file: File): Promise<{ blob: Blob; width: number; height: number } | null> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ? { blob, width: canvas.width, height: canvas.height } : null;
  } catch {
    return null;
  }
}

async function post(body: unknown) {
  const res = await fetch("/api/community/media", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  const data = await res?.json().catch(() => null);
  return { ok: Boolean(res?.ok), data: data as { id?: string; url?: string; error?: string } | null };
}

/**
 * Fotos/Videos für einen Community-Beitrag: lädt direkt in den privaten Speicher und schreibt die
 * fertigen IDs in ein verstecktes Feld "media". Solange etwas hochlädt, verhindert ein Pflichtfeld das Absenden.
 */
export function CommunityMediaPicker({ spaceId }: { spaceId: string }) {
  const { t } = useT();
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const guard = useRef<HTMLInputElement>(null);
  const busy = items.some((i) => !i.id && !i.error);

  // Formular nach erfolgreichem Absenden geleert → Auswahl zurücksetzen (Medien gehören jetzt zum Beitrag)
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const onReset = () => { setItems((prev) => { prev.forEach((i) => URL.revokeObjectURL(i.preview)); return []; }); setNotice(null); };
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);
  useEffect(() => { guard.current?.setCustomValidity(busy ? t("community.media.waitUpload") : ""); }, [busy, t]);

  const update = (key: string, patch: Partial<Item>) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  async function upload(file: File) {
    const key = crypto.randomUUID();
    const isVideo = file.type.startsWith("video/");
    const item: Item = { key, preview: URL.createObjectURL(file), kind: isVideo ? "video" : "image", progress: 0 };
    setItems((prev) => [...prev, item]);
    let blob: Blob = file, width: number | undefined, height: number | undefined;
    if (!isVideo) {
      const img = await reencodeImage(file);
      if (!img) return update(key, { error: "community.media.errorType" });
      ({ blob, width, height } = img);
    }
    const mime = (blob.type || "").split(";")[0].toLowerCase();
    const type = COMMUNITY_MEDIA_TYPES[mime as keyof typeof COMMUNITY_MEDIA_TYPES];
    if (!type) return update(key, { error: "community.media.errorType" });
    if (blob.size > MAX_BYTES[type.kind]) return update(key, { error: "community.media.errorSize" });
    const start = await post({ action: "start", spaceId, size: blob.size, mime, width, height });
    if (!start.ok || !start.data?.url || !start.data.id) return update(key, { error: start.data?.error ?? "community.media.failed" });
    const id = start.data.id;
    const ok = await new Promise<boolean>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", start.data!.url!);
      xhr.setRequestHeader("Content-Type", mime);
      xhr.setRequestHeader("x-upsert", "false");
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) update(key, { progress: e.loaded / e.total }); };
      xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
      xhr.onerror = () => resolve(false);
      xhr.send(blob);
    });
    if (!ok) { await post({ action: "discard", id }); return update(key, { error: "community.media.failed" }); }
    const done = await post({ action: "complete", id });
    if (!done.ok) return update(key, { error: done.data?.error ?? "community.media.failed" });
    update(key, { id, progress: 1 });
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    const free = MAX_POST_MEDIA - items.filter((i) => !i.error).length;
    setNotice(files.length > free ? t("community.media.tooMany") : null);
    files.slice(0, Math.max(0, free)).forEach((f) => void upload(f));
  }

  function remove(item: Item) {
    if (item.id) void post({ action: "discard", id: item.id });
    URL.revokeObjectURL(item.preview);
    setItems((prev) => prev.filter((i) => i.key !== item.key));
  }

  const ready = items.filter((i) => i.id).map((i) => i.id!);
  const full = items.filter((i) => !i.error).length >= MAX_POST_MEDIA;
  return (
    <div ref={root} className="space-y-2">
      <input type="hidden" name="media" value={ready.join(",")} />
      <input ref={guard} tabIndex={-1} aria-hidden className="sr-only" value={busy ? "" : "ok"} required readOnly />
      {items.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {items.map((i) => (
            <li key={i.key} className="relative aspect-square overflow-hidden rounded-lg border border-line bg-surface-2">
              {i.kind === "image"
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={i.preview} alt="" className="size-full object-cover" />
                : <video src={i.preview} muted playsInline className="size-full object-cover" />}
              {i.kind === "video" && <Play className="absolute left-2 top-2 size-4 text-white drop-shadow" aria-hidden />}
              {!i.id && !i.error && (
                <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-black/60 px-2 py-1 text-xs text-white">
                  <Loader2 className="size-3 animate-spin" aria-hidden />{t("community.media.uploading", { percent: Math.round(i.progress * 100) })}
                </span>
              )}
              {i.error && <span role="alert" className="absolute inset-x-0 bottom-0 bg-danger/90 px-2 py-1 text-xs text-white">{t(i.error as MessageKey)}</span>}
              <button type="button" onClick={() => remove(i)} aria-label={t("community.media.remove")}
                className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80">
                <X className="size-4" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm hover:border-gold/60 ${full ? "pointer-events-none opacity-50" : ""}`}>
        <ImagePlus className="size-4" aria-hidden />{t("community.media.add")}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,video/mp4,video/quicktime,video/webm" multiple
          className="sr-only" onChange={onPick} disabled={full} data-testid="community-media-input" />
      </label>
      <p className="text-xs text-fg-3">{t("community.media.hint")}</p>
      {notice && <p role="status" className="text-xs text-warning">{notice}</p>}
    </div>
  );
}
