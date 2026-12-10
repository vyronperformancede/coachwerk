import { requireFeature } from "@/server/billing";

export default async function Layout({ children }: LayoutProps<"/app/zahlungen">) {
  await requireFeature("payments");
  return children;
}
