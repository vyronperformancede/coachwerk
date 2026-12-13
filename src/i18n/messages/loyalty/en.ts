import type { LoyaltyMessages } from "./de";

/** Retention: year in review and more (client app). */
export const enLoyalty: LoyaltyMessages = {
  yearReview: {
    action: "Year in review",
    title: "Your {year}",
    subtitle: "Your training year as an image in the {product} look – for your story or feed. You decide what is shown.",
    year: "Year",
    statsLabel: "What should be shown?",
    statsHint: "Nothing is preselected. Choose up to {max} values. Only values with entries in this year are offered.",
    noStats: "There is nothing to show for this year yet. Finish a workout or log cardio, habits or nutrition – then your year appears here.",
    privacy: "Body weight and health values are deliberately left out. The image is created only for you; we do not store it. Only share what you want to show publicly.",
    previewAlt: "Preview of the year in review",
    fileName: "year-in-review",
    shareText: "My {year} with {product}",
    stats: {
      workouts: "Workouts",
      training_hours: "Hours of training",
      volume_kg: "Weight moved",
      records: "New personal bests",
      week_streak: "Training weeks in a row",
      active_days: "Active days",
      habit_checks: "Habits completed",
      activities: "Cardio sessions",
      activity_km: "Cardio distance",
      nutrition_days: "Days of food logged",
      checkins: "Check-ins",
      badges: "New badges",
      top_exercise: "Favourite exercise",
    },
    units: { kg: "kg", t: "t", lb: "lb", km: "km", mi: "mi", sets: "{count} sets" },
    card: {
      title: "My {year}",
      titleName: "{name} · {year}",
      empty: "Next year will be strong.",
      cta: "Start your year with {product}",
    },
    teaser: {
      title: "Your {year} is wrapped",
      text: "See what you achieved this year and share it as a story.",
      cta: "Open year in review",
    },
  },
};
