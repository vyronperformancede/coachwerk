"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { LOCALE_COOKIE, locales } from "@/i18n/config";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";

/**
 * Sprachauswahl auf den öffentlichen Seiten (auch ohne Anmeldung). Setzt nur das Sprach-Cookie;
 * angemeldete Personen bekommen die Sprache zusätzlich im eigenen Profil gespeichert (RLS: nur eigene Zeile),
 * damit E-Mails und Push-Texte dieselbe Sprache verwenden.
 */
export async function setLocaleAction(locale: string): Promise<void> {
  const parsed = z.enum(locales).safeParse(locale);
  if (!parsed.success) return;
  const jar = await cookies();
  jar.set(LOCALE_COOKIE, parsed.data, { httpOnly: false, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  const user = await getSessionUser();
  if (user) {
    const supabase = await createClient();
    await supabase.from("profiles").update({ locale: parsed.data }).eq("id", user.id);
  }
  revalidatePath("/", "layout");
}
