/** M14: Ampel für offene Nachrichten gegen das Antwortzeit-Versprechen. */
export const REPLY_PROMISE_HOURS = [4, 8, 12, 24, 48] as const;

export function replyLight(waitingSince: string, promiseHours: number | null, now: number): "ok" | "soon" | "late" {
  const h = (now - new Date(waitingSince).getTime()) / 3_600_000;
  const limit = promiseHours ?? 24;
  if (h >= limit) return "late";
  if (h >= limit * 0.5) return "soon";
  return "ok";
}
