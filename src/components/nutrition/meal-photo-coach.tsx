"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { FormError } from "@/components/ui/form-message";
import { initialState } from "@/lib/action-state";
import { addMealPhotoCommentAction, deleteMealPhotoCommentAction } from "@/server/meal-photo-actions";

/** Kommentarfeld des Coaches unter einem Mahlzeitenfoto. */
export function MealPhotoCommentForm({ photoId }: { photoId: string }) {
  const { t } = useT();
  const [state, action, pending] = useActionState(addMealPhotoCommentAction, initialState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="photoId" value={photoId} />
      <FormError error={state.error} />
      {state.ok && state.message && <p role="status" className="text-sm text-success">{t(state.message as MessageKey)}</p>}
      <label className="sr-only" htmlFor={`mpc-${photoId}`}>{t("mealPhotos.commentLabel")}</label>
      <Textarea id={`mpc-${photoId}`} name="body" rows={2} maxLength={1000} required placeholder={t("mealPhotos.commentPlaceholder")} />
      <Button type="submit" size="sm" variant="secondary" loading={pending}>{t("mealPhotos.comment")}</Button>
    </form>
  );
}

export function DeleteMealPhotoCommentButton({ id }: { id: string }) {
  const { t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} aria-label={t("mealPhotos.deleteComment")} className="inline-flex size-8 items-center justify-center rounded text-fg-3 hover:bg-surface hover:text-fg"
      onClick={() => start(async () => { const r = await deleteMealPhotoCommentAction(id); if (r.ok) router.refresh(); })}>
      <Trash2 className="size-4" aria-hidden />
    </button>
  );
}
