import Link from "next/link";
import { Plus } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import { loadContracts, priceLabel } from "@/server/contracts";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { ContractStatusBadge } from "./contract-status";

/** Verträge in der Kundenakte (nur mit Vertragsrecht eingebunden). */
export async function ClientContractPanel({ clientId }: { clientId: string }) {
  const { t, locale } = await getT();
  const contracts = await loadContracts({ clientId });
  return (
    <Card>
      <CardHeader title={t("contracts.title")} action={
        <Link href={`/app/vertraege/neu?kunde=${clientId}`} className={buttonClasses("ghost", "sm")}><Plus className="size-4" aria-hidden />{t("contracts.newContract")}</Link>
      } />
      <CardBody>
        {contracts.length === 0 ? <p className="text-sm text-fg-2">{t("contracts.none")}</p> : (
          <ul className="space-y-2">
            {contracts.map((c) => (
              <li key={c.id}>
                <Link href={`/app/vertraege/${c.id}`} className="flex flex-wrap items-center gap-2 text-sm hover:text-gold">
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{c.title}</span>
                    <span className="block text-xs text-fg-3">{priceLabel(c, t, locale)} · {formatDate(c.start_date, locale)} – {c.end_date ? formatDate(c.end_date, locale) : t("contracts.unlimited")}</span>
                  </span>
                  <ContractStatusBadge status={c.status} t={t} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
