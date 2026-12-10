import { requireFeature } from "@/server/billing";

export default async function Layout({ children }: LayoutProps<"/app/kalender">) {
  await requireFeature("calendar");
  return children;
}
