import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { loadWishes, type WishRow } from "@/server/admin-growth";
import { createWishAction } from "@/server/wishes-actions";
import { ActionForm } from "@/components/ui/action-form";
import { Input, Textarea } from "@/components/ui/form";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { DeleteOwnWish, VoteButton } from "./buttons";

const TONE = { new: "neutral", open: "info", planned: "gold", done: "success", declined: "danger" } as const;

/** Wunschliste: neuen Wunsch einreichen, abstimmen, Status verfolgen (Coaches und Nutzer getrennt). */
export async function WishesBoard({ audience, userId }: { audience: "coach" | "user"; userId: string }) {
  const { t, locale } = await getT();
  const { wishes, voted } = await loadWishes(audience, userId);
  const mine = wishes.filter((w) => w.user_id === userId && (w.status === "new" || w.status === "declined"));
  const sections = [
    { key: "open", rows: wishes.filter((w) => w.status === "open") },
    { key: "planned", rows: wishes.filter((w) => w.status === "planned") },
    { key: "done", rows: wishes.filter((w) => w.status === "done") },
  ] as const;
  const item = (w: WishRow) => (
    <li key={w.id}>
      <Card>
        <CardBody className="flex gap-3">
          <VoteButton id={w.id} voted={voted.has(w.id)} votes={w.votes} disabled={w.status === "done" || w.status === "new" || w.status === "declined"} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-fg">{w.title}</p>
              <Badge tone={TONE[w.status]}>{t(`adminGrowth.wishes.statuses.${w.status}`)}</Badge>
            </div>
            {w.body && <p className="whitespace-pre-line text-sm text-fg-2">{w.body}</p>}
            {w.admin_note && <p className="text-sm text-fg-2"><span className="font-medium text-gold">{t("adminGrowth.wishes.teamNote")}</span> {w.admin_note}</p>}
            <p className="text-xs text-fg-3">{formatDate(w.created_at, locale)}{w.status === "new" && ` · ${t("adminGrowth.wishes.newHint")}`}</p>
            {w.status === "new" && w.user_id === userId && <DeleteOwnWish id={w.id} />}
          </div>
        </CardBody>
      </Card>
    </li>
  );
  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20 lg:pb-0">
      <PageHeader title={t("adminGrowth.wishes.title")} description={t("adminGrowth.wishes.lead")} />
      <Card data-testid="wish-form">
        <CardBody>
          <h2 className="mb-3 font-semibold">{t("adminGrowth.wishes.formTitle")}</h2>
          <ActionForm action={createWishAction} submitLabel={t("adminGrowth.wishes.submit")} resetOnSuccess>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.wishes.wishTitle")}</span>
              <Input name="title" required minLength={5} maxLength={120} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{t("adminGrowth.wishes.body")}</span>
              <Textarea name="body" rows={3} maxLength={1000} />
            </label>
          </ActionForm>
        </CardBody>
      </Card>
      {mine.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">{t("adminGrowth.wishes.sections.mine")}</h2>
          <ul className="space-y-2">{mine.map(item)}</ul>
        </section>
      )}
      {sections.every((s) => s.rows.length === 0) ? <EmptyState title={t("adminGrowth.wishes.empty")} /> : sections.map((s) => s.rows.length > 0 && (
        <section key={s.key} className="space-y-2">
          <h2 className="font-semibold">{t(`adminGrowth.wishes.sections.${s.key}`)}</h2>
          <ul className="space-y-2" data-testid={`wishes-${s.key}`}>{s.rows.map(item)}</ul>
        </section>
      ))}
    </div>
  );
}
