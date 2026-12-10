import { requireFeature } from "@/server/billing";

export default async function ReportsLayout({ children }: LayoutProps<"/app/statistiken">) {
  await requireFeature("analytics");
  return children;
}
