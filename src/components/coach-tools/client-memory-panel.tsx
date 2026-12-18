import { Brain } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { MemoryForm, MemoryList } from "./memory-form";

/** M13: Klienten-Gedächtnis in der Kundenakte (nur Team). */
export async function ClientMemoryPanel({ clientId, today }: { clientId: string; today: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("client_memories").select("id, body, remind_on, created_at").eq("client_id", clientId)
    .order("remind_on", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(50);
  const { t } = await getT();
  return (
    <Card id="gedaechtnis" data-testid="client-memory">
      <CardHeader title={<span className="flex items-center gap-2"><Brain className="size-4 text-gold" aria-hidden />{t("coachTools.memory.title")}</span>} description={t("coachTools.memory.lead")} />
      <CardBody className="space-y-3">
        <MemoryList rows={data ?? []} today={today} />
        <MemoryForm clientId={clientId} />
      </CardBody>
    </Card>
  );
}
