"use client";

import { useState, useTransition } from "react";
import { ThumbsUp } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { cn } from "@/components/ui/cn";
import { deleteBannerAction, deleteWishAdminAction, recordPayoutAction, setAbActiveAction, deleteAbAction } from "@/server/admin-growth-actions";
import { deleteOwnWishAction, toggleWishVoteAction } from "@/server/wishes-actions";

export function VoteButton({ id, voted: initialVoted, votes: initialVotes, disabled }: { id: string; voted: boolean; votes: number; disabled?: boolean }) {
  const { t } = useT();
  const [state, setState] = useState({ voted: initialVoted, votes: initialVotes });
  const [busy, start] = useTransition();
  return (
    <button type="button" disabled={disabled || busy} aria-pressed={state.voted}
      onClick={() => start(async () => { const r = await toggleWishVoteAction(id); if (r) setState(r); })}
      className={cn("inline-flex min-h-11 min-w-16 flex-col items-center justify-center rounded-lg border px-2 py-1 text-xs transition",
        state.voted ? "border-gold bg-gold/10 text-gold" : "border-line text-fg-2 hover:border-gold/60", disabled && "opacity-60")}
      aria-label={state.voted ? t("adminGrowth.wishes.voted") : t("adminGrowth.wishes.vote")}>
      <ThumbsUp className="size-4" aria-hidden />
      <span className="font-semibold">{state.votes}</span>
    </button>
  );
}

export function DeleteOwnWish({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("adminGrowth.wishes.withdraw")} question={t("adminGrowth.confirmDelete")} onConfirm={() => deleteOwnWishAction(id)} />;
}

export function DeleteBanner({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("adminGrowth.banners.delete")} question={t("adminGrowth.confirmDelete")} onConfirm={() => deleteBannerAction(id)} />;
}

export function DeleteWishAdmin({ id }: { id: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("adminGrowth.wishesAdmin.delete")} question={t("adminGrowth.confirmDelete")} variant="danger" onConfirm={() => deleteWishAdminAction(id)} />;
}

export function PayoutButton({ partner, month }: { partner: string; month: string }) {
  const { t } = useT();
  return <ConfirmButton label={t("adminGrowth.partnerAdmin.markPaid")} question={t("adminGrowth.partnerAdmin.payoutQuestion", { month })} variant="secondary" onConfirm={() => recordPayoutAction(partner, month)} />;
}

export function AbControls({ abKey, active, ended }: { abKey: string; active: boolean; ended: boolean }) {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {!ended && (
        <Button size="sm" variant={active ? "secondary" : "primary"} loading={busy}
          onClick={() => start(async () => { const r = await setAbActiveAction(abKey, !active); setError(r.error ?? null); })}>
          {active ? t("adminGrowth.ab.stop") : t("adminGrowth.ab.start")}
        </Button>
      )}
      {!active && <ConfirmButton label={t("adminGrowth.ab.delete")} question={t("adminGrowth.confirmDelete")} variant="danger" onConfirm={() => deleteAbAction(abKey)} />}
      {error && <p role="alert" className="w-full text-xs text-danger">{t(error as MessageKey)}</p>}
    </div>
  );
}
