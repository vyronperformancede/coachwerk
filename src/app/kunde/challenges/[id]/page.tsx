import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { progressPct } from "@/lib/challenges";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { addEntryAction, deleteEntryAction, joinChallengeAction, leaveChallengeAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("challenge");

export default async function ClientChallengePage({ params }: PageProps<"/kunde/challenges/[id]">) {
  const { id } = await params;
  const { clientId, firstName } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: c } = await supabase.from("challenges").select("id, title, description, metric, custom_unit, target, starts_on, ends_on, status, leaderboard").eq("id", id).neq("status", "draft").maybeSingle();
  if (!c) notFound();
  const [{ data: me }, { data: board }, { data: entries }] = await Promise.all([
    supabase.from("challenge_participants").select("alias, show_name").eq("challenge_id", id).eq("client_id", clientId).maybeSingle(),
    supabase.rpc("challenge_leaderboard", { p_challenge: id }),
    c.metric === "custom" ? supabase.from("challenge_entries").select("id, entry_date, value").eq("challenge_id", id).eq("client_id", clientId).order("entry_date", { ascending: false }) : Promise.resolve({ data: [] }),
  ]);
  const unit = c.metric === "custom" ? c.custom_unit : t(`challenges.units.${c.metric}` as MessageKey);
  const mine = (board ?? []).find((r) => r.is_me);
  const value = Number(mine?.value ?? 0);
  const pct = progressPct(value, c.target ? Number(c.target) : null);
  const today = new Date().toISOString().slice(0, 10);
  const maxDate = c.ends_on < today ? c.ends_on : today;
  const showBoard = c.leaderboard !== "off" && me && (board ?? []).some((r) => r.rank !== null);

  return (
    <div className="space-y-6">
      <Link href="/kunde/challenges" className="text-sm text-fg-2 hover:text-gold">← {t("clientChallenges.title")}</Link>
      <PageHeader title={c.title} description={c.description ?? undefined} />
      <Card><CardBody className="space-y-2 text-sm">
        <p><span className="text-fg-3">{t("challenges.metric")}: </span>{t(`challenges.metrics.${c.metric}` as MessageKey)}{c.metric === "custom" ? ` (${c.custom_unit})` : ""}</p>
        <p><span className="text-fg-3">{t("challenges.period")}: </span>{formatDate(c.starts_on, locale)} – {formatDate(c.ends_on, locale)}</p>
        <p className="text-xs text-fg-3">{c.metric === "custom" ? t("clientChallenges.customHint") : t("clientChallenges.autoHint")}</p>
      </CardBody></Card>

      {me ? (
        <>
          <Card>
            <CardHeader title={t("clientChallenges.myProgress")} />
            <CardBody className="space-y-3">
              <p className="text-3xl font-semibold text-gold">{formatNumber(value, locale, 0)} <span className="text-base font-normal text-fg-2">{unit}</span></p>
              {pct !== null && (
                <div>
                  <div className="h-2 rounded-full bg-surface-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("clientChallenges.myProgress")}>
                    <div className="h-2 rounded-full bg-gold" style={{ width: `${pct}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-fg-3">{t("clientChallenges.ofTarget", { pct, target: formatNumber(Number(c.target), locale, 0), unit: unit ?? "" })}</p>
                </div>
              )}
            </CardBody>
          </Card>

          {c.metric === "custom" && c.status === "active" && today >= c.starts_on && (
            <Card>
              <CardHeader title={t("clientChallenges.addEntry")} />
              <CardBody className="space-y-4">
                <ActionForm action={addEntryAction} submitLabel={t("common.save")} hidden={{ id }} resetOnSuccess>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t("clientChallenges.date")}>{(p) => <Input {...p} type="date" name="entry_date" required min={c.starts_on} max={maxDate} defaultValue={maxDate} />}</Field>
                    <Field label={t("clientChallenges.value", { unit: c.custom_unit ?? "" })}>{(p) => <Input {...p} type="number" name="value" required min={0.01} max={100000} step="any" />}</Field>
                  </div>
                </ActionForm>
                {!!entries?.length && (
                  <ul className="divide-y divide-line text-sm">
                    {entries.map((e) => (
                      <li key={e.id} className="flex items-center justify-between py-2">
                        <span>{formatDate(e.entry_date, locale)} · {formatNumber(Number(e.value), locale, 2)} {c.custom_unit}</span>
                        <form action={deleteEntryAction}><input type="hidden" name="id" value={e.id} /><input type="hidden" name="challengeId" value={id} />
                          <Button type="submit" variant="ghost" size="sm">{t("common.delete")}</Button></form>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          )}

          {showBoard && (
            <Card>
              <CardHeader title={t("challenges.ranking")} description={c.leaderboard === "anonymous" ? t("clientChallenges.anonymousHint") : t("clientChallenges.namesHint")} />
              <CardBody>
                <ol className="divide-y divide-line">
                  {(board ?? []).map((r, i) => (
                    <li key={i} className={cn("flex items-center justify-between gap-2 py-2 text-sm", r.is_me && "font-semibold text-gold")}>
                      <span><span className="mr-2 inline-block w-8 text-fg-3">#{r.rank}</span>{r.label ?? t("clientChallenges.participant")}{r.is_me ? ` (${t("clientChallenges.you")})` : ""}</span>
                      <span>{formatNumber(Number(r.value), locale, 0)} {unit}</span>
                    </li>
                  ))}
                </ol>
              </CardBody>
            </Card>
          )}

          <Card><CardHeader title={t("clientChallenges.settings")} /><CardBody className="space-y-4">
            <ActionForm action={joinChallengeAction} submitLabel={t("common.save")} hidden={{ id }} variant="secondary">
              <Field label={t("clientChallenges.alias")} hint={t("clientChallenges.aliasHint")}>{(p) => <Input {...p} name="alias" required minLength={2} maxLength={40} defaultValue={me.alias} />}</Field>
              {c.leaderboard === "names" && <Checkbox name="show_name" defaultChecked={me.show_name} label={t("clientChallenges.showName")} />}
            </ActionForm>
            <form action={leaveChallengeAction}><input type="hidden" name="id" value={id} />
              <Button type="submit" variant="ghost">{t("clientChallenges.leave")}</Button></form>
          </CardBody></Card>
        </>
      ) : c.status === "active" ? (
        <Card><CardHeader title={t("clientChallenges.joinTitle")} description={t("clientChallenges.joinHint")} /><CardBody>
          <ActionForm action={joinChallengeAction} submitLabel={t("clientChallenges.join")} hidden={{ id }}>
            <Field label={t("clientChallenges.alias")} hint={t("clientChallenges.aliasHint")}>{(p) => <Input {...p} name="alias" required minLength={2} maxLength={40} defaultValue={firstName ?? ""} />}</Field>
            {c.leaderboard === "names" && <Checkbox name="show_name" label={t("clientChallenges.showName")} />}
          </ActionForm>
        </CardBody></Card>
      ) : <p className="text-sm text-fg-3">{t("clientChallenges.ended")}</p>}
    </div>
  );
}
