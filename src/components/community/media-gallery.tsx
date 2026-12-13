"use client";

import { useRef, useState } from "react";
import { X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { FeedMedia } from "@/server/community";
import { cn } from "@/components/ui/cn";

/** Fotos/Videos eines Beitrags. Bilder öffnen sich groß in einem Dialog; Videos spielen direkt im Beitrag. */
export function CommunityMediaGallery({ media, author }: { media: FeedMedia[]; author: string }) {
  const { t } = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<FeedMedia | null>(null);
  const single = media.length === 1;
  const show = (m: FeedMedia) => { setOpen(m); dialog.current?.showModal(); };

  return (
    <>
      <div className={cn("grid gap-2", single ? "grid-cols-1" : "grid-cols-2")} data-testid="post-media">
        {media.map((m) => (
          <div key={m.id} className={cn("overflow-hidden rounded-lg border border-line bg-black", single ? "max-h-[32rem]" : "aspect-square")}>
            {m.kind === "image" ? (
              <button type="button" onClick={() => show(m)} className="block size-full" aria-label={t("community.media.imageAlt", { name: author })}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.url} alt={t("community.media.imageAlt", { name: author })} loading="lazy" decoding="async"
                  width={m.width ?? undefined} height={m.height ?? undefined}
                  className={cn("size-full", single ? "max-h-[32rem] object-contain" : "object-cover")} />
              </button>
            ) : (
              <video src={`${m.url}#t=0.1`} controls playsInline preload="metadata" aria-label={t("community.media.videoLabel", { name: author })}
                className={cn("size-full", single ? "max-h-[32rem] object-contain" : "object-cover")} />
            )}
          </div>
        ))}
      </div>
      <dialog ref={dialog} onClose={() => setOpen(null)} onClick={(e) => { if (e.target === dialog.current) dialog.current?.close(); }}
        className="m-auto max-h-[95vh] max-w-[95vw] bg-transparent p-0 backdrop:bg-black/80">
        {open && (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt={t("community.media.imageAlt", { name: author })} className="max-h-[95vh] max-w-[95vw] object-contain" />
            <button type="button" onClick={() => dialog.current?.close()} aria-label={t("common.close")}
              className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80">
              <X className="size-5" aria-hidden />
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
