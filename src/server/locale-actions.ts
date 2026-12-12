"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";
import { LOCALE_COOKIE, locales } from "@/i18n/config";
import { syncAuthLocale } from "@/server/auth-locale";

const cookieOpts = { httpOnly: false, sameSite: "lax" as const, path: "/", maxAge: 60 * 60 * 24 * 365 };

/**
 * Sprachwahl auf den öffentlichen Seiten (auch ohne Anmeldung): setzt das Sprach-Cookie.
 * Angemeldete Nutzer bekommen die Wahl zusätzlich im eigenen Profil gespeichert (RLS: nur eigene Zeile),
 * damit E-Mails und Push-Texte dieselbe Sprache verwenden.
 */
export async function setLocaleAction(locale: string): Promise<{ ok: boolean }> {
  const parsed = z.enum(locales).safeParse(locale);
  if (!parsed.success) return { ok: false };
  (await cookies()).set(LOCALE_COOKIE, parsed.data, cookieOpts);
  const user = await getSessionUser();
  if (user) {
    const supabase = await createClient();
    await supabase.from("profiles").update({ locale: parsed.data }).eq("id", user.id);
    await syncAuthLocale(supabase, parsed.data, user.user_metadata?.locale);
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
