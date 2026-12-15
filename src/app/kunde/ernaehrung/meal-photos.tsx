"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, MessageCircle, Send, Trash2, X } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Select, Textarea } from "@/components/ui/form";
import { downscaleImage } from "@/lib/files/downscale-image";
import { uploadFile } from "@/lib/files/upload-client";
import { MEAL_SLOTS, type MealSlot } from "@/lib/validation/nutrition";
import { addMealPhotoAction, addMealPhotoReplyAction, deleteMealPhotoAction, deleteMealPhotoCommentAction, updateMealPhotoAction } from "@/server/meal-photo-actions";

export interface MealPhotoComment { id: string; body: string; is_staff: boolean; mine: boolean; created_at: string }
export interface MealPhoto { id: string; file_id: string; slot: MealSlot; note: string | null; created_at: string; comments: MealPhotoComment[] }

/** Kamera-Knopf je Mahlzeit: Foto aufnehmen oder aus der Mediathek wählen, verkleinern, hochladen, verknüpfen. */
export function MealPhotoButton({ slot, slotName, date, onError, onDone }: {
  slot: MealSlot; slotName: string; date: string; onError: (key: string) => void; onDone: (key: string) => void;
}) {
  const { t } = useT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handle(file: File) {
    setBusy(true);
    try {
      if (!navigator.onLine) { onError("diary.offline"); return; }
      const blob = await downscaleImage(file);
      const up = await uploadFile(blob, "meal_photo", undefined, "meal.jpg");
      if ("error" in up) { onError(up.error); return; }
      const r = await addMealPhotoAction({ fileId: up.id, date, slot, note: "" });
      if (!r.ok) { onError(r.error); return; }
      onDone("mealPhotos.added");
      router.refresh();
    } catch {
      onError("files.errorUpload");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden data-testid={`meal-photo-input-${slot}`}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void handle(f); }} />
      <button type="button" onClick={() => input.current?.click()} disabled={busy} aria-label={busy ? t("mealPhotos.uploading") : t("mealPhotos.add", { slot: slotName })}
        className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line text-fg-2 hover:border-gold hover:text-gold disabled:opacity-60">
        {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Camera className="size-5" aria-hidden />}
      </button>
    </>
  );
}

/** Vorschaubilder einer Mahlzeit; Tippen öffnet das Foto mit Notiz und Kommentaren. */
export function MealPhotoStrip({ photos, slotName, date, onOpen }: { photos: MealPhoto[]; slotName: string; date: string; onOpen: (p: MealPhoto) => void }) {
  const { t } = useT();
  if (!photos.length) return null;
  return (
    <ul className="flex flex-wrap gap-2 border-t border-line px-4 py-3" data-testid="meal-photo-strip">
      {photos.map((p) => {
        const staff = p.comments.filter((c) => c.is_staff).length;
        return (
          <li key={p.id}>
            <button type="button" onClick={() => onOpen(p)} aria-label={t("mealPhotos.open", { slot: slotName })}
              className="relative block size-20 overflow-hidden rounded-lg border border-line hover:border-gold">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/files/${p.file_id}`} alt={t("mealPhotos.photoAlt", { slot: slotName, date })} loading="lazy" className="size-full object-cover" />
              {p.comments.length > 0 && (
                <span className={`absolute bottom-1 right-1 flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${staff ? "bg-gold text-on-gold" : "bg-black/70 text-white"}`}>
                  <MessageCircle className="size-3" aria-hidden />{p.comments.length}
                  <span className="sr-only">{t("mealPhotos.commentCount", { count: p.comments.length })}</span>
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Großansicht: Mahlzeit/Notiz ändern, Kommentare lesen und beantworten, Foto löschen. */
export function MealPhotoDialog({ photo, date, canChat, onClose }: { photo: MealPhoto | null; date: string; canChat: boolean; onClose: () => void }) {
  const { t } = useT();
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [slot, setSlot] = useState<MealSlot>("other");
  const [note, setNote] = useState("");
  const [reply, setReply] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState<{ tone: "warning" | "success"; key: string } | null>(null);
  const [pending, start] = useTransition();

  const photoId = photo?.id ?? null;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (photoId && !d.open) d.showModal();
    if (!photoId && d.open) d.close();
  }, [photoId]);
  // Formular nur beim Wechsel des Fotos zurücksetzen (nicht bei jeder Aktualisierung nach dem Speichern)
  const [formFor, setFormFor] = useState<string | null>(null);
  if (photo && formFor !== photo.id) {
    setFormFor(photo.id); setSlot(photo.slot); setNote(photo.note ?? ""); setReply(""); setConfirmDelete(false); setMsg(null);
  } else if (!photo && formFor !== null) setFormFor(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) => start(async () => {
    setMsg(null);
    try {
      const r = await fn();
      if (!r.ok) { setMsg({ tone: "warning", key: r.error ?? "errors.generic" }); return; }
      setMsg({ tone: "success", key: success });
      after?.();
      router.refresh();
    } catch { setMsg({ tone: "warning", key: "diary.offline" }); }
  });

  const slotName = (s: MealSlot) => t(`nutrition.slots.${s}` as MessageKey);
  const changed = photo && (slot !== photo.slot || note.trim() !== (photo.note ?? ""));

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="meal-photo-title"
      className="m-auto max-h-[92dvh] w-[min(560px,calc(100vw-1rem))] rounded-xl border border-line bg-surface p-0 text-fg backdrop:bg-black/70">
      {photo && (
        <>
          <div className="flex items-center justify-between gap-2 border-b border-line p-4">
            <h2 id="meal-photo-title" className="min-w-0 truncate font-semibold">{t("mealPhotos.title")} · {slotName(photo.slot)}</h2>
            <button type="button" onClick={() => ref.current?.close()} className="flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2" aria-label={t("common.close")}><X className="size-5" aria-hidden /></button>
          </div>
          <div className="space-y-4 p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/files/${photo.file_id}`} alt={t("mealPhotos.photoAlt", { slot: slotName(photo.slot), date })} className="max-h-[50dvh] w-full rounded-lg bg-surface-2 object-contain" />
            {msg && <Alert tone={msg.tone}>{t(msg.key as MessageKey)}</Alert>}

            <section aria-labelledby="meal-photo-comments" className="space-y-2">
              <h3 id="meal-photo-comments" className="text-sm font-medium">{t("mealPhotos.comments")}</h3>
              {photo.comments.length === 0 ? (
                canChat && <p className="text-sm text-fg-3">{t("mealPhotos.noComments")}</p>
              ) : (
                <ul className="space-y-2">
                  {photo.comments.map((c) => (
                    <li key={c.id} className={`rounded-lg p-3 text-sm ${c.is_staff ? "border border-gold/40 bg-gold/5" : "bg-surface-2"}`}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-fg-3">
                        <span className={c.is_staff ? "font-medium text-gold" : ""}>{c.is_staff ? t("mealPhotos.coach") : t("mealPhotos.you")}</span>
                        {c.mine && (
                          <button type="button" className="inline-flex size-8 items-center justify-center rounded hover:bg-surface" aria-label={t("mealPhotos.deleteComment")} disabled={pending}
                            onClick={() => run(() => deleteMealPhotoCommentAction(c.id), "mealPhotos.saved")}>
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        )}
                      </div>
                      <p className="whitespace-pre-line break-words">{c.body}</p>
                    </li>
                  ))}
                </ul>
              )}
              {canChat && (
                <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) run(() => addMealPhotoReplyAction({ photoId: photo.id, body: reply }), "mealPhotos.commentSent", () => setReply("")); }}>
                  <label className="sr-only" htmlFor="meal-photo-reply">{t("mealPhotos.replyLabel")}</label>
                  <Textarea id="meal-photo-reply" rows={2} maxLength={1000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t("mealPhotos.replyPlaceholder")} className="flex-1" />
                  <Button type="submit" size="sm" disabled={!reply.trim()} loading={pending} aria-label={t("mealPhotos.send")}><Send className="size-4" aria-hidden /></Button>
                </form>
              )}
            </section>

            <form className="space-y-2 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); run(() => updateMealPhotoAction({ id: photo.id, slot, note }), "mealPhotos.saved"); }}>
              <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
                <div>
                  <label className="mb-1 block text-xs text-fg-3" htmlFor="meal-photo-slot">{t("mealPhotos.meal")}</label>
                  <Select id="meal-photo-slot" value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)}>
                    {MEAL_SLOTS.map((s) => <option key={s} value={s}>{slotName(s)}</option>)}
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-fg-3" htmlFor="meal-photo-note">{t("mealPhotos.note")}</label>
                  <Textarea id="meal-photo-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("mealPhotos.notePlaceholder")} />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="submit" size="sm" variant="secondary" disabled={!changed} loading={pending}>{t("mealPhotos.saveChanges")}</Button>
                {confirmDelete ? (
                  <Button type="button" size="sm" variant="danger" loading={pending} onClick={() => run(() => deleteMealPhotoAction(photo.id), "mealPhotos.deleted", () => ref.current?.close())}>
                    <Trash2 className="size-4" aria-hidden />{t("mealPhotos.deleteConfirm")}
                  </Button>
                ) : (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDelete(true)}><Trash2 className="size-4" aria-hidden />{t("mealPhotos.delete")}</Button>
                )}
              </div>
            </form>
            <p className="text-xs text-fg-3">{canChat ? t("mealPhotos.privacyCoach") : t("mealPhotos.privacySelf")}</p>
          </div>
        </>
      )}
    </dialog>
  );
}
