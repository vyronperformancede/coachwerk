import type { Metadata } from "next";
import { requireStaff } from "@/server/auth";
import { NotificationList } from "@/components/notifications/notification-list";

export const metadata: Metadata = { title: "Benachrichtigungen" };

export default async function StaffNotificationsPage() {
  await requireStaff();
  return <NotificationList />;
}
