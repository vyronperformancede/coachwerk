import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { loadOrgTz } from "@/server/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Alert, Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button, buttonClasses } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { cancelClassAction, setBookingAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("groupClass");

const tone = { booked: "neutral", waitlist: "warning", attended: "success", no_show: "danger", cancelled: "neutral" } as const;

export default async function StudioClassPage({ params }: PageProps<"/app/studio/[classId]">) {
  const { classId } = await params;
  const { membership, permissions } = await requirePermission("studio.checkin");
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: c } = await supabase.from("studio_classes").select("id, title, description, starts_at, ends_at, capacity, waitlist, cancel_hours, cancelled_at, locations(name), location_rooms(name)").eq("id", classId).eq("organization_id", membership.organizationId).maybeSingle();
  if (!c) notFound();
  const [{ data: bookings }, { data: clients }, tz] = await Promise.all([
    supabase.from("class_bookings").select("id, client_id, status, checked_in_at, created_at, clients(first_name, last_name)").eq("class_id", classId).order("created_at"),
    supabase.from("clients").select("id, first_name, last_name").eq("organization_id", membership.organizationId).not("status", "in", "(archived,cancelled,prospect)").order("first_name").limit(500),
    loadOrgTz(membership.organizationId),
  ]);
  const active = (bookings ?? []).filter((b) => b.status !== "cancelled");
  const taken = active.filter((b) => b.status === "booked" || b.status === "attended").length;
  const inClass = new Set(active.map((b) => b.client_id));
  const name = (b: { clients: unknown }) => { const x = b.clients as { first_name: string; last_name: string | null } | null; return [x?.first_name, x?.last_name].filter(Boolean).join(" "); };
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href="/app/studio" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("studio.title")}</Link>
      <PageHeader title={c.title} description={`${formatDateTime(c.starts_at, locale, tz)} · ${(c.locations as unknown as { name: string } | null)?.name ?? ""}${c.location_rooms ? ` · ${(c.location_rooms as unknown as { name: string }).name}` : ""}`}
        actions={<Link href={`/app/studio/scanner?stunde=${c.id}`} className={buttonClasses()}>{t("studio.scanForClass")}</Link>} />
      {c.cancelled_at && <Alert tone="danger">{t("studio.classCancelled")}</Alert>}
      {c.description && <p className="whitespace-pre-line text-sm text-fg-2">{c.description}</p>}
      <Card>
        <CardHeader title={t("studio.participants")} description={t("studio.spots", { booked: taken, capacity: c.capacity })} />
        <CardBody className="space-y-4">
          {!active.length ? <p className="text-sm text-fg-3">{t("studio.noParticipants")}</p> : (
            <ul className="divide-y divide-line" data-testid="class-participants">
              {active.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-sm">{name(b)} <Badge tone={tone[b.status as keyof typeof tone]} className="ml-2">{t(`studio.bookingStatus.${b.status}` as MessageKey)}</Badge></span>
                  {!c.cancelled_at && (
                    <div className="flex flex-wrap gap-1">
                      {b.status !== "attended" && <ActionForm action={setBookingAction} submitLabel={t("studio.markAttended")} variant="secondary" hidden={{ class: c.id, client: b.client_id, status: "attended" }} />}
                      {b.status === "booked" && <ActionForm action={setBookingAction} submitLabel={t("studio.markNoShow")} variant="secondary" hidden={{ class: c.id, client: b.client_id, status: "no_show" }} />}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!c.cancelled_at && (
            <ActionForm action={setBookingAction} submitLabel={t("studio.addParticipant")} variant="secondary" hidden={{ class: c.id, status: "booked" }}>
              <Field label={t("studio.fields.client")}>{(p) => (
                <Select {...p} name="client" required defaultValue="">
                  <option value="" disabled>{t("studio.fields.chooseClient")}</option>
                  {(clients ?? []).filter((x) => !inClass.has(x.id)).map((x) => <option key={x.id} value={x.id}>{[x.first_name, x.last_name].filter(Boolean).join(" ")}</option>)}
                </Select>
              )}</Field>
            </ActionForm>
          )}
        </CardBody>
      </Card>
      {permissions.has("studio.manage") && !c.cancelled_at && (
        <form action={cancelClassAction}><input type="hidden" name="id" value={c.id} /><Button type="submit" variant="danger" size="sm">{t("studio.cancelClass")}</Button></form>
      )}
    </div>
  );
}
