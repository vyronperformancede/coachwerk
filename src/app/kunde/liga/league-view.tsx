"use client";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Crown } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { daysLeft, LEAGUE_POINTS, leagueZone, LEAGUE_TIERS, nicknameValid, tierKey } from "@/lib/together/league";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input } from "@/components/ui/form";
import { cn } from "@/components/ui/cn";
import { joinLeagueAction, leaveLeagueAction } from "./actions";

export interface LeagueRow { rank: number; nickname: string; points: number; me: boolean }
export interface LeagueLast { weekStart: string; tier: number; points: number; rank: number; size: number; outcome: "up" | "stay" | "down" }
export interface LeagueBoard {
  joined: boolean; last: LeagueLast | null; nickname?: string; tier?: number; coachPool?: boolean;
  weekStart?: string; rows?: LeagueRow[]; myPoints?: number;
}

const TIER_COLOR = ["#b0793f", "#c0c6cc", "#d4af37", "#7fd1d8", "#a98bff"];

function NicknameForm({ initial, submitLabel }: { initial: string; submitLabel: string }) {
  const { t } = useT();
  const [nick, setNick] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
      e.preventDefault();
      setError(null);
      start(async () => { const r = await joinLeagueAction(nick); if (!r.ok) setError(t(r.error as MessageKey)); });
    }}>
      <div className="min-w-48 flex-1">
        <Field label={t("together.league.nickname")} hint={t("together.league.nicknameHint")} error={error ?? undefined}>
          {(p) => <Input {...p} value={nick} maxLength={24} onChange={(e) => setNick(e.target.value)} data-testid="league-nickname" />}
        </Field>
      </div>
      <Button type="submit" loading={busy} disabled={!nicknameValid(nick) || nick.trim() === initial}>{submitLabel}</Button>
    </form>
  );
}

function HowPoints() {
  const { t } = useT();
  return (
    <Card>
      <CardHeader title={t("together.league.howTitle")} />
      <CardBody>
        <ul className="space-y-1 text-sm text-fg-2">
          {(Object.keys(LEAGUE_POINTS) as (keyof typeof LEAGUE_POINTS)[]).map((k) => (
            <li key={k}>{t(`together.league.how.${k}` as MessageKey, { n: LEAGUE_POINTS[k] })}</li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

export function LeagueView({ board, today }: { board: LeagueBoard; today: string }) {
  const { t } = useT();
  const last = board.last && (
    <Alert tone={board.last.outcome === "down" ? "warning" : "success"} title={t("together.league.lastTitle")}>
      {t(`together.league.last.${board.last.outcome}` as MessageKey, { rank: board.last.rank, size: board.last.size, points: board.last.points })}
    </Alert>
  );
  if (!board.joined) {
    return (
      <div className="space-y-4">
        {last}
        <div className="flex flex-wrap gap-2" aria-hidden>
          {LEAGUE_TIERS.map((k, i) => (
            <span key={k} className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 text-xs" style={{ color: TIER_COLOR[i] }}>
              <Crown className="size-3.5" />{t(`together.league.tiers.${k}` as MessageKey)}
            </span>
          ))}
        </div>
        <Card>
          <CardHeader title={t("together.league.joinTitle")} description={t("together.league.privacy")} />
          <CardBody><NicknameForm initial="" submitLabel={t("together.league.join")} /></CardBody>
        </Card>
        <HowPoints />
      </div>
    );
  }
  const tier = board.tier ?? 1;
  const rows = board.rows ?? [];
  const left = daysLeft(board.weekStart ?? today, today);
  return (
    <div className="space-y-4">
      {last}
      <Card>
        <CardBody className="flex flex-wrap items-center gap-4" data-testid="league-head">
          <span className="grid size-14 place-items-center rounded-full border-2" style={{ borderColor: TIER_COLOR[tier - 1], color: TIER_COLOR[tier - 1] }}>
            <Crown className="size-7" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold">{t("together.league.tierLabel", { tier: t(`together.league.tiers.${tierKey(tier)}` as MessageKey) })}</p>
            <p className="text-sm text-fg-2">{t("together.league.myPoints", { n: board.myPoints ?? 0 })}</p>
          </div>
          <span className="basis-full text-sm text-fg-3 sm:basis-auto">{left <= 1 ? t("together.league.daysLeftOne") : t("together.league.daysLeft", { n: left })}</span>
        </CardBody>
      </Card>
      <Card>
        <CardBody className="p-0">
          <table className="w-full table-fixed text-sm" data-testid="league-table">
            <thead className="text-left text-xs text-fg-3">
              <tr><th className="w-16 px-4 py-2 font-medium">{t("together.league.rank")}</th><th className="py-2 font-medium">{t("together.league.player")}</th><th className="w-20 px-4 py-2 text-right font-medium">{t("together.league.points")}</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const zone = leagueZone(r.rank, rows.length, tier, r.points);
                return (
                  <tr key={r.rank} className={cn("border-t border-line", r.me && "bg-gold/10")}>
                    <td className="px-4 py-2">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        {r.rank}
                        {zone === "up" && <ArrowUp className="size-3.5 text-success" aria-label={t("together.league.zoneUp")} />}
                        {zone === "down" && <ArrowDown className="size-3.5 text-danger" aria-label={t("together.league.zoneDown")} />}
                      </span>
                    </td>
                    <td className={cn("truncate py-2", zone === "up" && "text-success", zone === "down" && "text-danger")}>
                      {r.nickname}{r.me && <span className="ml-2 text-xs text-gold">({t("together.league.you")})</span>}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums font-medium">{r.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardBody>
      </Card>
      <p className="text-xs text-fg-3">{t("together.league.zoneUpHint")} · {t("together.league.zoneDownHint")}</p>
      <HowPoints />
      <Card>
        <CardHeader title={t("together.league.nickname")} description={t("together.league.privacy")} />
        <CardBody className="space-y-3">
          <NicknameForm initial={board.nickname ?? ""} submitLabel={t("together.league.save")} />
          <ConfirmButton label={t("together.league.leave")} question={t("together.league.leaveConfirm")} onConfirm={() => leaveLeagueAction()} />
        </CardBody>
      </Card>
    </div>
  );
}
