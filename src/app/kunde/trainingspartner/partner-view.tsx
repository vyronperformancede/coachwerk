"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Flame, Share2, UserRound } from "lucide-react";
import { useT } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translate";
import { formatDate, formatDateTime } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, EmptyState } from "@/components/ui/feedback";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Field, Input } from "@/components/ui/form";
import { acceptPartnerAction, cheerPartnerAction, partnerCodeAction, removePartnerAction } from "./actions";

export interface PartnerSet { exercise: string; set: number; weight: number | null; reps: number | null; seconds: number | null; at: string | null }
export interface PartnerInfo {
  userId: string; name: string; since: string; weekSessions: number;
  lastSession: { title: string; finishedAt: string | null } | null;
  live: { title: string; startedAt: string; status: string; doneSets: number; sets: PartnerSet[] } | null;
}

function InviteCard({ code }: { code: string | null }) {
  const { t } = useT();
  const [busy, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const make = (renew: boolean) => start(async () => {
    setError(null);
    const r = await partnerCodeAction(renew);
    if (!r.ok) setError(t(r.error as MessageKey));
  });
  return (
    <Card>
      <CardHeader title={t("together.partner.inviteTitle")} description={t("together.partner.inviteText")} />
      <CardBody className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        {code ? (
          <>
            <p className="font-mono text-3xl font-semibold tracking-[0.3em] text-gold" data-testid="partner-code">{code}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={async () => { await navigator.clipboard?.writeText(code); setCopied(true); }}>
                <Copy className="size-4" aria-hidden />{copied ? t("together.partner.copied") : t("together.partner.copy")}
              </Button>
              {typeof navigator !== "undefined" && "share" in navigator && (
                <Button variant="secondary" size="sm" onClick={() => navigator.share({ text: t("together.partner.shareText", { code }) }).catch(() => undefined)}>
                  <Share2 className="size-4" aria-hidden />{t("together.partner.share")}
                </Button>
              )}
              <Button variant="ghost" size="sm" loading={busy} onClick={() => make(true)}>{t("together.partner.newCode")}</Button>
            </div>
          </>
        ) : (
          <Button loading={busy} onClick={() => make(false)} data-testid="partner-create-code">{t("together.partner.createCode")}</Button>
        )}
      </CardBody>
    </Card>
  );
}

function JoinCard() {
  const { t } = useT();
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  return (
    <Card>
      <CardHeader title={t("together.partner.joinTitle")} />
      <CardBody>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await acceptPartnerAction(code);
            setMsg(r.ok ? { ok: true, text: t("together.partner.joined") } : { ok: false, text: t(r.error as MessageKey) });
            if (r.ok) setCode("");
          });
        }}>
          <div className="min-w-48 flex-1">
            <Field label={t("together.partner.joinTitle")}>
              {(p) => <Input {...p} value={code} maxLength={8} autoCapitalize="characters" autoComplete="off" placeholder={t("together.partner.joinPlaceholder")}
                className="font-mono uppercase tracking-widest" onChange={(e) => setCode(e.target.value.toUpperCase())} data-testid="partner-join-input" />}
            </Field>
          </div>
          <Button type="submit" loading={busy} disabled={code.trim().length !== 8}>{t("together.partner.join")}</Button>
        </form>
        {msg && <p role="status" className={msg.ok ? "mt-2 text-sm text-success" : "mt-2 text-sm text-danger"}>{msg.text}</p>}
      </CardBody>
    </Card>
  );
}

function PartnerCard({ p, now }: { p: PartnerInfo; now: string }) {
  const { t, locale } = useT();
  const [cheered, setCheered] = useState(false);
  const [busy, start] = useTransition();
  const min = p.live ? Math.max(1, Math.round((new Date(now).getTime() - new Date(p.live.startedAt).getTime()) / 60_000)) : 0;
  const fmtSet = (s: PartnerSet) => [
    s.weight != null ? `${s.weight.toLocaleString(locale)} kg` : null,
    s.reps != null ? `× ${s.reps}` : null,
    s.seconds != null && s.reps == null ? `${s.seconds} s` : null,
  ].filter(Boolean).join(" ");
  return (
    <Card data-testid="partner-card">
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-surface-2 text-gold"><UserRound className="size-5" aria-hidden /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{p.name}</p>
            <p className="text-xs text-fg-3">{t("together.partner.since", { date: formatDate(p.since, locale) })}</p>
          </div>
          {p.live && <Badge tone={p.live.status === "paused" ? "warning" : "success"}>{t(p.live.status === "paused" ? "together.partner.paused" : "together.partner.live")}</Badge>}
        </div>
        {p.live && (
          <div className="rounded-lg border border-success/30 bg-success/5 p-3" data-testid="partner-live">
            <p className="text-sm font-medium">{t("together.partner.liveSince", { title: p.live.title, min, sets: p.live.doneSets })}</p>
            {p.live.sets.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm">
                {p.live.sets.map((s, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="truncate text-fg-2">{s.exercise} · {t("together.partner.set", { n: s.set })}</span>
                    <span className="shrink-0 tabular-nums">{fmtSet(s)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p className="text-sm text-fg-2">
          {t("together.partner.week", { n: p.weekSessions })}
          {" · "}
          {p.lastSession?.finishedAt ? t("together.partner.last", { title: p.lastSession.title, when: formatDateTime(p.lastSession.finishedAt, locale) }) : t("together.partner.never")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" loading={busy} disabled={cheered} onClick={() => start(async () => { const r = await cheerPartnerAction(p.userId); if (r.ok) setCheered(true); })}>
            <Flame className="size-4" aria-hidden />{t("together.partner.cheer")}
          </Button>
          <ConfirmButton label={t("together.partner.remove")} question={t("together.partner.removeConfirm")} onConfirm={() => removePartnerAction(p.userId)} />
        </div>
        {cheered && <p role="status" className="text-sm text-success">{t("together.partner.cheered")}</p>}
      </CardBody>
    </Card>
  );
}

export function PartnerView({ code, partners, now }: { code: string | null; partners: PartnerInfo[]; now: string }) {
  const { t } = useT();
  const router = useRouter();
  const anyLive = partners.some((p) => p.live);
  useEffect(() => {
    if (!anyLive) return;
    const id = window.setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 15_000);
    return () => window.clearInterval(id);
  }, [anyLive, router]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-3">{t("together.partner.privacy")}</p>
      {partners.length === 0 ? <EmptyState title={t("together.partner.empty")} /> : (
        <div className="space-y-3">
          {partners.map((p) => <PartnerCard key={p.userId} p={p} now={now} />)}
          {anyLive && <p className="text-xs text-fg-3">{t("together.partner.autoRefresh")}</p>}
        </div>
      )}
      {partners.length < 3 ? (
        <div className="grid gap-4 md:grid-cols-2">
          <InviteCard code={code} />
          <JoinCard />
        </div>
      ) : <Alert tone="info">{t("together.partner.limit")}</Alert>}
    </div>
  );
}
