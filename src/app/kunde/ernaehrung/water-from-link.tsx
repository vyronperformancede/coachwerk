"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { Alert } from "@/components/ui/feedback";
import { addWaterAction } from "./actions";

/** Siri/Kurzbefehl: /kunde/ernaehrung?wasser=500 trägt die Menge genau einmal ein; danach ?wasser_ok=500 (nur Hinweis, Neuladen trägt nichts nach). */
export function WaterFromLink({ ml, today }: { ml: number; today: string }) {
  const { t } = useT();
  const router = useRouter();
  const ran = useRef(false);
  const [state, setState] = useState<"busy" | "error">("busy");

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    void addWaterAction(today, ml).then((r) => {
      if (r.ok) router.replace(`/kunde/ernaehrung?wasser_ok=${ml}`);
      else setState("error");
    });
  }, [ml, today, router]);

  if (state === "busy") return null;
  return <Alert tone="warning">{t("errors.generic")}</Alert>;
}
