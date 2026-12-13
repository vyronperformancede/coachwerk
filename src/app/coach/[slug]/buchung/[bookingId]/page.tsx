import type { Metadata } from "next";
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatMoney } from "@/i18n/format";
import { Card, CardBody } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { createServiceClient } from "@/lib/supabase/server";
import { BOOKING_COOKIE_PREFIX, bookingInviteToken, hashSecret, syncBookingFromStripe } from "@/server/package-booking";
import { getSessionUser } from "@/server/auth";
import type { MessageKey } from "@/i18n/translate";
import { RefreshSoon } from "./refresh-soon";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Bestätigung nach der Zahlung. Details und der direkte Weiter-Link erscheinen nur im Browser, der die Buchung begonnen hat
 * (Cookie-Geheimnis); alle anderen sehen nur einen allgemeinen Hinweis auf die E-Mail.
 */
export default async function BookingDonePage({ params }: PageProps<"/coach/[slug]/buchung/[bookingId]">) {
  const { slug, bookingId } = await params;
  if (!/^[0-9a-f-]{36}$/.test(bookingId)) notFound();
  const { t, locale } = await getT();
  const secret = (await cookies()).get(`${BOOKING_COOKIE_PREFIX}${bookingId}`)?.value;
  const db = createServiceClient();
  const load = () => db.from("package_bookings").select("status, browser_secret_hash, first_name, email, package_name, amount_cents, currency, billing, invitation_sent, organizations(slug, name)")
    .eq("id", bookingId).maybeSingle();
  let { data: b } = await load();
  const owner = !!b && !!secret && b.organizations?.slug === slug
    && timingSafeEqual(Buffer.from(hashSecret(secret)), Buffer.from(b.browser_secret_hash));
  if (!owner || !b) {
    return <div className="mx-auto max-w-xl"><Alert tone="info">{t("packageBooking.done.generic")}</Alert></div>;
  }
  if (b.status === "pending") {
    await syncBookingFromStripe(bookingId);
    b = (await load()).data ?? b;
  }
  const user = await getSessionUser();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      {b.status === "provisioned" ? (
        <>
          <h1 className="text-2xl font-semibold">{t("packageBooking.done.title", { name: b.first_name })}</h1>
          <Card>
            <CardBody className="space-y-2 text-sm">
              <p>{t("packageBooking.done.summary", { package: b.package_name, organization: b.organizations?.name ?? "" })}</p>
              <p className="text-fg-2">{formatMoney(b.amount_cents, locale, b.currency)} · {t(`contracts.billing.${b.billing}` as MessageKey)}</p>
              <p className="break-all text-fg-3">{t("packageBooking.done.mailSent", { email: b.email })}</p>
            </CardBody>
          </Card>
          {b.invitation_sent ? (
            <div className="space-y-2">
              <p className="text-sm text-fg-2">{t("packageBooking.done.nextAccount")}</p>
              <ButtonLink href={`/einladung/${bookingInviteToken(bookingId)}`} className="w-full sm:w-auto">{t("packageBooking.done.createAccount")}</ButtonLink>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-fg-2">{t("packageBooking.done.nextLogin")}</p>
              <ButtonLink href={user ? "/kunde" : "/login?next=/kunde"} className="w-full sm:w-auto">{t("packageBooking.done.openApp")}</ButtonLink>
            </div>
          )}
        </>
      ) : b.status === "pending" ? (
        <>
          <h1 className="text-2xl font-semibold">{t("packageBooking.done.pendingTitle")}</h1>
          <Alert tone="info">{t("packageBooking.done.pending")}</Alert>
          <RefreshSoon />
        </>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">{t("packageBooking.done.failedTitle")}</h1>
          <Alert tone="warning">{t("packageBooking.done.failed")}</Alert>
          <ButtonLink href={`/coach/${slug}`} variant="secondary">{t("coachSite.back")}</ButtonLink>
        </>
      )}
    </div>
  );
}
