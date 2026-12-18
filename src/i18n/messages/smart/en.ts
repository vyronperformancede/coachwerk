import type { deSmart } from "./de";

export const enSmart: typeof deSmart = {
  training: {
    moreOptions: "More start options",
    short: {
      button: "Start 15-minute version",
      hint: "Short on time? 3 exercises, 2 sets each, short rests. Better than skipping.",
      notice: "15-minute version: {n} exercises, 2 sets each, rests of 60 s at most.",
    },
    comeback: {
      title: "Comeback plan",
      lead: "You took a {days}-day break from training. Ease back in: your next workouts start with less weight and build up on their own.",
      step: "Next workout: {n} of {total}, weights −{pct}%",
      steps: "Steps: −30%, −20%, −20%, −10%, −10%, then back to the plan.",
      start: "Start with comeback plan",
      notice: "Comeback plan, workout {n} of {total}: weights reduced by {pct}%.",
    },
    travel: {
      title: "Travel mode",
      lead: "In a hotel or on the road? Pick what you have. Exercises that need missing equipment are replaced with exercises for the same muscle.",
      start: "Start with this equipment",
      notice: "Travel mode: {n} exercises adapted to your equipment.",
      noticeNone: "Travel mode: all exercises already fit your equipment.",
    },
    ghost: {
      title: "Me vs. my past self",
      off: "Off",
      weeks: "{n} wks ago",
      column: "{n} wks ago",
      ahead: "{n} better",
      even: "{n} equal",
      behind: "{n} weaker",
      volume: "Volume today {me} kg · back then {then} kg",
      empty: "There is no workout with these exercises from that time yet.",
      hint: "Tick off sets and see if you are stronger than {n} weeks ago.",
    },
  },
};
