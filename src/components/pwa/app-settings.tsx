import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { pushConfig } from "@/server/push";
import { NotificationPreferencesForm, type NotificationPrefs } from "./notification-preferences-form";
import { PushToggle } from "./push-toggle";
import { InstallHint } from "./install-hint";

/** Einstellungen-Karten für Benachrichtigungen, Push und App-Version (Coach- und Kundenbereich). */
export async function NotificationAndAppSettings({ userId }: { userId: string }) {
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.from("notification_preferences").select("channels, quiet_enabled, quiet_start, quiet_end, timezone").eq("user_id", userId).maybeSingle();
  const prefs: NotificationPrefs = {
    channels: (data?.channels ?? {}) as NotificationPrefs["channels"],
    quiet_enabled: data?.quiet_enabled ?? false,
    quiet_start: (data?.quiet_start ?? "22:00").slice(0, 5),
    quiet_end: (data?.quiet_end ?? "07:00").slice(0, 5),
    timezone: data?.timezone ?? "Europe/Berlin",
  };
  const build = process.env.NEXT_PUBLIC_BUILD_TIME ?? "";
  return (
    <>
      <Card id="benachrichtigungen">
        <CardHeader title={t("notifications.prefs.title")} />
        <CardBody><NotificationPreferencesForm prefs={prefs} /></CardBody>
      </Card>
      <Card>
        <CardHeader title={t("pwa.appTitle")} />
        <CardBody className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium text-fg">{t("push.title")}</p>
            <p className="text-xs text-fg-3">{t("push.intro")}</p>
            <PushToggle publicKey={pushConfig().publicKey} />
          </div>
          <InstallHint always />
          <p className="text-xs text-fg-3">{t("pwa.version")}: {process.env.NEXT_PUBLIC_APP_VERSION}{build ? ` (${build.slice(0, 16).replace("T", " ")} UTC)` : ""}</p>
        </CardBody>
      </Card>
    </>
  );
}
