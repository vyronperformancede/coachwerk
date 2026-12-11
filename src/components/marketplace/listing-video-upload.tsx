"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/client";
import { LISTING_VIDEO_BUCKET, LISTING_VIDEO_MAX_BYTES, LISTING_VIDEO_MAX_SECONDS, LISTING_VIDEO_TYPES } from "@/lib/marketplace";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { confirmListingVideoAction } from "@/app/app/steckbrief/actions";

/** Länge eines lokalen Videos aus den Metadaten (ohne Upload). */
function videoDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(v.duration); };
    v.onerror = () => { URL.revokeObjectURL(url); resolve(Number.NaN); };
    v.src = url;
  });
}

/** Vorstellungsvideo direkt in den privaten Speicher laden (umgeht das Größenlimit der Serverfunktionen). */
export function ListingVideoUpload({ organizationId }: { organizationId: string }) {
  const { t } = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "success" | "danger"; key: string } | null>(null);

  async function upload() {
    const file = input.current?.files?.[0];
    if (!file) return;
    setMsg(null);
    const ext = LISTING_VIDEO_TYPES[file.type];
    if (!ext) return setMsg({ tone: "danger", key: "marketplace.listing.errors.type" });
    if (file.size > LISTING_VIDEO_MAX_BYTES) return setMsg({ tone: "danger", key: "marketplace.listing.errors.tooLarge" });
    const seconds = await videoDuration(file);
    if (!Number.isFinite(seconds)) return setMsg({ tone: "danger", key: "marketplace.listing.errors.type" });
    if (seconds > LISTING_VIDEO_MAX_SECONDS + 1) return setMsg({ tone: "danger", key: "marketplace.listing.errors.tooLong" });
    setBusy(true);
    try {
      const path = `${organizationId}/video-${crypto.randomUUID()}.${ext}`;
      const { error } = await createClient().storage.from(LISTING_VIDEO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
      if (error) return setMsg({ tone: "danger", key: "marketplace.listing.errors.upload" });
      const res = await confirmListingVideoAction(path);
      if (res.error) return setMsg({ tone: "danger", key: res.error });
      setMsg({ tone: "success", key: res.message ?? "marketplace.listing.videoSaved" });
      if (input.current) input.current.value = "";
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      {msg && <Alert tone={msg.tone}>{t(msg.key as MessageKey)}</Alert>}
      <label className="block text-sm">
        <span className="sr-only">{t("marketplace.listing.chooseFile")}</span>
        <input ref={input} type="file" accept="video/mp4,video/webm,video/quicktime" className="block w-full text-sm text-fg-2 file:mr-3 file:rounded-md file:border-0 file:bg-bg-2 file:px-3 file:py-2 file:text-fg" data-testid="listing-video-input" />
      </label>
      <Button type="button" variant="secondary" loading={busy} onClick={upload}>{busy ? t("marketplace.listing.uploading") : t("marketplace.listing.uploadVideo")}</Button>
    </div>
  );
}
