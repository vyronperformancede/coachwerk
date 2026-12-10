import { z } from "zod";

const tags = z.array(z.string().trim().min(1).max(40)).max(20);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const API_CLIENT_STATUSES = ["prospect", "onboarding", "active", "paused", "completed"] as const;

export const clientCreate = z.object({
  first_name: z.string().trim().min(1).max(80),
  last_name: z.string().trim().max(80).optional(),
  email: z.string().trim().toLowerCase().email().max(254).optional(),
  phone: z.string().trim().max(40).optional(),
  tags: tags.optional(),
  status: z.enum(API_CLIENT_STATUSES).optional(),
  coaching_start: date.optional(),
}).strict();

export const clientUpdate = clientCreate.partial().extend({ coaching_end: date.nullable().optional() }).strict();

export const taskCreate = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(4000).optional(),
  client_id: z.string().uuid().optional(),
  due_at: z.string().datetime({ offset: true }).optional(),
  priority: z.enum(["low", "normal", "high"]).optional(),
}).strict();

export const taskUpdate = z.object({
  status: z.enum(["open", "in_progress", "done", "cancelled"]).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  due_at: z.string().datetime({ offset: true }).nullable().optional(),
  priority: z.enum(["low", "normal", "high"]).optional(),
}).strict();
