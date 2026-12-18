import { pageMetadata } from "@/lib/page-meta";
import { Logo } from "@/components/brand/logo";
import { OfflineTrainer } from "./offline-trainer";

export const generateMetadata = () => pageMetadata("offlineTraining", { robots: { index: false, follow: false } });

/**
 * Training ohne Netz: wird vom Service Worker zwischengespeichert und enthält serverseitig keine Nutzerdaten.
 * Plan, letzte Leistungen und laufende Trainings kommen ausschließlich aus dem Speicher dieses Geräts.
 */
export default function OfflineTrainingPage() {
  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-4 py-4 sm:px-6">
      <div className="mb-4"><Logo compact /></div>
      <OfflineTrainer />
    </main>
  );
}
