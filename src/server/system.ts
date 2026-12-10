import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface SystemNotice {
  maintenance: { enabled: boolean; message: string };
  announcement: { enabled: boolean; message: string; tone: "info" | "warning" | "success" };
}

/** Wartungsmodus und Ankündigung (öffentlich lesbar, vom Super-Admin gepflegt). */
export const loadSystemNotice = cache(async (): Promise<SystemNotice> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("system_notice");
  const d = (data ?? {}) as Partial<SystemNotice>;
  return {
    maintenance: { enabled: d.maintenance?.enabled === true, message: d.maintenance?.message ?? "" },
    announcement: { enabled: d.announcement?.enabled === true, message: d.announcement?.message ?? "", tone: d.announcement?.tone ?? "info" },
  };
});
