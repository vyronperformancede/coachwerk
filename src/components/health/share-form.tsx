import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/ui/action-form";
import { Checkbox } from "@/components/ui/form";
import { saveHealthSharesAction } from "@/server/health-actions";

/** Freigaben je Modul: nur zugewiesene Teammitglieder, standardmäßig keine. */
export async function HealthShareForm({ clientId, module }: { clientId: string; module: "lab" | "cycle" | "recovery" }) {
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: candidates }, { data: shares }] = await Promise.all([
    supabase.rpc("health_share_candidates", { p_client: clientId }),
    supabase.from("health_shares").select("member_id").eq("client_id", clientId).eq("module", module),
  ]);
  const shared = new Set((shares ?? []).map((s) => s.member_id));
  const list = (candidates ?? []) as { member_id: string; name: string }[];
  if (!list.length) return <p className="text-sm text-fg-3">{t("health.noCandidates")}</p>;
  return (
    <ActionForm action={saveHealthSharesAction} submitLabel={t("health.saveShares")} variant="secondary" hidden={{ module }}>
      <fieldset>
        <legend className="text-sm font-medium">{t("health.shareWith")}</legend>
        {list.map((c) => <Checkbox key={c.member_id} name="members" value={c.member_id} defaultChecked={shared.has(c.member_id)} label={c.name} />)}
      </fieldset>
      <p className="text-xs text-fg-3">{t("health.shareHint")}</p>
    </ActionForm>
  );
}
