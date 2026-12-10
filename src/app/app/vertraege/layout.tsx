import { requireFeature } from "@/server/billing";

export default async function Layout({ children }: LayoutProps<"/app/vertraege">) {
  await requireFeature("crm");
  return children;
}
