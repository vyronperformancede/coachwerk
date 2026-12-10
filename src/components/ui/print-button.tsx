"use client";
import { Printer } from "lucide-react";
import { Button } from "./button";

/** Druckt die aktuelle Seite (Browser-Dialog „Als PDF speichern“ möglich). */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button variant="secondary" className="print:hidden" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden />{label}
    </Button>
  );
}
