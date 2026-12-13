export const TICKET_CATEGORIES = ["question", "bug", "feature", "feedback", "billing", "privacy"] as const;
export const TICKET_STATUSES = ["open", "in_progress", "waiting", "resolved", "closed"] as const;

/** Anhänge an Support-Nachrichten: Bilder (JPEG/PNG/WebP) und PDF, je höchstens 4 MB (Upload-Grenze des Hostings), bis zu 5 je Nachricht. */
export const SUPPORT_MAX_BYTES = 4 * 1024 * 1024;
export const SUPPORT_MAX_FILES = 5;
export const SUPPORT_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
