import { getT } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { withdrawConsentAction } from "@/app/app/einstellungen/actions";
import { intlTag } from "@/i18n/config";

/** Pflicht-Dokumente (AGB/Datenschutz) sind nur Nachweis; freiwillige Einwilligungen sind widerrufbar. */
const REQUIRED = new Set(["terms", "consumer_terms", "privacy"]);

export async function ConsentList({ userId }: { userId: string }) {
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data } = await supabase
    .from("consent_records")
    .select("id, granted, granted_at, withdrawn_at, consent_documents(kind, version, title, is_draft_legal)")
    .eq("user_id", userId)
    .order("granted_at", { ascending: false })
    .limit(50);
  const rows = data ?? [];
  const fmt = new Intl.DateTimeFormat(intlTag(locale), { dateStyle: "medium" });
  if (rows.length === 0) return <p className="text-sm text-fg-3">{t("settings.consents.empty")}</p>;
  return (
    <ul className="divide-y divide-border">
      {rows.map((r) => {
        const doc = r.consent_documents;
        const kind = doc?.kind ?? "other";
        const label = (["terms", "consumer_terms", "privacy", "health_data", "progress_photos", "marketing_photos", "ai_processing", "ai_lab_import", "ai_menu_scan", "ai_fridge_recipe", "ai_plan_draft", "ai_voice_checkin", "vialwerk_link"].includes(kind) ? `settings.consents.kind.${kind}` : "settings.consents.kind.other") as MessageKey;
        return (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div>
              <p className="text-fg">{t(label)} <span className="text-fg-3">v{doc?.version ?? "?"}</span>{doc?.is_draft_legal ? <span className="ml-2 text-xs text-warning">{t("settings.consents.draft")}</span> : null}</p>
              <p className="text-xs text-fg-3">
                {r.withdrawn_at
                  ? t("settings.consents.withdrawnOn", { date: fmt.format(new Date(r.withdrawn_at)) })
                  : t("settings.consents.grantedOn", { date: fmt.format(new Date(r.granted_at)) })}
              </p>
            </div>
            {!r.withdrawn_at && r.granted && !REQUIRED.has(kind) ? (
              <form action={withdrawConsentAction}>
                <input type="hidden" name="id" value={r.id} />
                <Button type="submit" variant="ghost" size="sm">{t("settings.consents.withdraw")}</Button>
              </form>
            ) : !r.withdrawn_at && REQUIRED.has(kind) ? <span className="text-xs text-fg-3">{t("settings.consents.required")}</span> : null}
          </li>
        );
      })}
    </ul>
  );
}
