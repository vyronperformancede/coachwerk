"use client";
import { useRouter, usePathname } from "next/navigation";
import { Compass } from "lucide-react";
import { useT } from "@/i18n/client";
import { Button } from "@/components/ui/button";
import { startTour } from "./tour-guide";

/** Startet die Einführungstour erneut (auf der Startseite, dort sind alle hervorgehobenen Bereiche sichtbar). */
export function TourRestartButton({ home }: { home: "/app" | "/kunde" }) {
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Button variant="secondary" size="sm" data-testid="tour-restart" onClick={() => (pathname === home ? startTour() : router.push(`${home}?tour=1`))}>
      <Compass className="size-4" aria-hidden />{t("workspace.tour.restart")}
    </Button>
  );
}
