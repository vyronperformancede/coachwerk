import Link from "next/link";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { Card, CardBody } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/feedback";
import { ScreenRecorder } from "@/components/video/screen-recorder";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("screenRecording");

export default async function RecorderPage({ searchParams }: PageProps<"/app/videos/aufnahme">) {
  await requireStaff();
  const sp = await searchParams;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: clients } = await supabase.from("clients").select("id, first_name, last_name").in("status", ["active", "paused", "onboarding"]).is("archived_at", null).not("user_id", "is", null).order("first_name").limit(1000);
  const ids = (clients ?? []).map((c) => c.id);
  const [{ data: checkins }, { data: programs }, { data: plans }] = ids.length ? await Promise.all([
    supabase.from("checkins").select("id, client_id, title, due_date").in("client_id", ids).order("due_date", { ascending: false }).limit(1000),
    supabase.from("workout_programs").select("id, client_id, name").in("client_id", ids).is("archived_at", null).limit(1000),
    supabase.from("nutrition_plans").select("id, client_id, name").in("client_id", ids).is("archived_at", null).limit(1000),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const contexts: Record<string, { type: "checkin" | "program" | "nutrition_plan"; id: string; label: string }[]> = {};
  const add = (clientId: string | null, entry: { type: "checkin" | "program" | "nutrition_plan"; id: string; label: string }) => {
    if (!clientId) return;
    (contexts[clientId] ??= []).push(entry);
  };
  for (const c of checkins ?? []) if ((contexts[c.client_id]?.filter((x) => x.type === "checkin").length ?? 0) < 10) add(c.client_id, { type: "checkin", id: c.id, label: `${c.title} (${formatDate(c.due_date, locale)})` });
  for (const p of programs ?? []) add(p.client_id, { type: "program", id: p.id, label: p.name });
  for (const p of plans ?? []) add(p.client_id, { type: "nutrition_plan", id: p.id, label: p.name });
  const kontext = typeof sp.kontext === "string" && typeof sp.id === "string" ? `${sp.kontext}:${sp.id}` : undefined;
  return (
    <>
      <Link href="/app/videos?tab=aufnahmen" className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {t("videos.title")}</Link>
      <PageHeader title={t("recorder.new")} description={t("recorder.subtitle")} />
      <Card className="max-w-2xl"><CardBody>
        <ScreenRecorder clients={(clients ?? []).map((c) => ({ id: c.id, name: `${c.first_name} ${c.last_name ?? ""}`.trim() }))} contexts={contexts}
          defaults={{ clientId: typeof sp.kunde === "string" ? sp.kunde : undefined, context: kontext }} />
      </CardBody></Card>
    </>
  );
}
