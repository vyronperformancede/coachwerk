import { Mic } from "lucide-react";
import type { TranslateFn } from "@/i18n/translate";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import type { VoiceNote } from "@/server/voice-checkin";

/** Coach: Zusammenfassung und Text eines per Sprache eingereichten Check-ins (sichtbar erst nach dem Einreichen). */
export function VoiceNoteCard({ note, t }: { note: VoiceNote; t: TranslateFn }) {
  return (
    <Card className="border-gold/40" data-testid="voice-note">
      <CardHeader title={<span className="inline-flex items-center gap-2"><Mic className="size-4 text-gold" aria-hidden />{t("voiceCheckin.coach.title")}</span>}
        description={t("voiceCheckin.coach.hint")} />
      <CardBody className="space-y-3 text-sm">
        {note.summary && (
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-3">{t("voiceCheckin.coach.summary")}</p>
            <p>{note.summary}</p>
          </div>
        )}
        {note.points.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-fg-3">{t("voiceCheckin.coach.points")}</p>
            <ul className="list-disc space-y-0.5 pl-5">{note.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        <details className="rounded-lg border border-line p-3">
          <summary className="cursor-pointer text-fg-2">{t("voiceCheckin.coach.transcript")}</summary>
          <p className="mt-2 whitespace-pre-wrap text-fg-2">{note.transcript}</p>
        </details>
        {note.filledKeys.length > 0 && <p className="text-xs text-fg-3">{t("voiceCheckin.coach.filled", { count: note.filledKeys.length })}</p>}
      </CardBody>
    </Card>
  );
}
