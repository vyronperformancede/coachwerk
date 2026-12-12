import { z } from "zod";
import { locales } from "@/i18n/config";

export const emailSchema = z.string().trim().toLowerCase().email().max(254);
export const passwordSchema = z.string().min(10).max(128);

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    email: emailSchema,
    password: passwordSchema,
    passwordConfirm: z.string(),
    adult: z.literal("on"),
    terms: z.literal("on"),
    accountType: z.enum(["coach", "self"]).default("coach"),
  })
  .refine((d) => d.password === d.passwordConfirm, { path: ["passwordConfirm"], message: "passwordMismatch" });

export const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/);

export const orgSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  focus: z.array(z.enum(["online", "personal", "nutrition", "bodybuilding", "strength", "gym"])).max(6),
  timezone: z.string().min(3).max(64),
  locale: z.enum(locales),
});

/** Abschluss der Registrierung nach Google/Apple (kein Passwort, keine E-Mail-Eingabe). */
export const completeSignupSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  adult: z.literal("on"),
  terms: z.literal("on"),
  accountType: z.enum(["coach", "self"]).default("coach"),
});
