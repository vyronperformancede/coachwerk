import type { Metadata } from "next";
import { requireClient } from "@/server/auth";
import { NotificationList } from "@/components/notifications/notification-list";

export const metadata: Metadata = { title: "Benachrichtigungen" };

export default async function ClientNotificationsPage() {
  await requireClient();
  return <NotificationList />;
}
