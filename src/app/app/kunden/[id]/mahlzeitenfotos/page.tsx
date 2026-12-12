import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/i18n/server";
import { formatDate } from "@/i18n/format";
import type { MessageKey } from "@/i18n/translate";
import { createClient } from "@/lib/supabase/server";
import { requireStaff } from "@/server/auth";
import { requestTime } from "@/lib/time";
import { Card, CardBody } from "@/components/ui/card";
import { Badge, EmptyState, PageHeader } from "@/components/ui/feedback";
import { DeleteMealPhotoCommentButton, MealPhotoCommentForm } from "@/components/nutrition/meal-photo-coach";
import { pageMetadata } from "@/lib/page-meta";

export const generateMetadata = () => pageMetadata("mealPhotos");

/** Mahlzeitenfotos eines Kunden (letzte 60 Tage) mit Kommentaren; Sichtbarkeit über RLS (Kundenzugriff). */
export default async function ClientMealPhotosPage({ params }: PageProps<"/app/kunden/[id]/mahlzeitenfotos">) {
  const { user, permissions } = await requireStaff();
  const { id } = await params;
  const { t, locale } = await getT();
  const supabase = await createClient();
  const { data: client } = await supabase.from("clients").select("id, first_name, last_name").eq("id", id).maybeSingle();
  if (!client) notFound();
  const since = new Date((await requestTime()) - 60 * 86_400_000).toISOString().slice(0, 10);
  const { data: photos } = await supabase.from("meal_photos")
    .select("id, file_id, log_date, slot, note, coach_commented_at, created_at, meal_photo_comments(id, body, is_staff, author_id, created_at)")
    .eq("client_id", id).gte("log_date", since).order("log_date", { ascending: false }).order("created_at", { ascending: false }).limit(200);
  const canComment = permissions.has("nutrition.manage");
  const name = `${client.first_name} ${client.last_name}`.trim();
  const days = [...new Set((photos ?? []).map((p) => p.log_date))];
  const open = (photos ?? []).filter((p) => !p.coach_commented_at).length;

  return (
    <>
      <Link href={`/app/kunden/${id}`} className="mb-2 inline-block text-sm text-fg-2 hover:text-fg">← {name}</Link>
      <PageHeader title={t("mealPhotos.coachTitle")} description={t("mealPhotos.coachSubtitle", { name })}
        actions={open > 0 ? <Badge tone="warning">{t("mealPhotos.uncommented", { count: open })}</Badge> : undefined} />
      {!canComment && <p className="mb-4 text-sm text-fg-3">{t("mealPhotos.readOnly")}</p>}
      {!photos?.length ? <EmptyState title={t("mealPhotos.coachEmpty")} /> : (
        <div className="space-y-6">
          {days.map((d) => (
            <section key={d} aria-labelledby={`mp-day-${d}`}>
              <h2 id={`mp-day-${d}`} className="mb-2 text-sm font-medium text-fg-2">{formatDate(d, locale)}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {photos.filter((p) => p.log_date === d).map((p) => {
                  const slot = t(`nutrition.slots.${p.slot}` as MessageKey);
                  const comments = [...(p.meal_photo_comments ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
                  return (
                    <Card key={p.id} data-testid="coach-meal-photo">
                      <CardBody className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium">{slot}</p>
                          {!p.coach_commented_at && <Badge tone="warning">{t("mealPhotos.awaiting")}</Badge>}
                        </div>
                        <a href={`/api/files/${p.file_id}`} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-line hover:border-gold">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/files/${p.file_id}`} alt={t("mealPhotos.photoAlt", { slot, date: formatDate(d, locale) })} loading="lazy" className="max-h-80 w-full bg-surface-2 object-contain" />
                        </a>
                        {p.note && <p className="text-sm text-fg-2">„{p.note}“</p>}
                        {comments.length > 0 && (
                          <ul className="space-y-2">
                            {comments.map((c) => (
                              <li key={c.id} className={`rounded-lg p-2.5 text-sm ${c.is_staff ? "border border-gold/40 bg-gold/5" : "bg-surface-2"}`}>
                                <div className="flex items-center justify-between gap-2 text-xs text-fg-3">
                                  <span className={c.is_staff ? "font-medium text-gold" : ""}>{c.is_staff ? t("mealPhotos.coach") : t("mealPhotos.client")}</span>
                                  {c.author_id === user.id && <DeleteMealPhotoCommentButton id={c.id} />}
                                </div>
                                <p className="whitespace-pre-line break-words">{c.body}</p>
                              </li>
                            ))}
                          </ul>
                        )}
                        {canComment && <MealPhotoCommentForm photoId={p.id} />}
                      </CardBody>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
