"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/feedback";
import { addWaterAction } from "./actions";

/** Siri/Kurzbefehl: /kunde/ernaehrung?wasser=500 trägt die Menge genau einmal ein und entfernt den Parameter. */
export function WaterFromLink({ ml, today }: { ml: number; today: string }) {
  const { t } = useT();
  const router = useRouter();
  const ran = useRef(false);
  const [state, setState] = useState<"busy" | "ok" | "error">("busy");

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    void addWaterAction(today, ml).then((r) => {
      setState(r.ok ? "ok" : "error");
      router.replace("/kunde/ernaehrung");
    });
  }, [ml, today, router]);

  if (state === "busy") return null;
  return <Alert tone={state === "ok" ? "success" : "warning"} data-testid="water-from-link">
    {state === "ok" ? t("healthSync.siri.waterAdded", { ml: String(ml) }) : t("errors.generic")}
  </Alert>;
}
