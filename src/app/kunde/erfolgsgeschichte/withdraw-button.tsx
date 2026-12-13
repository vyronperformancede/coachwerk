"use client";
import { useT } from "@/i18n/client";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { withdrawTestimonialAction } from "./actions";

export function WithdrawTestimonialButton() {
  const { t } = useT();
  return <ConfirmButton label={t("loyalty.testimonials.withdraw")} question={t("loyalty.testimonials.withdrawConfirm")} onConfirm={() => withdrawTestimonialAction()} />;
}
