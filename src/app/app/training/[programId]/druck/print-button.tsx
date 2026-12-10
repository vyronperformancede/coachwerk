"use client";
import { Printer } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  const { t } = useT();
  return (
    <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden />{t("training.editor.print")}
    </Button>
  );
}
