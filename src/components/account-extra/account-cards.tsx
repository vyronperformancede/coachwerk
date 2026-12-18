import { MonitorSmartphone, Newspaper } from "lucide-react";
import { getT } from "@/i18n/server";
import { brand } from "@/config/brand";
import { createClient } from "@/lib/supabase/server";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { NewsletterToggle } from "./newsletter-toggle";
import { DeviceCodeForm } from "./device-code-form";

/** Einstellungen (Coach + Kunde): Geräte-Wechsel per QR-Code und – für Coaches/Selbst-Tracker – Monats-Newsletter. */
export async function AccountExtraCards() {
  const { t } = await getT();
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_newsletter");
  const nl = (data ?? { eligible: false, optOut: false }) as { eligible: boolean; optOut: boolean };
  return (
    <>
      <Card id="neues-geraet">
        <CardHeader title={<span className="inline-flex items-center gap-2"><MonitorSmartphone className="size-4 text-gold" aria-hidden />{t("accountExtra.device.title")}</span>}
          description={t("accountExtra.device.text")} />
        <CardBody><DeviceCodeForm /></CardBody>
      </Card>
      {nl.eligible && (
        <Card id="newsletter">
          <CardHeader title={<span className="inline-flex items-center gap-2"><Newspaper className="size-4 text-gold" aria-hidden />{t("accountExtra.newsletter.title")}</span>}
            description={t("accountExtra.newsletter.text", { product: brand.productName })} />
          <CardBody><NewsletterToggle on={!nl.optOut} /></CardBody>
        </Card>
      )}
    </>
  );
}
