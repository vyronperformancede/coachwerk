/** Kurse: Quiz-Textformat und Hilfsfunktionen (geteilt von Server und Client). */

export interface QuizQuestion { question: string; options: string[] }
export type QuizParse = { ok: true; quiz: QuizQuestion[]; answers: number[][] } | { ok: false; error: "empty" | "format" | "noCorrect" | "tooMany" };

/**
 * Quiz aus Text lesen. Fragen durch Leerzeilen getrennt; erste Zeile = Frage, danach Antworten:
 * „- Antwort“ (falsch) oder „* Antwort“ (richtig). Mindestens 2 und höchstens 8 Antworten, mindestens eine richtig.
 */
export function parseQuiz(raw: string): QuizParse {
  const blocks = raw.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  if (!blocks.length) return { ok: false, error: "empty" };
  if (blocks.length > 30) return { ok: false, error: "tooMany" };
  const quiz: QuizQuestion[] = []; const answers: number[][] = [];
  for (const block of blocks) {
    const [first, ...rest] = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!first || /^[-*]\s/.test(first) || first.length > 500) return { ok: false, error: "format" };
    const options: string[] = []; const correct: number[] = [];
    for (const line of rest) {
      const m = /^([-*])\s+(.+)$/.exec(line);
      if (!m || m[2].length > 300) return { ok: false, error: "format" };
      if (m[1] === "*") correct.push(options.length);
      options.push(m[2]);
    }
    if (options.length < 2 || options.length > 8) return { ok: false, error: "format" };
    if (!correct.length) return { ok: false, error: "noCorrect" };
    quiz.push({ question: first, options }); answers.push(correct);
  }
  return { ok: true, quiz, answers };
}

/** Quiz wieder als Text darstellen (für die Bearbeitung). */
export function quizToText(quiz: QuizQuestion[] | null | undefined, answers: number[][] | null | undefined) {
  if (!quiz?.length) return "";
  return quiz.map((q, i) => [q.question, ...q.options.map((o, j) => `${answers?.[i]?.includes(j) ? "*" : "-"} ${o}`)].join("\n")).join("\n\n");
}

export function percent(done: number, total: number) {
  return total ? Math.round((100 * done) / total) : 0;
}

export const COURSE_KINDS = ["course", "program"] as const;
export const COURSE_ACCESS = ["free", "paid", "invite"] as const;
