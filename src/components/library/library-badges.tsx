import { FileText, Link2, PlayCircle, ScrollText } from "lucide-react";
import type { getT } from "@/i18n/server";
import { Badge } from "@/components/ui/feedback";

type T = Awaited<ReturnType<typeof getT>>["t"];
const KIND_ICON = { file: FileText, article: ScrollText, link: Link2, video: PlayCircle } as const;

export function KindIcon({ kind }: { kind: keyof typeof KIND_ICON }) {
  const Icon = KIND_ICON[kind];
  return <Icon className="size-5 shrink-0 text-gold" aria-hidden />;
}

export function LibraryStatusBadge({ status, t }: { status: "draft" | "published" | "archived"; t: T }) {
  return <Badge tone={status === "published" ? "success" : status === "draft" ? "neutral" : "warning"}>{t(`library.statuses.${status}`)}</Badge>;
}
