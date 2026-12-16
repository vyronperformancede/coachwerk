import type { ReactNode } from "react";
import { Medal } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { teamDot } from "./team-colors";

export type BoardRow = {
  key: string; rank: number | null; name: ReactNode; value: string; isMe?: boolean;
  teamColor?: string | null; teamName?: string | null; extra?: ReactNode; pct?: number | null;
};

const MEDAL = ["text-gold", "text-zinc-300", "text-amber-700"];

/** Platz mit Medaille für die ersten drei. */
function RankCell({ rank }: { rank: number | null }) {
  if (rank !== null && rank >= 1 && rank <= 3) {
    return <span className="inline-flex w-9 shrink-0 items-center gap-0.5 text-fg-2"><Medal className={cn("size-4", MEDAL[rank - 1])} aria-hidden />{rank}</span>;
  }
  return <span className="inline-block w-9 shrink-0 text-fg-3">{rank !== null ? `#${rank}` : "–"}</span>;
}

/** Rangliste (Einzel oder Team) mit Fortschrittsbalken; bricht auf schmalen Bildschirmen um, ohne seitlich zu scrollen. */
export function Board({ rows, testId }: { rows: BoardRow[]; testId?: string }) {
  return (
    <ol className="divide-y divide-line" data-testid={testId}>
      {rows.map((r) => (
        <li key={r.key} className={cn("py-2 text-sm", r.isMe && "font-semibold text-gold")}>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="flex min-w-0 items-center gap-1">
              <RankCell rank={r.rank} />
              {r.teamColor !== undefined && (
                <span className={cn("size-2.5 shrink-0 rounded-full", r.teamColor ? teamDot(r.teamColor) : "bg-line")} title={r.teamName ?? undefined} aria-hidden />
              )}
              <span className="min-w-0 break-words pl-1">{r.name}</span>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              <span className="tabular-nums">{r.value}</span>
              {r.extra}
            </span>
          </div>
          {r.pct != null && (
            <div className="ml-10 mt-1 h-1.5 rounded-full bg-surface-2" aria-hidden>
              <div className={cn("h-1.5 rounded-full", r.isMe ? "bg-gold" : "bg-fg-3/60")} style={{ width: `${r.pct}%` }} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
