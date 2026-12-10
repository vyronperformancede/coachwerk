import { requireFeature } from "@/server/billing";

export default async function Layout({ children }: LayoutProps<"/app/ernaehrung">) {
  await requireFeature("nutrition");
  return children;
}
