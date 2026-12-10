import { z } from "zod";

/** Such- und Blätterparameter der Admin-Listen. */
export const adminListQuery = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  page: z.coerce.number().int().min(0).max(10_000).catch(0).default(0),
});
