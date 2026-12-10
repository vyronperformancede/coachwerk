import "server-only";
import { loadAppointmentTypes, loadHosts } from "@/server/calendar";

/** Kombinationen Termintyp × Gastgeber für die Erstgespräch-Buchung im Formular. */
export async function loadBookingOptions(orgId: string) {
  const [types, hosts] = await Promise.all([loadAppointmentTypes(), loadHosts(orgId)]);
  return types.flatMap((ty) => hosts.map((h) => ({ value: `${ty.id}|${h.id}`, label: `${ty.name} · ${h.name}` })));
}
