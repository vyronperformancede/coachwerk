import { getT } from "@/i18n/server";
import { formatDate, formatDateTime } from "@/i18n/format";
import { contentLocale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Avatar, Badge, PageHeader } from "@/components/ui/feedback";
import { Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { changeRoleAction, revokeInvitationAction, setPermissionOverrideAction } from "./actions";
import { InviteMemberForm } from "./invite-member-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("team");
const TEAM_ROLES = ["coach", "assistant_coach", "staff", "nutrition_coach"] as const;

export default async function TeamPage() {
  const { membership, permissions } = await requirePermission("team.view");
  const { t, locale } = await getT();
  const canManage = permissions.has("team.manage");
  const supabase = await createClient();
  const [{ data: members }, { data: invitations }, { data: perms }, { data: rolePerms }, { data: overrides }] = await Promise.all([
    supabase.from("organization_members").select("id, role, created_at, user_id, profiles(full_name)")
      .eq("organization_id", membership.organizationId).not("role", "in", "(client,prospect)").eq("status", "active").order("created_at"),
    canManage
      ? supabase.from("invitations").select("id, email, role, expires_at").eq("organization_id", membership.organizationId)
          .neq("role", "client").is("accepted_at", null).is("revoked_at", null).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as { id: string; email: string; role: string; expires_at: string }[] }),
    supabase.from("permissions").select("key, module, description_de, description_en").order("module"),
    supabase.from("role_permissions").select("role, permission_key"),
    supabase.from("member_permission_overrides").select("member_id, permission_key, granted").eq("organization_id", membership.organizationId),
  ]);

  // Übersetzte Beschriftung aus dem Wörterbuch; neue Rechte ohne Eintrag fallen auf die DB-Beschreibung zurück.
  const permissionLabel = (p: { key: string; description_de: string; description_en: string }) => {
    const key = `team.permissionLabels.${p.key.replaceAll(".", "_")}` as MessageKey;
    const label = t(key);
    return label !== key ? label : contentLocale(locale) === "de" ? p.description_de : p.description_en;
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t("team.title")} description={t("team.subtitle")} />
      <Card>
        <ul className="divide-y divide-line">
          {(members ?? []).map((m) => {
            const name = m.profiles?.full_name || "—";
            const roleDefaults = new Set((rolePerms ?? []).filter((r) => r.role === m.role).map((r) => r.permission_key));
            const memberOverrides = new Map((overrides ?? []).filter((o) => o.member_id === m.id).map((o) => [o.permission_key, o.granted]));
            return (
              <li key={m.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center gap-3">
                  <Avatar name={name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{name}</p>
                    <p className="text-xs text-fg-3">{t("team.since")} {formatDate(m.created_at, locale)}</p>
                  </div>
                  {canManage && m.role !== "owner" ? (
                    <form action={changeRoleAction} className="flex gap-2">
                      <input type="hidden" name="id" value={m.id} />
                      <label className="sr-only" htmlFor={`role-${m.id}`}>{t("team.role")}</label>
                      <Select id={`role-${m.id}`} name="role" defaultValue={m.role} className="w-48">
                        {TEAM_ROLES.map((r) => <option key={r} value={r}>{t(`team.roles.${r}`)}</option>)}
                      </Select>
                      <Button type="submit" variant="secondary">{t("common.save")}</Button>
                    </form>
                  ) : (
                    <Badge tone={m.role === "owner" ? "gold" : "neutral"}>{t(`team.roles.${m.role}`)}</Badge>
                  )}
                </div>
                {canManage && m.role !== "owner" && (
                  <details className="mt-3 rounded-lg border border-line bg-bg-2">
                    <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-fg-2">{t("team.permissions")}</summary>
                    <ul className="grid gap-1 p-3 sm:grid-cols-2">
                      {(perms ?? []).map((p) => {
                        const override = memberOverrides.get(p.key);
                        const effective = override ?? roleDefaults.has(p.key);
                        return (
                          <li key={p.key}>
                            <form action={setPermissionOverrideAction} className="flex items-center justify-between gap-2 text-sm">
                              <input type="hidden" name="memberId" value={m.id} />
                              <input type="hidden" name="key" value={p.key} />
                              <span className={effective ? "text-fg" : "text-fg-3"}>{permissionLabel(p)}</span>
                              <span className="flex gap-1">
                                <label className="sr-only" htmlFor={`${m.id}-${p.key}`}>{p.key}</label>
                                <Select id={`${m.id}-${p.key}`} name="value" defaultValue={override === undefined ? "default" : override ? "grant" : "deny"} className="h-9 w-32 text-xs">
                                  <option value="default">{roleDefaults.has(p.key) ? t("team.defaultOn") : t("team.defaultOff")}</option>
                                  <option value="grant">{t("team.grant")}</option>
                                  <option value="deny">{t("team.deny")}</option>
                                </Select>
                                <Button type="submit" size="sm" variant="ghost">{t("common.save")}</Button>
                              </span>
                            </form>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {canManage && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={t("team.invite")} />
            <CardBody><InviteMemberForm /></CardBody>
          </Card>
          <Card>
            <CardHeader title={t("team.invitations")} />
            <CardBody>
              {!invitations?.length ? <p className="text-sm text-fg-3">{t("dashboard.noData")}</p> : (
                <ul className="divide-y divide-line">
                  {invitations.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate">{i.email}</span>
                        <span className="text-xs text-fg-3">{t(`team.roles.${i.role as (typeof TEAM_ROLES)[number]}`)} · {t("team.expires")} {formatDateTime(i.expires_at, locale)}</span>
                      </span>
                      <form action={revokeInvitationAction}>
                        <input type="hidden" name="id" value={i.id} />
                        <Button type="submit" size="sm" variant="ghost">{t("team.revoke")}</Button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}
