import { requireFeature } from "@/server/billing";

export default async function Layout({ children }: LayoutProps<"/app/automatisierungen">) {
  await requireFeature("automations");
  return children;
}
