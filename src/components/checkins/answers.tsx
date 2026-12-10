import type { TranslateFn } from "@/i18n/translate";
import type { Locale } from "@/i18n/config";
import { formatNumber } from "@/i18n/format";
import { numericDelta, type AnswerValue, type Question } from "@/lib/checkins/questions";

export interface AttachmentRef { file_id: string; question_key: string; mime: string }

export function formatAnswer(q: Question, v: AnswerValue | undefined, t: TranslateFn, locale: Locale): string {
  if (v === undefined || v === null || v === "") return t("checkins.review.noAnswer");
  if (typeof v === "boolean") return v ? t("common.yes") : t("common.no");
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "number") {
    const digits = q.config.step && q.config.step < 1 ? 1 : 0;
    const n = formatNumber(v, locale, digits);
    if (q.kind === "scale" && q.config.max !== undefined) return `${n} / ${formatNumber(q.config.max, locale)}`;
    return q.config.unit ? `${n} ${q.config.unit}` : n;
  }
  return v;
}

export function DeltaBadge({ current, previous, locale }: { current?: AnswerValue; previous?: AnswerValue; locale: Locale }) {
  const d = numericDelta(current, previous);
  if (d === null || d === 0) return null;
  return <span className="text-xs tabular-nums text-fg-2">{d > 0 ? "+" : "−"}{formatNumber(Math.abs(d), locale, 1)}</span>;
}

/** Vorschau privater Dateien (Bilder inline, sonst Link) über die geprüfte Download-Route. */
export function AttachmentList({ files, t, size = "md" }: { files: AttachmentRef[]; t: TranslateFn; size?: "sm" | "md" }) {
  if (!files.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map((f) => (
        <li key={f.file_id}>
          {f.mime.startsWith("image/") ? (
            <a href={`/api/files/${f.file_id}`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-line hover:border-gold">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, signierte Dateien ohne Bildoptimierung */}
              <img src={`/api/files/${f.file_id}`} alt="" loading="lazy" className={size === "sm" ? "size-24 object-cover" : "h-48 w-36 object-cover"} />
            </a>
          ) : (
            <a href={`/api/files/${f.file_id}?download=1`} className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm hover:border-gold">{t("files.open")}</a>
          )}
        </li>
      ))}
    </ul>
  );
}
