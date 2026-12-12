import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { getProfile, requirePermission } from "@/server/auth";
import { loadOrgFeatures } from "@/server/billing";
import { loadClientOptions, loadOrgTz } from "@/server/calendar";
import { buildContractText, loadContract, loadOrgForContract, loadPackages, loadTemplates, priceLabel } from "@/server/contracts";
import { requestTime } from "@/lib/time";
import { dayInTz } from "@/lib/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, PageHeader } from "@/components/ui/feedback";
import { buttonClasses } from "@/components/ui/button";
import { ContractStatusBadge } from "@/components/contracts/contract-status";
import { ContractForm, ContractStaffActions } from "@/components/contracts/contract-forms";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("contract");

export default async function ContractPage({ params }: PageProps<"/app/vertraege/[id]">) {
  const { id } = await params;
  const { membership, permissions } = await requirePermission("contracts.manage");
  const features = await loadOrgFeatures(membership.organizationId);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { t, locale } = await getT();
  const c = await loadContract(id);
  if (!c) notFound();
  const tz = await loadOrgTz(membership.organizationId);
  const today = dayInTz(new Date(requestTime()), tz);
  const supabase = await createClient();
  let preview: string | null = null;
  let draftProps: { packages: Awaited<ReturnType<typeof loadPackages>>; templates: Awaited<ReturnType<typeof loadTemplates>>; clients: { id: string; name: string }[] } | null = null;
  if (c.status === "draft") {
    const [packages, templates, clients, org, profile] = await Promise.all([loadPackages(), loadTemplates(), loadClientOptions(membership.organizationId), loadOrgForContract(membership.organizationId), getProfile()]);
    draftProps = { packages, templates, clients };
    const tpl = c.template_id ? templates.find((x) => x.id === c.template_id)?.body ?? null : null;
    preview = buildContractText(tpl, c, {
      client: `${c.clients?.first_name ?? ""} ${c.clients?.last_name ?? ""}`.trim(), clientFirst: c.clients?.first_name ?? "", org,
      coach: profile?.display_name || profile?.full_name || "", packageName: c.coaching_packages?.name ?? null, today,
    }, t, locale);
  }
  const cancelDate = c.status === "active" ? (await supabase.rpc("contract_cancel_date", { p_contract: id })).data as string | null : null;
  const name = `${c.clients?.first_name ?? ""} ${c.clients?.last_name ?? ""}`.trim();
  return (
    <>
      <Link href="/app/vertraege" className="mb-3 inline-flex items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("contracts.title")}</Link>
      <PageHeader title={`${c.title} · ${name}`} description={<ContractStatusBadge status={c.status} t={t} />} actions={
        <>
          <Link href={`/app/kunden/${c.client_id}`} className={buttonClasses("ghost")}>{t("contracts.detail.openClient")}</Link>
          {c.status !== "draft" && c.status !== "void" && permissions.has("payments.manage") && features.has("payments") && (
            <Link href={`/app/zahlungen/neu?vertrag=${c.id}`} className={buttonClasses("secondary")}>{t("payments.actions.newFromContract")}</Link>
          )}
          {c.body && <Link href={`/app/vertraege/${c.id}/druck`} className={buttonClasses("secondary")}><Printer className="size-4" aria-hidden />{t("contracts.detail.print")}</Link>}
        </>
      } />
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          {c.status === "draft" && draftProps ? (
            <>
              <Card>
                <CardHeader title={t("contracts.detail.editDraft")} />
                <CardBody><ContractForm contract={c} clients={draftProps.clients} packages={draftProps.packages} templates={draftProps.templates} currency={c.currency} defaults={{ start: c.start_date }} /></CardBody>
              </Card>
              <Card>
                <CardHeader title={t("contracts.detail.preview")} description={t("contracts.detail.previewHint")} />
                <CardBody>
                  {!c.template_id && <Alert tone="info" className="mb-3">{t("contracts.detail.noTemplate")}</Alert>}
                  <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">{preview}</pre>
                </CardBody>
              </Card>
            </>
          ) : (
            <Card>
              <CardHeader title={t("contracts.detail.text")} />
              <CardBody><pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed">{c.body}</pre></CardBody>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title={t("contracts.detail.summary")} />
            <CardBody>
              <dl className="space-y-2 text-sm">
                <div><dt className="text-xs text-fg-3">{t("contracts.fields.price")}</dt><dd>{priceLabel(c, t, locale)}</dd></div>
                <div><dt className="text-xs text-fg-3">{t("contracts.fields.start")} – {t("contracts.fields.end")}</dt>
                  <dd>{formatDate(c.start_date, locale)} – {c.end_date ? formatDate(c.end_date, locale) : t("contracts.unlimited")}</dd></div>
                {c.min_term_end && <div><dt className="text-xs text-fg-3">{t("contracts.fields.minTermEnd")}</dt><dd>{formatDate(c.min_term_end, locale)}</dd></div>}
                <div><dt className="text-xs text-fg-3">{t("contracts.fields.notice")}</dt><dd>{c.notice_days}</dd></div>
                <div><dt className="text-xs text-fg-3">{t("contracts.fields.autoRenew")}</dt><dd>{c.auto_renew && c.renewal_months ? t("contracts.renewal", { n: c.renewal_months }) : t("contracts.noRenewal")}</dd></div>
                {c.sent_at && <p className="text-xs text-fg-3">{t("contracts.detail.sentOn", { date: formatDateTime(c.sent_at, locale, tz) })}</p>}
                {c.accepted_at && <p className="text-xs text-success">{t("contracts.detail.acceptedOn", { date: formatDateTime(c.accepted_at, locale, tz) })}</p>}
                {c.cancelled_at && c.cancel_effective_date && <p className="text-xs text-fg-2">{t("contracts.detail.cancelledOn", { date: formatDate(c.cancelled_at, locale, tz), effective: formatDate(c.cancel_effective_date, locale) })}{c.cancel_reason ? ` · ${c.cancel_reason}` : ""}</p>}
                {c.body_sha256 && <p className="break-all font-mono text-[10px] text-fg-3">{t("contracts.detail.hash")}: {c.body_sha256}</p>}
              </dl>
            </CardBody>
          </Card>
          <Card><CardBody>
            <ContractStaffActions id={c.id} status={c.status} hasEnd={Boolean(c.end_date)} cancelDate={cancelDate ? formatDate(cancelDate, locale) : null} />
          </CardBody></Card>
          <Card>
            <CardHeader title={t("contracts.detail.history")} />
            <CardBody>
              <ol className="space-y-2 text-sm">
                {c.events.map((e) => (
                  <li key={e.id}><span className="text-fg-3">{formatDateTime(e.created_at, locale, tz)}</span> · {t(`contracts.detail.events.${e.kind}` as MessageKey)}</li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
