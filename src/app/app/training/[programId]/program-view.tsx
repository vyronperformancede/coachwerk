import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { Card } from "@/components/ui/card";
import { Badge, EmptyState } from "@/components/ui/feedback";
import type { EditorWeek } from "./editor-types";
import { prescription } from "@/lib/workout/prescription";
import { circuitSummary } from "@/lib/workout/circuit";

export async function ProgramView({ weeks, print = false }: { weeks: EditorWeek[]; print?: boolean }) {
  const { t } = await getT();
  if (!weeks.length) return <EmptyState title={t("training.editor.noExercises")} />;
  return (
    <div className="space-y-6">
      {weeks.map((w, wi) => (
        <section key={w.key} className="break-inside-avoid">
          <h2 className="mb-2 flex flex-wrap items-center gap-2 text-lg font-semibold">
            {w.label || t("training.editor.week", { n: wi + 1 })}
            {w.phase && <Badge>{w.phase}</Badge>}
            {w.is_deload && <Badge tone="info">{t("training.editor.deload")}</Badge>}
          </h2>
          <div className={print ? "space-y-3" : "grid gap-3 lg:grid-cols-2"}>
            {w.days.map((d) => (
              <Card key={d.key} className="break-inside-avoid p-4">
                <h3 className="font-medium">
                  <span className="text-gold">{t(`training.weekdays.${d.day_index}` as MessageKey)}</span>
                  {d.name && <span className="text-fg"> · {d.name}</span>}
                </h3>
                {d.is_rest ? (
                  <p className="mt-1 text-sm text-fg-3">{t("training.editor.restDay")}</p>
                ) : (
                  <ol className="mt-2 space-y-2">
                    {d.exercises.map((e, i) => (
                      <li key={e.key} className="text-sm">
                        <p className="text-fg">
                          {e.group_key && <span className="mr-1 font-semibold text-gold">{e.group_key}</span>}
                          {i + 1}. {e.name}
                          {e.set_type !== "work" && <span className="ml-1 text-xs text-fg-3">({t(`training.setTypes.${e.set_type}` as MessageKey)})</span>}
                        </p>
                        <p className="text-fg-2">{prescription(e, t)}</p>
                        {e.notes && <p className="text-xs text-fg-3">{e.notes}</p>}
                      </li>
                    ))}
                  </ol>
                )}
                {!d.is_rest && d.circuits.map((c) => (
                  <p key={c.key} className="mt-2 text-xs text-gold">
                    {t("circuit.label", { key: c.key })}: {circuitSummary(t, c, d.exercises.filter((e) => e.group_key === c.key).length)}
                  </p>
                ))}
                {d.notes && <p className="mt-2 text-xs text-fg-3">{d.notes}</p>}
              </Card>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
