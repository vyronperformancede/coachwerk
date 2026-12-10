import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface OutlineRow {
  module_id: string; module_title: string; module_position: number; unlock_at: string | null;
  lesson_id: string; lesson_title: string; lesson_position: number; is_quiz: boolean; unlocked: boolean; completed: boolean;
}

/** Gliederung eines Kurses für den angemeldeten Kunden, gruppiert nach Kapiteln. */
export async function loadOutline(courseId: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("course_outline", { p_course: courseId });
  const rows = (data ?? []) as OutlineRow[];
  const modules: { id: string; title: string; unlockAt: string | null; lessons: OutlineRow[] }[] = [];
  for (const r of rows) {
    let m = modules.find((x) => x.id === r.module_id);
    if (!m) { m = { id: r.module_id, title: r.module_title, unlockAt: r.unlock_at, lessons: [] }; modules.push(m); }
    m.lessons.push(r);
  }
  return { modules, lessons: rows, done: rows.filter((r) => r.completed).length };
}
