import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge, PageHeader } from "@/components/ui/feedback";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Input } from "@/components/ui/form";
import { addRoomAction, deleteRoomAction, saveLocationAction, saveLocationStaffAction } from "../actions";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("locations");

export default async function LocationsPage() {
  const { membership, permissions } = await requirePermission("studio.manage");
  const { t } = await getT();
  const supabase = await createClient();
  const org = membership.organizationId;
  const canAssign = permissions.has("organization.manage");
  const [{ data: locations }, { data: rooms }, { data: staff }, { data: members }] = await Promise.all([
    supabase.from("locations").select("id, name, address, is_active").eq("organization_id", org).order("name"),
    supabase.from("location_rooms").select("id, location_id, name, capacity").eq("organization_id", org).order("name"),
    supabase.from("location_staff").select("location_id, member_id").eq("organization_id", org),
    canAssign ? supabase.from("organization_members").select("id, role, profiles(full_name, display_name)").eq("organization_id", org).eq("status", "active").not("role", "in", "(client,prospect,owner)") : Promise.resolve({ data: [] }),
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href="/app/studio" className="inline-flex min-h-11 items-center gap-1 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" aria-hidden />{t("studio.title")}</Link>
      <PageHeader title={t("studio.locations")} description={t("studio.locationsHint")} />
      {(locations ?? []).map((l) => (
        <Card key={l.id}>
          <CardHeader title={l.name} description={l.address ?? undefined} action={!l.is_active ? <Badge>{t("studio.inactive")}</Badge> : undefined} />
          <CardBody className="space-y-4">
            <details className="rounded-lg border border-line p-3">
              <summary className="min-h-11 cursor-pointer py-2 text-sm">{t("studio.editLocation")}</summary>
              <ActionForm action={saveLocationAction} submitLabel={t("common.save")} variant="secondary" hidden={{ id: l.id }}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("studio.fields.name")}>{(p) => <Input {...p} name="name" required maxLength={120} defaultValue={l.name} />}</Field>
                  <Field label={t("studio.fields.address")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="address" maxLength={300} defaultValue={l.address ?? ""} />}</Field>
                </div>
                <Checkbox name="is_active" defaultChecked={l.is_active} label={t("studio.fields.active")} />
              </ActionForm>
            </details>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">{t("studio.rooms")}</h3>
              {(rooms ?? []).filter((r) => r.location_id === l.id).map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-2 text-sm">
                  <span>{r.name}{r.capacity ? ` · ${t("studio.capacityN", { n: r.capacity })}` : ""}</span>
                  <form action={deleteRoomAction}><input type="hidden" name="id" value={r.id} /><Button type="submit" variant="ghost" size="sm">{t("studio.deleteRoom")}</Button></form>
                </div>
              ))}
              <ActionForm action={addRoomAction} submitLabel={t("studio.addRoom")} variant="secondary" hidden={{ location: l.id }} resetOnSuccess>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("studio.fields.roomName")}>{(p) => <Input {...p} name="name" required maxLength={120} />}</Field>
                  <Field label={t("studio.fields.capacity")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="capacity" type="number" min={1} max={1000} />}</Field>
                </div>
              </ActionForm>
            </div>
            {canAssign && (members ?? []).length > 0 && (
              <ActionForm action={saveLocationStaffAction} submitLabel={t("studio.saveStaff")} variant="secondary" hidden={{ location: l.id }}>
                <fieldset>
                  <legend className="text-sm font-semibold">{t("studio.staff")}</legend>
                  <p className="text-xs text-fg-3">{t("studio.staffHint")}</p>
                  {(members ?? []).map((m) => {
                    const pr = m.profiles as unknown as { full_name: string | null; display_name: string | null } | null;
                    return <Checkbox key={m.id} name="members" value={m.id} defaultChecked={(staff ?? []).some((s) => s.location_id === l.id && s.member_id === m.id)} label={pr?.display_name || pr?.full_name || t("studio.teamMember")} />;
                  })}
                </fieldset>
              </ActionForm>
            )}
          </CardBody>
        </Card>
      ))}
      <Card>
        <CardHeader title={t("studio.addLocation")} />
        <CardBody>
          <ActionForm action={saveLocationAction} submitLabel={t("studio.addLocation")} hidden={{ id: "", is_active: "on" }} resetOnSuccess>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t("studio.fields.name")}>{(p) => <Input {...p} name="name" required maxLength={120} />}</Field>
              <Field label={t("studio.fields.address")} optionalLabel={t("common.optional")}>{(p) => <Input {...p} name="address" maxLength={300} />}</Field>
            </div>
          </ActionForm>
        </CardBody>
      </Card>
    </div>
  );
}
