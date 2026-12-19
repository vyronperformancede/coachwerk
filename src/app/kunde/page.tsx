import Link from "next/link";
import { loadOpenPulse } from "@/server/coach-feedback";
import { PulseCard } from "@/components/coach-s3/pulse-card";
import { OnboardingChecklist } from "@/components/growth/onboarding-checklist";
import { InstallHint } from "@/components/pwa/install-hint";
import { ClipboardCheck, Clapperboard, Dumbbell, FileSignature, Gift, Hourglass, ListTodo, Play, Salad, Scale, Sparkles } from "lucide-react";
import { getT } from "@/i18n/server";
import { formatDate, formatNumber } from "@/i18n/format";
import { createClient } from "@/lib/supabase/server";
import { getActiveMembership, getProfile } from "@/server/auth";
import { loadOrgFeatures, loadPersonalEntitlements } from "@/server/billing";
import { loadClientDiscoveries } from "@/server/discovery";
import { DiscoveryCard } from "@/components/discovery/discovery-card";
import { loadOrgTz, loadUpcoming } from "@/server/calendar";
import { loadUnreadTotal } from "@/server/messaging";
import { loadTodayPlan } from "@/server/training";
import { loadNutritionStructure, dayForWeekday } from "@/server/nutrition";
import { loadHabits } from "@/server/daily";
import { countClientLibraryOpen } from "@/server/library";
import { loadUnseenAchievements } from "@/server/achievements";
import { BadgeIcon, badgeName } from "@/components/achievements/badge";
import { ACHIEVEMENT_METRICS, type AchievementMetric } from "@/lib/achievements";
import { isDone, isDueOn } from "@/lib/habits";
import { isReviewSeason, yearOptions } from "@/lib/progress/year-review";
import { defaultWeek, isTeaserDay } from "@/lib/progress/week-recap";
import { countWeekWorkouts } from "@/server/week-recap";
import { nextDueDate } from "@/lib/checkins/questions";
import { isoDateInTz, weekdayIndex } from "@/lib/training-schedule";
import { requestTime } from "@/lib/time";
import { zonedToUtc } from "@/lib/calendar";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ButtonLink } from "@/components/ui/button";
import { Alert, EmptyState } from "@/components/ui/feedback";
import { AppointmentCard } from "@/components/calendar/appointment-card";
import { ClientTaskList } from "./task-list";
import { pageMetadata } from "@/lib/page-meta";
import { loadAppBranding } from "@/server/app-branding";
import { DailyCheckCard } from "@/components/loyalty/daily-check-card";
import { GoalForecastSummary } from "@/components/progress/goal-forecast-summary";
import { loadRecoveryState } from "@/server/recovery";
import { RecoveryCard } from "@/components/recovery/recovery-card";

// Startseite liegt im selben Segment wie das Layout: dessen Titelvorlage (Coach-Branding) greift hier nicht, daher direkt
export async function generateMetadata() {
  const meta = await pageMetadata("home");
  const m = await getActiveMembership("client").catch(() => null);
  const b = m && m.kind !== "personal" ? await loadAppBranding(m.organizationId) : null;
  return b ? { ...meta, title: { absolute: `${String(meta.title)} · ${b.appName}` } } : meta;
}

const shift = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export default async function ClientHome() {
  const { t, locale } = await getT();
  const membership = await getActiveMembership("client");
  const profile = await getProfile();
  if (!membership) return <Alert tone="info">{t("client.noOrg")}</Alert>;
  const supabase = await createClient();
  const { data: me } = await supabase.from("clients").select("id").eq("organization_id", membership.organizationId).eq("user_id", profile!.id).maybeSingle();
  if (!me) return <Alert tone="info">{t("client.noOrg")}</Alert>;
  await supabase.rpc("sync_due_checkins", { p_client: me.id });
  const tz = await loadOrgTz(membership.organizationId);
  const today = isoDateInTz(new Date(requestTime()), tz);
  const features = await loadOrgFeatures(membership.organizationId);
  const { data: testimonial } = membership.kind === "personal" ? { data: null } : await supabase.from("client_testimonials").select("status").eq("client_id", me.id).maybeSingle();
  const { data: referralRaw } = membership.kind === "personal" ? { data: null } : await supabase.rpc("my_client_referral", { p_create: false });
  const referralReward = (referralRaw as { reward?: string } | null)?.reward ?? null;
  const openPulse = membership.kind === "personal" ? null : await loadOpenPulse(me.id);
  const { data: socialConsent } = membership.kind === "personal" ? { data: null } : await supabase.from("client_social_consents").select("status").eq("client_id", me.id).maybeSingle();
  const { count: unsignedContracts } = membership.kind === "personal" ? { count: 0 } : await supabase.from("goal_contracts").select("id", { count: "exact", head: true }).eq("client_id", me.id).eq("status", "active").is("client_signed_at", null);
  const { count: readyCapsules } = await supabase.from("time_capsules").select("id", { count: "exact", head: true }).eq("client_id", me.id).is("opened_at", null).lte("open_on", today);

  const [
    { data: tasks }, { data: notes }, { data: openCheckins }, { data: pendingContract }, { data: schedules },
    { data: settings }, { data: weights }, { data: openSession }, { data: doneToday },
    nextAppts, unread, plan, habits, docs, { data: anamnesisForm }, { data: anamnesis }, unseenAchievements,
  ] = await Promise.all([
    supabase.from("tasks").select("id, title, status, due_at").eq("client_id", me.id).eq("audience", "client").in("status", ["open", "in_progress"]).order("due_at", { nullsFirst: false }).limit(5),
    supabase.from("client_notes").select("id, body, created_at").eq("client_id", me.id).eq("visibility", "shared").order("created_at", { ascending: false }).limit(3),
    supabase.from("checkins").select("id, title, due_date").eq("client_id", me.id).eq("status", "open").order("due_date").limit(3),
    supabase.from("coaching_contracts").select("id").eq("client_id", me.id).eq("status", "pending").limit(1).maybeSingle(),
    supabase.from("checkin_schedules").select("interval_days, start_date").eq("client_id", me.id).eq("active", true),
    supabase.from("client_nutrition_settings").select("hide_calories, hide_body_weight").eq("client_id", me.id).maybeSingle(),
    supabase.from("body_measurements").select("measured_on, value").eq("client_id", me.id).eq("metric_key", "weight").gte("measured_on", shift(today, -60)).order("measured_on", { ascending: false }).limit(60),
    supabase.from("workout_sessions").select("id").eq("client_id", me.id).in("status", ["in_progress", "paused"]).order("started_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("workout_sessions").select("id").eq("client_id", me.id).eq("status", "completed").gte("finished_at", (zonedToUtc(`${today}T00:00`, tz) ?? new Date(`${today}T00:00:00Z`)).toISOString()).limit(1),
    loadUpcoming(1, { clientId: me.id }),
    loadUnreadTotal(),
    loadTodayPlan(me.id, today),
    loadHabits(supabase, me.id, today, { includePaused: false }),
    countClientLibraryOpen(membership.organizationId, me.id),
    supabase.from("onboarding_forms").select("enabled").eq("organization_id", membership.organizationId).maybeSingle(),
    supabase.from("onboarding_responses").select("id").eq("client_id", me.id).maybeSingle(),
    loadUnseenAchievements(me.id),
  ]);
  // Wochen-Video: montags bis mittwochs, wenn in der Vorwoche trainiert wurde
  const weekTeaser = isTeaserDay(today) && (await countWeekWorkouts(supabase, me.id, defaultWeek(today), tz)) > 0;
  const { data: dailyToday } = await supabase.from("daily_checks").select("mood, energy, sleep").eq("client_id", me.id).eq("log_date", today).maybeSingle();
  // Erholungsampel nur, wenn eingeschaltet (Einwilligung); Tagesform fließt mit ein
  const recovery = await loadRecoveryState(me.id, today, { withFeel: true });
  const newAchievements = unseenAchievements.filter((a): a is { metric: AchievementMetric; threshold: number; tier: number } => (ACHIEVEMENT_METRICS as readonly string[]).includes(a.metric));
  // Persönlicher Bereich eines Selbst-Trackers: keine Coach-Hinweise (Anamnese, Pläne, Aufgaben)
  const personal = membership.kind === "personal";
  const personalPlan = personal ? await loadPersonalEntitlements() : null;
  const anamnesisOpen = !personal && !anamnesis && (anamnesisForm?.enabled ?? true);

  // Ernährung heute (nur mit Tariffunktion)
  let nutrition: { planName: string | null; kcalTarget: number | null; proteinTarget: number | null; kcal: number; protein: number; count: number } | null = null;
  if (features.has("nutrition")) {
    const [{ data: assignment }, { data: logs }] = await Promise.all([
      supabase.from("nutrition_assignments").select("plan_id, nutrition_plans(name)").eq("client_id", me.id).in("status", ["active", "scheduled"])
        .lte("start_date", today).or(`end_date.is.null,end_date.gte.${today}`).order("start_date", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("nutrition_logs").select("kcal, protein_g").eq("client_id", me.id).eq("log_date", today),
    ]);
    let day = null;
    if (assignment) {
      const { data: versionId } = await supabase.rpc("nutrition_version_on", { p_plan: assignment.plan_id, p_date: today });
      if (versionId) day = dayForWeekday(await loadNutritionStructure(versionId), weekdayIndex(today)) ?? null;
    }
    nutrition = {
      planName: assignment?.nutrition_plans?.name ?? null,
      kcalTarget: day?.kcal_target ?? null, proteinTarget: day?.protein_target_g ?? null,
      kcal: (logs ?? []).reduce((s, l) => s + Number(l.kcal ?? 0), 0),
      protein: (logs ?? []).reduce((s, l) => s + Number(l.protein_g ?? 0), 0),
      count: logs?.length ?? 0,
    };
  }

  const nextScheduled = (schedules ?? []).map((s) => nextDueDate(s.start_date, s.interval_days, today)).sort()[0] ?? null;
  const dueHabits = habits.habits.filter((h) => isDueOn(h, today));
  const habitsDone = dueHabits.filter((h) => isDone(h, habits.logMaps.get(h.id)?.get(today))).length;
  const latestWeight = weights?.[0] ? Number(weights[0].value) : null;
  const weight30 = weights?.find((w) => w.measured_on <= shift(today, -30));
  const weightChange = latestWeight != null && weight30 ? latestWeight - Number(weight30.value) : null;
  const hideWeight = settings?.hide_body_weight ?? false;
  const hideCalories = settings?.hide_calories ?? false;
  const trainable = plan.todayDay && !plan.todayDay.is_rest && plan.todayDay.exercises.length > 0;
  const startHref = openSession ? `/kunde/training/session?id=${openSession.id}`
    : trainable && plan.assignment ? `/kunde/training/session?day=${plan.todayDay!.key}&assignment=${plan.assignment.id}` : "/kunde/training";
  const firstName = (profile?.full_name || "").split(" ")[0];
  const nf = (v: number, d = 0) => formatNumber(v, locale, d);

  const quick = [
    { href: startHref, label: openSession ? t("client.quickContinue") : t("client.quickTraining"), icon: Dumbbell },
    ...(features.has("nutrition") ? [{ href: "/kunde/ernaehrung", label: t("client.quickMeal"), icon: Salad }] : []),
    ...(!hideWeight ? [{ href: "/kunde/fortschritt?metric=weight", label: t("client.quickWeight"), icon: Scale }] : []),
    openCheckins?.length ? { href: `/kunde/check-ins/${openCheckins[0].id}`, label: t("client.quickCheckin"), icon: ClipboardCheck } : { href: "/kunde/gewohnheiten", label: t("client.quickHabits"), icon: ListTodo },
  ];

  const discoveries = await loadClientDiscoveries(membership.organizationId, me.id, personal).catch(() => []);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("client.welcome", { name: firstName })}</h1>
        <p className="mt-1 text-sm text-fg-2">{personal ? t("client.subtitle") : t("client.yourCoach", { org: membership.organizationName })}</p>
      </div>
      <InstallHint />
      {personal && personalPlan && (personalPlan.status === "trialing" || !personalPlan.active) && (
        <Link href="/kunde/abo" className="flex min-h-12 items-center rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-5 py-3 text-sm hover:border-gold" data-testid="personal-plan-banner">
          {personalPlan.active && personalPlan.trialEnd ? t("consumerBilling.bannerTrial", { date: formatDate(personalPlan.trialEnd, locale) }) : t("consumerBilling.bannerInactive")}
        </Link>
      )}
      {personal && <OnboardingChecklist orgId={membership.organizationId} kind="personal" />}
      <DiscoveryCard items={discoveries} audience="client" />

      {referralReward && (
        <Link href="/kunde/weiterempfehlen" className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-3 text-sm hover:border-gold" data-testid="referral-banner">
          <Gift className="size-4 shrink-0 text-gold" aria-hidden /><span>{t("coachGrowth.client.homeBanner", { reward: referralReward })}</span>
        </Link>
      )}

      {(unsignedContracts ?? 0) > 0 && (
        <Link href="/kunde/zielvertrag" className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] border border-gold/60 bg-gold/10 px-5 py-3 text-sm font-medium hover:border-gold" data-testid="contract-banner">
          <FileSignature className="size-4 shrink-0 text-gold" aria-hidden />{t("smart.contract.homeBanner")}
        </Link>
      )}
      {(readyCapsules ?? 0) > 0 && (
        <Link href="/kunde/einblicke" className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] border border-gold/60 bg-gold/10 px-5 py-3 text-sm font-medium hover:border-gold" data-testid="capsule-banner">
          <Hourglass className="size-4 shrink-0 text-gold" aria-hidden />{t("smart.insights.homeCapsule")}
        </Link>
      )}
      {newAchievements.length > 0 && (
        <Link href="/kunde/erfolge" className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] border border-gold/60 bg-gold/10 px-5 py-3 text-sm hover:border-gold" data-testid="achievement-banner">
          <BadgeIcon metric={newAchievements[0].metric} badge={{ tier: newAchievements[0].tier, unlockedAt: "new" }} size="sm" />
          <span className="min-w-0 flex-1 font-medium">
            {newAchievements.length === 1
              ? t("achievements.bannerOne", { name: badgeName(t, locale, newAchievements[0].metric, newAchievements[0].threshold) })
              : t("achievements.bannerMany", { count: newAchievements.length })}
          </span>
          <span className="shrink-0 text-gold">{t("achievements.bannerCta")}</span>
        </Link>
      )}
      {openPulse && <PulseCard id={openPulse.id} />}
      {testimonial?.status === "requested" && (
        <Link href="/kunde/erfolgsgeschichte" className="flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-5 py-3 text-sm hover:border-gold" data-testid="testimonial-banner">
          <span>{t("loyalty.testimonials.banner")}</span>
          <span className="shrink-0 text-gold">{t("loyalty.testimonials.bannerCta")}</span>
        </Link>
      )}
      {socialConsent?.status === "requested" && (
        <Link href="/kunde/erfolgspost" className="flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-5 py-3 text-sm hover:border-gold" data-testid="social-consent-banner">
          <span>{t("socialPost.client.banner")}</span>
          <span className="shrink-0 text-gold">{t("socialPost.client.bannerCta")}</span>
        </Link>
      )}
      {weekTeaser && (
        <Link href="/kunde/wochenvideo" className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] border border-gold/60 bg-gold/10 px-5 py-3 text-sm hover:border-gold" data-testid="week-video-teaser">
          <Clapperboard className="size-5 shrink-0 text-gold" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{t("weekRecap.teaser.title")}</span>
            <span className="block text-fg-2">{t("weekRecap.teaser.text")}</span>
            <span className="mt-1 block font-medium text-gold">{t("weekRecap.teaser.cta")}</span>
          </span>
        </Link>
      )}
      {isReviewSeason(today) && (
        <Link href="/kunde/jahresrueckblick" className="flex min-h-12 items-center gap-3 rounded-[var(--radius-card)] border border-gold/60 bg-gold/10 px-5 py-3 text-sm hover:border-gold" data-testid="year-review-teaser">
          <Sparkles className="size-5 shrink-0 text-gold" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{t("loyalty.yearReview.teaser.title", { year: yearOptions(today).defaultYear })}</span>
            <span className="block text-fg-2">{t("loyalty.yearReview.teaser.text")}</span>
            <span className="mt-1 block font-medium text-gold">{t("loyalty.yearReview.teaser.cta")}</span>
          </span>
        </Link>
      )}
      {anamnesisOpen && (
        <Link href="/kunde/anamnese" className="flex min-h-12 items-center rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-5 py-3 text-sm hover:border-gold">
          {t("anamnesis.homeBanner")}
        </Link>
      )}
      {pendingContract && (
        <Link href={`/kunde/vertrag/${pendingContract.id}`} className="flex min-h-12 items-center rounded-[var(--radius-card)] border border-warning/40 bg-warning/10 px-5 py-3 text-sm hover:border-warning">
          {t("contracts.client.pending")}
        </Link>
      )}
      {docs.needsAck > 0 && (
        <Link href="/kunde/dokumente" className="flex min-h-12 items-center rounded-[var(--radius-card)] border border-warning/40 bg-warning/10 px-5 py-3 text-sm hover:border-warning">
          {t("client.documentsOpen", { count: docs.needsAck })}
        </Link>
      )}
      {unread > 0 && (
        <Link href="/kunde/nachrichten" className="flex min-h-12 items-center justify-between rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-5 py-3 text-sm hover:border-gold">
          <span>{t("dashboard.unreadMessages")}</span>
          <span className="font-semibold text-gold">{unread}</span>
        </Link>
      )}

      <nav aria-label={t("client.quick")} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {quick.map((q) => (
          <Link key={q.label} href={q.href} className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-line bg-surface p-3 text-center text-sm hover:border-gold/60 focus-visible:outline-2 focus-visible:outline-gold">
            <q.icon className="size-6 text-gold" aria-hidden />
            <span>{q.label}</span>
          </Link>
        ))}
      </nav>

      <DailyCheckCard key={today} initial={{ mood: dailyToday?.mood ?? null, energy: dailyToday?.energy ?? null, sleep: dailyToday?.sleep ?? null }} />

      {recovery && <RecoveryCard state={recovery} date={today} variant="compact" />}

      <Card>
        <CardHeader title={t("client.todayTraining")} description={plan.assignment?.workout_programs?.name ?? undefined} />
        <CardBody>
          {doneToday?.length ? <p className="mb-3 text-sm text-success">{t("client.trainedToday")}</p> : null}
          {!plan.assignment || !plan.plan ? <p className="text-sm text-fg-2">{t(personal ? "client.noTrainingPlanSelf" : "client.noTrainingPlan")}</p>
            : !trainable ? <p className="text-sm text-fg-2">{t("client.restDay")}</p>
            : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  {plan.todayDay!.name && <p className="font-medium text-gold">{plan.todayDay!.name}</p>}
                  <p className="text-sm text-fg-2">{t("client.exercisesCount", { count: plan.todayDay!.exercises.length })}</p>
                </div>
                <ButtonLink href={startHref}><Play className="size-4" aria-hidden />{openSession ? t("client.quickContinue") : t("client.quickTraining")}</ButtonLink>
              </div>
            )}
        </CardBody>
      </Card>

      {nutrition && (
        <Card>
          <CardHeader title={t("client.todayNutrition")} description={nutrition.planName ?? undefined} />
          <CardBody className="space-y-2 text-sm">
            {!nutrition.planName && !personal && <p className="text-fg-2">{t("client.noNutritionPlan")}</p>}
            {nutrition.count === 0 ? <p className="text-fg-2">{t("client.nothingLogged")}</p> : !hideCalories && (
              <>
                <p>{nutrition.kcalTarget ? t("client.kcalProgress", { logged: nf(nutrition.kcal), target: nf(nutrition.kcalTarget) }) : t("client.kcalLogged", { logged: nf(nutrition.kcal) })}</p>
                {nutrition.kcalTarget ? (
                  <div className="h-2 overflow-hidden rounded-full bg-bg-2" role="meter" aria-valuemin={0} aria-valuemax={nutrition.kcalTarget} aria-valuenow={Math.round(nutrition.kcal)} aria-label={t("client.todayNutrition")}>
                    <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (nutrition.kcal / nutrition.kcalTarget) * 100)}%` }} />
                  </div>
                ) : null}
                {nutrition.proteinTarget ? <p className="text-fg-2">{t("client.proteinProgress", { logged: nf(nutrition.protein), target: nf(nutrition.proteinTarget) })}</p> : null}
              </>
            )}
            <Link href="/kunde/ernaehrung" className="inline-block text-gold hover:underline">{t("client.quickMeal")}</Link>
          </CardBody>
        </Card>
      )}

      {(openCheckins?.length || nextScheduled) ? (
        <Card>
          <CardHeader title={openCheckins?.length ? t("checkinClient.open") : t("client.nextCheckin")} />
          {openCheckins?.length ? (
            <ul className="divide-y divide-line">
              {openCheckins.map((c) => (
                <li key={c.id}>
                  <Link href={`/kunde/check-ins/${c.id}`} className="flex min-h-12 items-center justify-between gap-3 px-5 py-2.5 hover:bg-surface-2">
                    <span className="truncate text-sm">{c.title}</span>
                    <span className="text-sm text-gold">{t("checkinClient.start")}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <CardBody><p className="text-sm text-fg-2">{t("client.nextCheckinOn", { date: formatDate(nextScheduled!, locale) })}</p></CardBody>}
        </Card>
      ) : null}

      {nextAppts.length > 0 && (
        <Card>
          <CardHeader title={t("calendar.nextAppointment")} />
          <CardBody><AppointmentCard a={nextAppts[0]} href="/kunde/kalender" t={t} locale={locale} tz={tz} showDate showClient={false} /></CardBody>
        </Card>
      )}

      <GoalForecastSummary clientId={me.id} orgId={membership.organizationId} today={today} basePath="/kunde/fortschritt" mode="client" hideWeight={hideWeight} />

      <div className="grid gap-5 sm:grid-cols-2">
        {!hideWeight && (
          <Card>
            <CardHeader title={t("client.progressTitle")} />
            <CardBody className="space-y-1 text-sm">
              {latestWeight == null ? <p className="text-fg-2">{t("client.noWeight")}</p> : (
                <>
                  <p>{t("client.weightLatest", { value: nf(latestWeight, 1) })}</p>
                  {weightChange != null && <p className="text-fg-2">{t("client.weightChange30", { change: `${weightChange >= 0 ? "+" : "−"}${nf(Math.abs(weightChange), 1)}` })}</p>}
                </>
              )}
              <Link href="/kunde/fortschritt" className="inline-block text-gold hover:underline">{t("progress.open")}</Link>
            </CardBody>
          </Card>
        )}
        {dueHabits.length > 0 && (
          <Card>
            <CardHeader title={t("client.habitsToday")} />
            <CardBody className="space-y-1 text-sm">
              <p>{t("client.habitsDone", { done: habitsDone, total: dueHabits.length })}</p>
              <Link href="/kunde/gewohnheiten" className="inline-block text-gold hover:underline">{t("client.quickHabits")}</Link>
            </CardBody>
          </Card>
        )}
      </div>

      {!personal && (
        <Card>
          <CardHeader title={t("client.openTasks")} action={<Link href="/kunde/aufgaben" className="text-sm text-gold hover:underline">{t("client.allTasks")}</Link>} />
          <CardBody>{tasks?.length ? <ClientTaskList tasks={tasks} /> : <EmptyState title={t("client.noTasks")} />}</CardBody>
        </Card>
      )}

      {notes && notes.length > 0 && (
        <Card>
          <CardHeader title={t("client.coachNotes")} />
          <ul className="divide-y divide-line">
            {notes.map((n) => (
              <li key={n.id} className="px-5 py-3">
                <p className="text-xs text-fg-3">{formatDate(n.created_at, locale)}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm">{n.body}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
