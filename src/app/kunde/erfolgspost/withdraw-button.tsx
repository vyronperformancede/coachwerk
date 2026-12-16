"use client";
import { useT } from "@/i18n/client";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { withdrawSocialConsentAction } from "./actions";

export function WithdrawSocialConsentButton() {
  const { t } = useT();
  return <ConfirmButton label={t("socialPost.client.withdraw")} question={t("socialPost.client.withdrawConfirm")} onConfirm={() => withdrawSocialConsentAction()} />;
}
