import { z } from 'zod';
import { DAYS, MEAL_TYPES } from '../../lib/week';

export const Day = z.enum(DAYS);
export const MealType = z.enum(MEAL_TYPES);
const Servings = z.number().int().min(1, 'Almeno 1 porzione.').max(50);
const Notes = z.string().trim().max(500);

export const WeekParam = z.object({ weekStart: z.string() });
export const SlotIdParam = z.object({ slotId: z.uuid('ID slot non valido.') });

/** Assegna (o sostituisce) la ricetta di uno slot giorno+pasto. */
export const UpsertSlotInput = z.object({
  day: Day,
  mealType: MealType,
  recipeId: z.uuid('ID ricetta non valido.'),
  servings: Servings,
  notes: Notes.nullable().optional(),
});
export type UpsertSlotInput = z.infer<typeof UpsertSlotInput>;

/**
 * Modifica uno slot esistente. Per spostarlo passa `day` e/o `mealType`;
 * se la destinazione è occupata decide `onConflict`:
 *  - error   → 409 (default)
 *  - replace → il pasto nella destinazione viene rimosso
 *  - swap    → i due pasti si scambiano di posto
 */
export const UpdateSlotInput = z
  .object({
    recipeId: z.uuid(),
    servings: Servings,
    notes: Notes.nullable(),
    isCompleted: z.boolean(),
    day: Day,
    mealType: MealType,
    onConflict: z.enum(['error', 'replace', 'swap']),
  })
  .partial()
  .refine((o) => Object.keys(o).some((k) => k !== 'onConflict'), 'Nessun campo da aggiornare.');
export type UpdateSlotInput = z.infer<typeof UpdateSlotInput>;

/** Applicazione atomica di più pasti (usata anche dalle azioni del chatbot). */
export const ApplyMealsInput = z.object({
  replaceExisting: z.boolean().default(false),
  meals: z.array(UpsertSlotInput).min(1).max(35),
});
export type ApplyMealsInput = z.infer<typeof ApplyMealsInput>;

export const ShoppingCheckInput = z.object({
  itemKey: z.string().min(1).max(200),
  checked: z.boolean(),
});

export const UpdateWeekInput = z.object({ notes: Notes.nullable() });
