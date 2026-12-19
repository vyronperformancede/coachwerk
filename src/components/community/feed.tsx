import { Ban, Flag, Pin } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { COMMUNITY_REACTIONS, REACTION_EMOJI, REPORT_REASONS } from "@/lib/community";
import type { FeedPost } from "@/server/community";
import {
  banMemberAction, blockMemberAction, closePollAction, createCommentAction, createPostAction, deleteContentAction, moderateAction, reportContentAction,
  toggleReactionAction, votePollAction,
} from "@/server/community-actions";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { CommunityMediaPicker } from "./media-picker";
import { CommunityMediaGallery } from "./media-gallery";

function Hidden({ v }: { v: Record<string, string> }) {
  return <>{Object.entries(v).map(([k, val]) => <input key={k} type="hidden" name={k} value={val} />)}</>;
}

async function ReportForm({ spaceId, target }: { spaceId: string; target: { postId: string } | { commentId: string } }) {
  const { t } = await getT();
  return (
    <details className="text-xs">
      <summary className="inline-flex cursor-pointer items-center gap-1 text-fg-3 hover:text-fg"><Flag className="size-3" aria-hidden />{t("community.report")}</summary>
      <ActionForm action={reportContentAction} submitLabel={t("community.sendReport")} hidden={{ spaceId, ...target }} variant="secondary" className="mt-2 max-w-sm">
        <Field label={t("community.reason")}>{(p) => (
          <Select {...p} name="reason" defaultValue="other">
            {REPORT_REASONS.map((r) => <option key={r} value={r}>{t(`community.reasons.${r}` as MessageKey)}</option>)}
          </Select>
        )}</Field>
        <Field label={t("community.reportNote")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="note" maxLength={500} />}</Field>
      </ActionForm>
    </details>
  );
}

async function BlockForm({ spaceId, target }: { spaceId: string; target: { postId: string } | { commentId: string } }) {
  const { t } = await getT();
  return (
    <details className="text-xs">
      <summary className="inline-flex cursor-pointer items-center gap-1 text-fg-3 hover:text-fg"><Ban className="size-3" aria-hidden />{t("community.block")}</summary>
      <ActionForm action={blockMemberAction} submitLabel={t("community.blockYes")} hidden={{ spaceId, ...target }} variant="secondary" className="mt-2 max-w-sm">
        <p className="text-sm text-fg-2">{t("community.blockConfirm")}</p>
      </ActionForm>
    </details>
  );
}

export async function CommunityFeed({ spaceId, posts, me, moderator, canPost, staff, tz }: {
  spaceId: string; posts: FeedPost[]; me: string; moderator: boolean; canPost: boolean; staff: boolean; tz: string;
}) {
  const { t, locale } = await getT();
  return (
    <div className="space-y-4">
      {canPost ? (
        <Card><CardBody>
          <ActionForm action={createPostAction} submitLabel={t("community.post")} hidden={{ spaceId }} resetOnSuccess>
            <Field label={t("community.newPost")} hint={t("community.postHint")}>{(p) => <Textarea {...p} name="body" maxLength={4000} />}</Field>
            <CommunityMediaPicker spaceId={spaceId} />
            {moderator && <Checkbox name="pinned" label={t("community.pinNew")} />}
            <details className="rounded-lg border border-line p-3">
              <summary className="cursor-pointer text-sm font-medium">{t("community.addPoll")}</summary>
              <div className="mt-3 space-y-3">
                <Field label={t("community.pollQuestion")} optionalLabel={t("common.optional")}>{(f) => <Input {...f} name="poll_question" maxLength={200} />}</Field>
                <Field label={t("community.pollOptions")} hint={t("community.pollOptionsHint")}>{(f) => <Textarea {...f} name="poll_options" className="min-h-20" />}</Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("community.pollDays")} optionalLabel={t("common.optional")}>{(f) => <Input {...f} type="number" name="poll_days" min={1} max={60} />}</Field>
                  <Checkbox name="poll_multiple" label={t("community.pollMultiple")} />
                </div>
              </div>
            </details>
          </ActionForm>
        </CardBody></Card>
      ) : <p className="text-sm text-fg-3">{t("community.staffOnlyHint")}</p>}

      {posts.length === 0 ? <EmptyState title={t("community.emptyFeed")} /> : posts.map((p) => {
        const own = p.author_id === me;
        return (
          <Card key={p.id} className={cn(p.hidden_at && "opacity-70")}>
            <CardBody className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{p.author_name}</span>
                {p.author_is_staff && <Badge tone="gold">{t("community.team")}</Badge>}
                {p.pinned && <Badge><Pin className="size-3" aria-hidden />{t("community.pinned")}</Badge>}
                {p.hidden_at && <Badge tone="danger">{t("community.hiddenBadge")}</Badge>}
                <span className="text-xs text-fg-3">{formatDateTime(p.created_at, locale, tz)}{p.edited_at ? ` · ${t("community.edited")}` : ""}</span>
              </div>
              {p.body && <p className="whitespace-pre-wrap break-words text-sm">{p.body}</p>}
              {p.media.length > 0 && <CommunityMediaGallery media={p.media} author={p.author_name} />}
              {p.poll && (
                <div className="space-y-2 rounded-lg border border-line p-3" data-testid="poll">
                  <p className="text-sm font-medium">{p.poll.question}</p>
                  <p className="text-xs text-fg-3">
                    {p.poll.multiple ? t("community.pollMultipleHint") : t("community.pollSingleHint")} · {t("community.pollVotes", { count: p.poll.total })}
                    {p.poll.closed ? ` · ${t("community.pollClosed")}` : ""}
                  </p>
                  {p.poll.options.map((o, i) => {
                    const r = p.poll!.results[i];
                    const pct = p.poll!.total ? Math.round((r.votes / p.poll!.total) * 100) : 0;
                    const label = <span className="relative flex w-full items-center justify-between gap-2"><span>{o}{r.mine ? " ✓" : ""}</span><span className="text-fg">{pct} %</span></span>;
                    const bar = <span aria-hidden className="absolute inset-y-0 left-0 rounded-lg bg-gold/15" style={{ width: `${pct}%` }} />;
                    return p.poll!.closed || p.hidden_at ? (
                      <div key={i} className="relative flex min-h-11 items-center overflow-hidden rounded-lg border border-line px-3 text-sm">{bar}{label}</div>
                    ) : (
                      <form key={i} action={votePollAction}>
                        <Hidden v={{ spaceId, pollId: p.poll!.id, option: String(i) }} />
                        <button type="submit" aria-pressed={r.mine}
                          className={cn("relative flex min-h-11 w-full items-center overflow-hidden rounded-lg border px-3 text-left text-sm", r.mine ? "border-gold" : "border-line hover:border-gold/60")}>
                          {bar}{label}
                        </button>
                      </form>
                    );
                  })}
                  {!p.poll.closed && (own || moderator) && (
                    <form action={closePollAction}><Hidden v={{ spaceId, pollId: p.poll.id }} />
                      <Button type="submit" variant="ghost" size="sm">{t("community.closePoll")}</Button></form>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {COMMUNITY_REACTIONS.map((k) => {
                  const r = p.reactions?.[k];
                  return (
                    <form key={k} action={toggleReactionAction}>
                      <Hidden v={{ spaceId, postId: p.id, kind: k }} />
                      <button type="submit" aria-pressed={r?.mine ?? false} aria-label={`${t(`community.reactions.${k}` as MessageKey)}${r?.count ? ` ${r.count}` : ""}`}
                        className={cn("inline-flex h-9 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-sm",
                          r?.mine ? "border-gold bg-gold/10 text-fg" : "border-line text-fg-2 hover:border-gold/60")}>
                        <span aria-hidden>{REACTION_EMOJI[k]}</span>{r?.count ? r.count : ""}
                      </button>
                    </form>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {(own || moderator) && (
                  <form action={deleteContentAction}><Hidden v={{ spaceId, postId: p.id }} />
                    <Button type="submit" variant="ghost" size="sm">{t("common.delete")}</Button></form>
                )}
                {moderator && (
                  <>
                    <form action={moderateAction}><Hidden v={{ spaceId, postId: p.id, op: p.hidden_at ? "unhide" : "hide" }} />
                      <Button type="submit" variant="ghost" size="sm">{p.hidden_at ? t("community.unhide") : t("community.hide")}</Button></form>
                    <form action={moderateAction}><Hidden v={{ spaceId, postId: p.id, op: p.pinned ? "unpin" : "pin" }} />
                      <Button type="submit" variant="ghost" size="sm">{p.pinned ? t("community.unpin") : t("community.pin")}</Button></form>
                    {!p.author_is_staff && p.author_id && (
                      <form action={banMemberAction}><Hidden v={{ spaceId, userId: p.author_id }} />
                        <Button type="submit" variant="ghost" size="sm">{t("community.ban")}</Button></form>
                    )}
                  </>
                )}
                {!own && !staff && <ReportForm spaceId={spaceId} target={{ postId: p.id }} />}
                {!own && !staff && !p.author_is_staff && p.author_id && <BlockForm spaceId={spaceId} target={{ postId: p.id }} />}
              </div>

              <div className="space-y-2 border-t border-line pt-3">
                {p.comments.map((c) => (
                  <div key={c.id} className={cn("rounded-lg bg-surface-2 px-3 py-2 text-sm", c.hidden_at && "opacity-70")}>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-fg-3">
                      <span className="font-medium text-fg">{c.author_name}</span>
                      {c.author_is_staff && <Badge tone="gold">{t("community.team")}</Badge>}
                      {c.hidden_at && <Badge tone="danger">{t("community.hiddenBadge")}</Badge>}
                      <span>{formatDateTime(c.created_at, locale, tz)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words">{c.body}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {(c.author_id === me || moderator) && (
                        <form action={deleteContentAction}><Hidden v={{ spaceId, commentId: c.id }} />
                          <Button type="submit" variant="ghost" size="sm">{t("common.delete")}</Button></form>
                      )}
                      {moderator && (
                        <form action={moderateAction}><Hidden v={{ spaceId, commentId: c.id, op: c.hidden_at ? "unhide" : "hide" }} />
                          <Button type="submit" variant="ghost" size="sm">{c.hidden_at ? t("community.unhide") : t("community.hide")}</Button></form>
                      )}
                      {c.author_id !== me && !staff && <ReportForm spaceId={spaceId} target={{ commentId: c.id }} />}
                      {c.author_id !== me && !staff && !c.author_is_staff && c.author_id && <BlockForm spaceId={spaceId} target={{ commentId: c.id }} />}
                    </div>
                  </div>
                ))}
                {!p.hidden_at && (
                  <ActionForm action={createCommentAction} submitLabel={t("community.comment")} hidden={{ spaceId, postId: p.id }} variant="secondary" resetOnSuccess>
                    <Field label={t("community.yourComment")}>{(f) => <Textarea {...f} name="body" required maxLength={2000} className="min-h-16" />}</Field>
                  </ActionForm>
                )}
              </div>
            </CardBody>
          </Card>
        );
      })}
    </div>
  );
}
