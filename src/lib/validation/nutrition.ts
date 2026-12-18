import { z } from "zod";

export const MEAL_SLOTS = ["breakfast", "lunch", "dinner", "snack", "snack_2", "snack_3", "pre_workout", "post_workout", "other"] as const;
export const DAY_KINDS = ["training", "rest", "custom"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

/** Mahlzeiten im Tagebuch in Tagesreihenfolge (Snack 1 = "snack"). */
export const DIARY_SLOTS = ["breakfast", "snack", "lunch", "snack_2", "dinner", "snack_3"] as const satisfies readonly MealSlot[];

/** Übliche Zeitfenster je Mahlzeit (Anzeige und Vorauswahl beim Eintragen). Stunden von–bis. */
export const SLOT_WINDOWS: Partial<Record<MealSlot, [number, number]>> = {
  breakfast: [0, 9], snack: [9, 11], lunch: [11, 13], snack_2: [13, 16], dinner: [16, 20], snack_3: [20, 24],
};

/** Mahlzeit, deren Zeitfenster die Stunde enthält (für die Vorauswahl). */
export function slotForHour(hour: number): MealSlot {
  return (DIARY_SLOTS.find((s) => { const w = SLOT_WINDOWS[s]!; return hour >= w[0] && hour < w[1]; }) ?? "snack_3");
}

/** Optionales Zahlenfeld aus Formular: "" → null, Komma erlaubt. */
const optNum = (max: number) =>
  z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : typeof v === "string" ? Number(v.replace(",", ".")) : v),
    z.number().min(0).max(max).nullable(),
  );

export const foodFormSchema = z.object({
  name: z.string().trim().min(1).max(160),
  brand: z.string().trim().max(120).optional().transform((s) => s || null),
  barcode: z.string().trim().regex(/^[0-9]{6,14}$/).optional().or(z.literal("")).transform((s) => s || null),
  unit: z.enum(["g", "ml"]),
  kcal: optNum(1000),
  protein_g: optNum(100),
  carbs_g: optNum(100),
  fat_g: optNum(100),
  fiber_g: optNum(100),
  sugar_g: optNum(100),
  salt_g: optNum(100),
  serving_size: z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().positive().max(5000).nullable()),
  serving_label: z.string().trim().max(60).optional().transform((s) => s || null),
});

export const recipeFormSchema = z.object({
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000).optional().transform((s) => s || null),
  instructions: z.string().trim().max(10000).optional().transform((s) => s || null),
  servings: z.coerce.number().positive().max(100),
  prep_minutes: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(0).max(1440).nullable()),
  ingredients: z.array(z.object({ food_id: z.string().uuid(), amount: z.number().positive().max(10000), note: z.string().max(200).nullable().optional() })).max(60),
});

const optInt = (max: number) => z.number().int().min(0).max(max).nullable().optional();

export const nutritionStructureSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(80),
      kind: z.enum(DAY_KINDS),
      weekdays: z.array(z.number().int().min(0).max(6)).max(7),
      kcal_target: optInt(10000),
      protein_target_g: optInt(1000),
      carbs_target_g: optInt(2000),
      fat_target_g: optInt(1000),
      fiber_target_g: optInt(300),
      water_target_ml: optInt(10000),
      kcal_tolerance_pct: optInt(50),
      macro_tolerance_pct: optInt(50),
      notes: z.string().max(2000).nullable().optional(),
      meals: z
        .array(
          z.object({
            slot: z.enum(MEAL_SLOTS),
            name: z.string().max(80).nullable().optional(),
            time_hint: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).nullable().optional().or(z.literal("")),
            notes: z.string().max(1000).nullable().optional(),
            items: z
              .array(
                z
                  .object({
                    food_id: z.string().uuid().nullable().optional(),
                    recipe_id: z.string().uuid().nullable().optional(),
                    amount: z.number().positive().max(10000),
                    alternative_group: z.number().int().min(0).max(999).nullable().optional(),
                    notes: z.string().max(200).nullable().optional(),
                  })
                  .refine((i) => Boolean(i.food_id) !== Boolean(i.recipe_id)),
              )
              .max(40),
          }),
        )
        .max(12),
    }),
  )
  .max(14);
export type NutritionStructure = z.infer<typeof nutritionStructureSchema>;

export const logEntrySchema = z.object({
  id: z.string().uuid(),
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(MEAL_SLOTS),
  food_id: z.string().uuid().nullable(),
  recipe_id: z.string().uuid().nullable(),
  amount: z.number().positive().max(10000),
  unit: z.enum(["g", "ml", "serving"]),
  note: z.string().max(500).nullable().optional(),
  portion_label: z.string().trim().max(80).nullable().optional(),
}).refine((e) => Boolean(e.food_id) !== Boolean(e.recipe_id));
