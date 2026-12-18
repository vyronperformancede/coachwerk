import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requireClient } from "@/server/auth";
import { pageMetadata } from "@/lib/page-meta";
import { PostureCheck, PostureHistory } from "./posture-check";

export const generateMetadata = () => pageMetadata("posture");

export default async function PosturePage() {
  const { clientId } = await requireClient();
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("posture_checks")
    .select("id, view, score, created_at, shoulder_tilt, hip_tilt, head_shift, head_forward, shoulder_forward")
    .eq("client_id", clientId).order("created_at", { ascending: false }).limit(20);
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-20 lg:pb-0">
      <Link href="/kunde/alltag" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-gold">
        <ArrowLeft className="size-4" aria-hidden />{t("everyday.hub.title")}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">{t("everyday.posture.title")}</h1>
      <PostureCheck />
      <PostureHistory rows={data ?? []} />
    </div>
  );
}
