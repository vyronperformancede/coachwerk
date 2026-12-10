import { Download, ExternalLink, FileText } from "lucide-react";
import type { getT } from "@/i18n/server";
import { buttonClasses } from "@/components/ui/button";

type T = Awaited<ReturnType<typeof getT>>["t"];

/** Inhalt eines Bibliothekseintrags (Artikeltext als reiner Text, Link, Datei über /api/files). */
export function LibraryContent({ item, t }: {
  item: { kind: "file" | "article" | "link" | "video"; body: string | null; url: string | null; file_id: string | null; file_name: string | null };
  t: T;
}) {
  return (
    <div className="space-y-4">
      {item.kind === "article" && item.body && (
        <div className="whitespace-pre-line break-words text-sm leading-relaxed text-fg">{item.body}</div>
      )}
      {item.url && (
        <div className="space-y-1">
          <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className={buttonClasses("secondary")}>
            <ExternalLink className="size-4" aria-hidden />{t("library.client.openLink")}
          </a>
          <p className="text-xs text-fg-3">{t("library.client.externalHint")} <span className="break-all">{new URL(item.url).hostname}</span></p>
        </div>
      )}
      {item.file_id && (
        <div className="flex flex-wrap items-center gap-3">
          <FileText className="size-5 text-gold" aria-hidden />
          <span className="min-w-0 flex-1 truncate text-sm">{item.file_name ?? t("library.file.current")}</span>
          <a href={`/api/files/${item.file_id}`} target="_blank" rel="noopener" className={buttonClasses("secondary", "sm")}>{t("library.file.open")}</a>
          <a href={`/api/files/${item.file_id}?download=1`} className={buttonClasses("ghost", "sm")}><Download className="size-4" aria-hidden />{t("library.file.download")}</a>
        </div>
      )}
    </div>
  );
}
