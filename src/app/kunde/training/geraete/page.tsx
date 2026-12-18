import { SlidersHorizontal } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { exerciseName } from "@/lib/exercise-name";
import { requireClient } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader, EmptyState } from "@/components/ui/feedback";
import { pageMetadata } from "@/lib/page-meta";
import { MachineSettingRow } from "@/components/gym-tools/machine-setting";

export const generateMetadata = () => pageMetadata("machineMemory");

/** Geräte-Gedächtnis: alle gemerkten Einstellungen je Übung und Studio. */
export default async function MachineMemoryPage() {
  const { clientId } = await requireClient();
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("machine_settings").select("id, gym, settings, exercise_id, exercises(name_de, name_en, name_tr)")
    .eq("client_id", clientId).order("updated_at", { ascending: false }).limit(300);
  const byEx = new Map<string, { name: string; items: { id: string; gym: string; settings: string }[] }>();
  for (const m of data ?? []) {
    const e = byEx.get(m.exercise_id) ?? { name: exerciseName(m.exercises, locale), items: [] };
    e.items.push({ id: m.id, gym: m.gym, settings: m.settings });
    byEx.set(m.exercise_id, e);
  }
  const list = [...byEx.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, locale));
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title={t("gymTools.machines.title")} description={t("gymTools.machines.lead")} />
      {list.length === 0 ? <EmptyState icon={<SlidersHorizontal className="size-6" aria-hidden />} title={t("gymTools.machines.empty")} /> : (
        <ul className="grid gap-3 sm:grid-cols-2" data-testid="machine-list">
          {list.map(([id, e]) => (
            <li key={id}><Card><CardBody>
              <p className="font-semibold [overflow-wrap:anywhere]">{e.name}</p>
              <MachineSettingRow exerciseId={id} items={e.items} />
            </CardBody></Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}
