import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireSuperAdmin } from "@/server/auth";
import type { CoachReview } from "@/server/marketplace";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Field, Select, Textarea } from "@/components/ui/form";
import { ReviewItem } from "@/components/marketplace/reviews";
import { moderateReviewAction } from "./actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("reviews");

type Row = CoachReview & { coach: string; slug?: string; storedName?: string | null; showName?: boolean; reportedAt?: string; reportReason?: string; status?: string; note?: string | null; moderatedAt?: string };
const TONE = { approved: "success", rejected: "danger", removed: "danger", pending: "warning" } as const;

/** Prüfung von Coach-Bewertungen aus „Coach finden“ (vor Veröffentlichung und nach Meldung). */
export default async function AdminReviewsPage() {
  await requireSuperAdmin();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_list_reviews");
  const d = (data ?? { pending: [], reported: [], recent: [] }) as unknown as { pending: Row[]; reported: Row[]; recent: Row[] };
  const who = (r: Row) => r.storedName
    ? (r.showName ? t("marketplace.reviews.admin.name", { name: r.storedName }) : t("marketplace.reviews.admin.nameHidden", { name: r.storedName }))
    : t("marketplace.reviews.anonymous");
  const decide = (r: Row, options: ("approve" | "reject" | "keep" | "remove" | "remove_reply")[]) => (
    <ActionForm action={moderateReviewAction} submitLabel={t("common.save")} hidden={{ id: r.id }}>
      <Field label={t("marketplace.reviews.admin.decision")}>{(p) => (
        <Select {...p} name="decision" defaultValue={options[0]}>
          {options.map((o) => <option key={o} value={o}>{t(`marketplace.reviews.admin.${o === "remove_reply" ? "removeReply" : o}` as MessageKey)}</option>)}
        </Select>
      )}</Field>
      <Field label={t("marketplace.reviews.admin.note")} optionalLabel={t("common.optional")}>{(p) => <Textarea {...p} name="note" rows={2} maxLength={1000} />}</Field>
    </ActionForm>
  );
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t("marketplace.reviews.admin.title")} description={t("marketplace.reviews.admin.subtitle")} />
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("marketplace.reviews.admin.pending")}</h2>
        <p className="text-sm text-fg-3">{t("marketplace.reviews.admin.checklist")}</p>
        {d.pending.length === 0 ? <EmptyState title={t("marketplace.reviews.admin.empty")} /> : d.pending.map((r) => (
          <Card key={r.id}>
            <CardBody className="space-y-3" data-testid="review-moderation">
              <p className="text-xs text-fg-3">{t("marketplace.reviews.admin.coach", { coach: r.coach })} · {who(r)}</p>
              <ReviewItem review={r} coachName={r.coach} t={t} locale={locale} />
              {decide(r, ["approve", "reject"])}
            </CardBody>
          </Card>
        ))}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("marketplace.reviews.admin.reported")}</h2>
        {d.reported.length === 0 ? <EmptyState title={t("marketplace.reviews.admin.emptyReported")} /> : d.reported.map((r) => (
          <Card key={r.id}>
            <CardBody className="space-y-3" data-testid="review-report">
              <p className="text-xs text-fg-3">{t("marketplace.reviews.admin.coach", { coach: r.coach })} · {who(r)}{r.reportedAt && <> · {formatDate(r.reportedAt, locale)}</>}</p>
              <p className="rounded-lg border border-warning/50 p-2 text-sm">{t("marketplace.reviews.admin.reportReason", { reason: r.reportReason ?? "" })}</p>
              <ReviewItem review={r} coachName={r.coach} t={t} locale={locale} />
              {decide(r, r.reply ? ["keep", "remove", "remove_reply"] : ["keep", "remove"])}
            </CardBody>
          </Card>
        ))}
      </section>
      {d.recent.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{t("marketplace.reviews.admin.recent")}</h2>
          <ul className="divide-y divide-line rounded-lg border border-line">
            {d.recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>{r.coach} <span className="text-fg-3">· {"★".repeat(r.rating)}</span>{r.note && <span className="text-fg-3"> · {r.note}</span>}</span>
                <span className="flex items-center gap-2">
                  <Badge tone={TONE[(r.status ?? "pending") as keyof typeof TONE]}>{t(`marketplace.reviews.admin.status.${r.status ?? "pending"}` as MessageKey)}</Badge>
                  {r.moderatedAt && <span className="text-fg-3">{formatDate(r.moderatedAt, locale)}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
