import type { Prisma } from '../../generated/prisma/client';
import { conflict, notFound, unprocessable } from '../../lib/errors';
import { prisma, type Db } from '../../lib/prisma';
import { dateOfDay, dayIndexOf, dayNameOf, DAYS, MEAL_TYPES, toIsoDate, type MealTypeName } from '../../lib/week';
import { round1 } from '../nutrition/calories';
import type { ApplyMealsInput, UpdateSlotInput, UpsertSlotInput } from './planner.schemas';

export const slotInclude = {
  recipe: {
    select: {
      id: true,
      title: true,
      category: true,
      imageUrl: true,
      baseServings: true,
      prepTimeMinutes: true,
      cookTimeMinutes: true,
      caloriesPerServing: true,
      caloriesSource: true,
      caloriesCoverage: true,
    },
  },
} satisfies Prisma.MealPlanSlotInclude;

type SlotWithRecipe = Prisma.MealPlanSlotGetPayload<{ include: typeof slotInclude }>;

const MEAL_ORDER = new Map(MEAL_TYPES.map((m, i) => [m, i]));
const sortSlots = (a: SlotWithRecipe, b: SlotWithRecipe) =>
  a.dayIndex - b.dayIndex || (MEAL_ORDER.get(a.mealType)! - MEAL_ORDER.get(b.mealType)!);

function toSlotDto(s: SlotWithRecipe, weekStart: Date) {
  const perServing = s.recipe.caloriesPerServing;
  return {
    id: s.id,
    day: dayNameOf(s.dayIndex),
    dayIndex: s.dayIndex,
    date: dateOfDay(weekStart, s.dayIndex),
    mealType: s.mealType,
    servings: s.servings,
    notes: s.notes,
    isCompleted: s.isCompleted,
    recipe: {
      id: s.recipe.id,
      title: s.recipe.title,
      category: s.recipe.category,
      imageUrl: s.recipe.imageUrl,
      baseServings: s.recipe.baseServings,
      totalTimeMinutes: s.recipe.prepTimeMinutes + s.recipe.cookTimeMinutes,
    },
    calories: {
      perServing,
      /** kcal dello slot = kcal per porzione × porzioni assegnate. */
      total: perServing === null ? null : round1(perServing * s.servings),
      source: s.recipe.caloriesSource,
      coverage: s.recipe.caloriesCoverage,
    },
  };
}
export type SlotDto = ReturnType<typeof toSlotDto>;

// ---------------------------------------------------------------------------
// Aggregazione kcal: slot → giorno → settimana
// ---------------------------------------------------------------------------

/**
 * Nota: `servings` di uno slot è il numero di porzioni CUCINATE (es. 2 se
 * mangiate in due). Le kcal "a persona" sono quindi perServing; quelle totali
 * dello slot perServing × servings. Il riepilogo giornaliero usa le kcal per
 * persona, che sono quelle confrontabili con il target giornaliero.
 */
export function summarizeWeekCalories(slots: SlotDto[], dailyTarget: number | null) {
  const days = DAYS.map((day, dayIndex) => {
    const daySlots = slots.filter((s) => s.dayIndex === dayIndex && s.mealType !== 'Prep');
    const known = daySlots.filter((s) => s.calories.perServing !== null);
    const perPerson = round1(known.reduce((sum, s) => sum + (s.calories.perServing ?? 0), 0));
    const byMealType = Object.fromEntries(
      MEAL_TYPES.filter((m) => m !== 'Prep').map((m) => {
        const slot = daySlots.find((s) => s.mealType === m);
        return [m, slot?.calories.perServing ?? null];
      }),
    ) as Record<Exclude<MealTypeName, 'Prep'>, number | null>;

    return {
      day,
      dayIndex,
      mealsPlanned: daySlots.length,
      /** kcal a persona (1 porzione per pasto). */
      caloriesPerPerson: daySlots.length ? perPerson : null,
      /** kcal di tutto ciò che si cucina quel giorno (porzioni × kcal). */
      caloriesCooked: daySlots.length ? round1(known.reduce((sum, s) => sum + (s.calories.total ?? 0), 0)) : null,
      byMealType,
      hasEstimates: daySlots.some((s) => s.calories.source !== 'calculated' && s.calories.source !== 'manual'),
      slotsWithoutCalories: daySlots.length - known.length,
      deltaFromTarget: dailyTarget !== null && daySlots.length ? round1(perPerson - dailyTarget) : null,
    };
  });

  const plannedDays = days.filter((d) => d.mealsPlanned > 0);
  const weeklyPerPerson = round1(plannedDays.reduce((sum, d) => sum + (d.caloriesPerPerson ?? 0), 0));

  return {
    dailyTarget,
    days,
    week: {
      caloriesPerPerson: weeklyPerPerson,
      caloriesCooked: round1(days.reduce((sum, d) => sum + (d.caloriesCooked ?? 0), 0)),
      plannedDays: plannedDays.length,
      averagePerPlannedDay: plannedDays.length ? round1(weeklyPerPerson / plannedDays.length) : null,
      hasEstimates: days.some((d) => d.hasEstimates),
      slotsWithoutCalories: days.reduce((n, d) => n + d.slotsWithoutCalories, 0),
    },
  };
}

// ---------------------------------------------------------------------------
// Lettura settimana
// ---------------------------------------------------------------------------

export async function getWeek(userId: string, weekStart: Date, db: Db = prisma) {
  const [plan, user] = await Promise.all([
    db.mealPlan.findUnique({
      where: { userId_weekStart: { userId, weekStart } },
      include: { slots: { include: slotInclude } },
    }),
    db.user.findUnique({ where: { id: userId }, select: { dailyCalorieTarget: true } }),
  ]);

  const slots = (plan?.slots ?? []).sort(sortSlots).map((s) => toSlotDto(s, weekStart));
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);

  return {
    planId: plan?.id ?? null,
    weekStart: toIsoDate(weekStart),
    weekEnd: toIsoDate(weekEnd),
    notes: plan?.notes ?? null,
    slots,
    calories: summarizeWeekCalories(slots, user?.dailyCalorieTarget ?? null),
  };
}
export type WeekDto = Awaited<ReturnType<typeof getWeek>>;

// ---------------------------------------------------------------------------
// Mutazioni (restituiscono sempre la settimana aggiornata)
// ---------------------------------------------------------------------------

async function ensurePlan(db: Db, userId: string, weekStart: Date) {
  return db.mealPlan.upsert({
    where: { userId_weekStart: { userId, weekStart } },
    create: { userId, weekStart },
    update: {},
  });
}

async function assertRecipesOwned(db: Db, userId: string, recipeIds: string[]) {
  const unique = [...new Set(recipeIds)];
  const found = await db.recipe.findMany({ where: { userId, id: { in: unique } }, select: { id: true } });
  if (found.length !== unique.length) {
    const ok = new Set(found.map((r) => r.id));
    throw unprocessable('Una o più ricette non esistono nel tuo ricettario.', {
      missingRecipeIds: unique.filter((id) => !ok.has(id)),
    });
  }
}

async function upsertSlotTx(db: Db, userId: string, planId: string, input: UpsertSlotInput) {
  const dayIndex = dayIndexOf(input.day);
  await db.mealPlanSlot.upsert({
    where: { mealPlanId_dayIndex_mealType: { mealPlanId: planId, dayIndex, mealType: input.mealType } },
    create: {
      userId,
      mealPlanId: planId,
      dayIndex,
      mealType: input.mealType,
      recipeId: input.recipeId,
      servings: input.servings,
      notes: input.notes ?? null,
    },
    update: { recipeId: input.recipeId, servings: input.servings, notes: input.notes ?? null, isCompleted: false },
  });
}

export async function upsertSlot(userId: string, weekStart: Date, input: UpsertSlotInput) {
  return prisma.$transaction(async (tx) => {
    await assertRecipesOwned(tx, userId, [input.recipeId]);
    const plan = await ensurePlan(tx, userId, weekStart);
    await upsertSlotTx(tx, userId, plan.id, input);
    return getWeek(userId, weekStart, tx);
  });
}

/**
 * Applica più pasti in una sola transazione: o vengono salvati tutti o
 * nessuno. Con `replaceExisting` la settimana viene prima svuotata.
 */
export async function applyMeals(userId: string, weekStart: Date, input: ApplyMealsInput, db?: Db) {
  const run = async (tx: Db) => {
    await assertRecipesOwned(
      tx,
      userId,
      input.meals.map((m) => m.recipeId),
    );
    const plan = await ensurePlan(tx, userId, weekStart);
    if (input.replaceExisting) {
      await tx.mealPlanSlot.deleteMany({ where: { mealPlanId: plan.id, userId } });
    }
    for (const meal of input.meals) await upsertSlotTx(tx, userId, plan.id, meal);
    return getWeek(userId, weekStart, tx);
  };
  return db ? run(db) : prisma.$transaction((tx) => run(tx));
}

export async function updateSlot(userId: string, slotId: string, input: UpdateSlotInput) {
  return prisma.$transaction(async (tx) => {
    const slot = await tx.mealPlanSlot.findFirst({
      where: { id: slotId, userId },
      include: { mealPlan: { select: { weekStart: true } } },
    });
    if (!slot) throw notFound('Pasto del planner');
    if (input.recipeId) await assertRecipesOwned(tx, userId, [input.recipeId]);

    const targetDay = input.day ? dayIndexOf(input.day) : slot.dayIndex;
    const targetMeal = input.mealType ?? slot.mealType;
    const moving = targetDay !== slot.dayIndex || targetMeal !== slot.mealType;

    const content = {
      ...(input.recipeId !== undefined ? { recipeId: input.recipeId } : {}),
      ...(input.servings !== undefined ? { servings: input.servings } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.isCompleted !== undefined ? { isCompleted: input.isCompleted } : {}),
    };

    if (moving) {
      const occupant = await tx.mealPlanSlot.findUnique({
        where: {
          mealPlanId_dayIndex_mealType: { mealPlanId: slot.mealPlanId, dayIndex: targetDay, mealType: targetMeal },
        },
      });
      const mode = input.onConflict ?? 'error';

      if (occupant && mode === 'error') {
        throw conflict(`${dayNameOf(targetDay)} (${targetMeal}) è già occupato.`, {
          occupiedBySlotId: occupant.id,
          hint: 'Ripeti con onConflict: "replace" oppure "swap".',
        });
      }
      if (occupant && mode === 'swap') {
        // Scambia i contenuti dei due slot: le posizioni (vincolo unique) restano ferme.
        await tx.mealPlanSlot.update({
          where: { id: occupant.id },
          data: { recipeId: slot.recipeId, servings: slot.servings, notes: slot.notes, isCompleted: slot.isCompleted },
        });
        await tx.mealPlanSlot.update({
          where: { id: slot.id },
          data: {
            recipeId: occupant.recipeId,
            servings: occupant.servings,
            notes: occupant.notes,
            isCompleted: occupant.isCompleted,
          },
        });
        if (Object.keys(content).length) await tx.mealPlanSlot.update({ where: { id: occupant.id }, data: content });
        return getWeek(userId, slot.mealPlan.weekStart, tx);
      }
      if (occupant && mode === 'replace') {
        await tx.mealPlanSlot.delete({ where: { id: occupant.id } });
      }
      await tx.mealPlanSlot.update({
        where: { id: slot.id },
        data: { ...content, dayIndex: targetDay, mealType: targetMeal },
      });
    } else {
      await tx.mealPlanSlot.update({ where: { id: slot.id }, data: content });
    }
    return getWeek(userId, slot.mealPlan.weekStart, tx);
  });
}

export async function deleteSlot(userId: string, slotId: string) {
  const slot = await prisma.mealPlanSlot.findFirst({
    where: { id: slotId, userId },
    include: { mealPlan: { select: { weekStart: true } } },
  });
  if (!slot) throw notFound('Pasto del planner');
  await prisma.mealPlanSlot.delete({ where: { id: slot.id } });
  return getWeek(userId, slot.mealPlan.weekStart);
}

export async function clearWeek(userId: string, weekStart: Date) {
  await prisma.$transaction(async (tx) => {
    const plan = await tx.mealPlan.findUnique({ where: { userId_weekStart: { userId, weekStart } } });
    if (!plan) return;
    await tx.mealPlanSlot.deleteMany({ where: { mealPlanId: plan.id, userId } });
    await tx.shoppingItemCheck.deleteMany({ where: { mealPlanId: plan.id } });
  });
  return getWeek(userId, weekStart);
}

export async function updateWeekNotes(userId: string, weekStart: Date, notes: string | null) {
  await prisma.mealPlan.upsert({
    where: { userId_weekStart: { userId, weekStart } },
    create: { userId, weekStart, notes },
    update: { notes },
  });
  return getWeek(userId, weekStart);
}
