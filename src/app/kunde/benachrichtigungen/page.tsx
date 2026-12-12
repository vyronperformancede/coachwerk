import { requireClient } from "@/server/auth";
import { NotificationList } from "@/components/notifications/notification-list";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("notifications");

export default async function ClientNotificationsPage() {
  await requireClient();
  return <NotificationList />;
}
