import { requireFeature } from "@/server/billing";

export default async function Layout({ children }: LayoutProps<"/app/interessenten">) {
  await requireFeature("crm");
  return children;
}
