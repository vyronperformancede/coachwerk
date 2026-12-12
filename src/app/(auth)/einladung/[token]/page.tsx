import { getT } from "@/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";
import { Alert } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { AcceptForm } from "./accept-form";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("invitation", { robots: { index: false } });

export default async function InvitationPage({ params }: PageProps<"/einladung/[token]">) {
  const { token } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("peek_invitation", { p_token: token });
  const inv = data?.[0];

  if (!inv) return <Alert tone="danger">{t("errors.invitationInvalid")}</Alert>;
  if (inv.used) return <Alert tone="warning">{t("errors.invitationUsed")}</Alert>;
  if (inv.expired) return <Alert tone="warning">{t("errors.invitationExpired")}</Alert>;

  const user = await getSessionUser();
  const next = `/einladung/${encodeURIComponent(token)}`;
  return (
    <>
      <h1 className="text-xl font-semibold">{t("invitation.title", { org: inv.organization_name })}</h1>
      <p className="mb-6 mt-2 text-sm text-fg-2">
        {inv.role === "client" ? t("invitation.textClient", { org: inv.organization_name }) : t("invitation.textTeam", { org: inv.organization_name })}
      </p>
      {user ? (
        <AcceptForm token={token} isClient={inv.role === "client"} />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-fg-2">{t("invitation.loginFirst")}</p>
          <ButtonLink href={`/registrieren?next=${encodeURIComponent(next)}`} className="w-full">{t("auth.login.register")}</ButtonLink>
          <ButtonLink href={`/login?next=${encodeURIComponent(next)}`} variant="secondary" className="w-full">{t("auth.login.submit")}</ButtonLink>
        </div>
      )}
    </>
  );
}
