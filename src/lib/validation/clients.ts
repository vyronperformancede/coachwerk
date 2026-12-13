import { z } from "zod";

export const CLIENT_STATUSES = ["prospect", "invited", "onboarding", "active", "paused", "cancelled", "completed", "archived"] as const;
export const EXPERIENCE = ["none", "beginner", "intermediate", "advanced", "competitive"] as const;

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : null));
const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "date");

export const clientSchema = z
  .object({
    first_name: z.string().trim().min(1).max(80),
    last_name: z.string().trim().max(80).default(""),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .optional()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || z.string().email().safeParse(v).success, "email"),
    phone: optionalText(40),
    coaching_start: optionalDate,
    coaching_end: optionalDate,
    follow_up_at: optionalDate,
    birth_date: optionalDate.refine((v) => v === null || (v >= "1900-01-01" && v <= new Date().toISOString().slice(0, 10)), "date"),
    goals: optionalText(4000),
    training_experience: z.enum(EXPERIENCE).optional().or(z.literal("").transform(() => null)), // "Keine Angabe" setzt zurück (null), statt das Feld auszulassen
    tags: z
      .string()
      .optional()
      .transform((v) =>
        Array.from(new Set((v ?? "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => s.slice(0, 40)))).slice(0, 20),
      ),
  })
  .refine((d) => !d.coaching_start || !d.coaching_end || d.coaching_end >= d.coaching_start, { path: ["coaching_end"], message: "range" });

export type ClientInput = z.infer<typeof clientSchema>;

export const listQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(CLIENT_STATUSES).optional().catch(undefined),
  sort: z.enum(["name", "newest", "end"]).default("name").catch("name"),
  page: z.coerce.number().int().min(1).max(10_000).default(1).catch(1),
});
