import type { Prisma, RecipeIngredient } from '../../generated/prisma/client';
import { notFound } from '../../lib/errors';
import { prisma, type Db } from '../../lib/prisma';
import {
  calculateIngredientCalories,
  normalizeText,
  round1,
  scaleFactor,
  summarizeRecipeCalories,
  type CaloriesSource,
} from '../nutrition/calories';
import { isNegligibleUnit } from '../../../src/utils/units';
import { deleteImagesIfUnused } from '../images/image.service';
import type { CreateRecipeInput, IngredientInput, UpdateRecipeInput } from './recipe.schemas';

export const recipeInclude = {
  ingredients: { orderBy: { position: 'asc' } },
  steps: { orderBy: { stepNumber: 'asc' } },
} satisfies Prisma.RecipeInclude;

export type RecipeWithRelations = Prisma.RecipeGetPayload<{ include: typeof recipeInclude }>;

// ---------------------------------------------------------------------------
// DTO: forma JSON restituita dalle API
// ---------------------------------------------------------------------------

export function toRecipeDto(r: RecipeWithRelations) {
  return {
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    baseServings: r.baseServings,
    prepTimeMinutes: r.prepTimeMinutes,
    cookTimeMinutes: r.cookTimeMinutes,
    totalTimeMinutes: r.prepTimeMinutes + r.cookTimeMinutes,
    tags: r.tags,
    mealPrepNotes: r.mealPrepNotes,
    imageUrl: r.imageUrl,
    calories: {
      perServing: r.caloriesPerServing,
      total: r.totalCalories,
      source: r.caloriesSource,
      /** 1 = tutti gli ingredienti hanno kcal; < 1 ⇒ totale per difetto. */
      coverage: r.caloriesCoverage,
      isManualOverride: r.manualCaloriesPerServing !== null,
      // "q.b." e "pizzico" non contano: il loro apporto è trascurabile o non quantificabile.
      missingIngredients: r.ingredients
        .filter((i) => i.calories === null && !isNegligibleUnit(i.unit))
        .map((i) => i.name),
    },
    ingredients: r.ingredients.map((i) => ({
      id: i.id,
      position: i.position,
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      aisle: i.aisle,
      calories: i.calories,
      caloriesSource: i.caloriesSource,
    })),
    steps: r.steps.map((s) => ({ stepNumber: s.stepNumber, instruction: s.instruction })),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}
export type RecipeDto = ReturnType<typeof toRecipeDto>;

// ---------------------------------------------------------------------------
// Calcolo kcal degli ingredienti
// ---------------------------------------------------------------------------

const sameIngredient = (a: { name: string; quantity: number | null; unit: string }, b: typeof a) =>
  normalizeText(a.name) === normalizeText(b.name) &&
  a.quantity === b.quantity &&
  normalizeText(a.unit) === normalizeText(b.unit);

/**
 * Determina kcal e origine di ogni ingrediente, in ordine di priorità:
 * 1. `calories` passato dal client → manual (null esplicito = rimuovi override)
 * 2. tabella nutrizionale → calculated
 * 3. ingrediente identico nella versione precedente con valore manual/estimated
 *    → conservato (una modifica al titolo non cancella le stime AI)
 * 4. altrimenti → unknown
 */
export function computeIngredientRows(inputs: IngredientInput[], previous: RecipeIngredient[] = []) {
  return inputs.map((input, position) => {
    const base = { position, name: input.name, quantity: input.quantity, unit: input.unit, aisle: input.aisle as string };

    if (typeof input.calories === 'number') {
      return { ...base, calories: round1(input.calories), caloriesSource: 'manual' as CaloriesSource };
    }

    const calc = calculateIngredientCalories(input.name, input.quantity, input.unit);
    if (calc.source === 'calculated') {
      return { ...base, calories: calc.calories, caloriesSource: 'calculated' as CaloriesSource };
    }

    if (input.calories === undefined) {
      const prev = previous.find(
        (p) => (p.caloriesSource === 'estimated' || p.caloriesSource === 'manual') && sameIngredient(p, input),
      );
      if (prev) return { ...base, calories: prev.calories, caloriesSource: prev.caloriesSource as CaloriesSource };
    }

    return { ...base, calories: null, caloriesSource: 'unknown' as CaloriesSource };
  });
}

type IngredientRow = ReturnType<typeof computeIngredientRows>[number];

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

async function findOwned(db: Db, userId: string, id: string): Promise<RecipeWithRelations> {
  const recipe = await db.recipe.findFirst({ where: { id, userId }, include: recipeInclude });
  if (!recipe) throw notFound('Ricetta');
  return recipe;
}

export async function getRecipe(userId: string, id: string): Promise<RecipeDto> {
  return toRecipeDto(await findOwned(prisma, userId, id));
}

export async function listRecipes(
  userId: string,
  query: {
    q?: string;
    category?: string;
    tag?: string;
    maxCaloriesPerServing?: number;
    sort: 'updatedAt' | 'title' | 'calories' | 'prepTime';
    limit: number;
    offset: number;
  },
) {
  const where: Prisma.RecipeWhereInput = {
    userId,
    ...(query.category ? { category: query.category } : {}),
    ...(query.tag ? { tags: { has: query.tag } } : {}),
    ...(query.maxCaloriesPerServing ? { caloriesPerServing: { lte: query.maxCaloriesPerServing } } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: 'insensitive' } },
            { ingredients: { some: { name: { contains: query.q, mode: 'insensitive' } } } },
            { tags: { has: query.q } },
          ],
        }
      : {}),
  };

  const orderBy: Prisma.RecipeOrderByWithRelationInput = {
    updatedAt: { updatedAt: 'desc' as const },
    title: { title: 'asc' as const },
    calories: { caloriesPerServing: { sort: 'asc' as const, nulls: 'last' as const } },
    prepTime: { prepTimeMinutes: 'asc' as const },
  }[query.sort];

  const [items, total] = await prisma.$transaction([
    prisma.recipe.findMany({ where, orderBy, take: query.limit, skip: query.offset, include: recipeInclude }),
    prisma.recipe.count({ where }),
  ]);
  return { items: items.map(toRecipeDto), total, limit: query.limit, offset: query.offset };
}

export async function createRecipe(userId: string, input: CreateRecipeInput, db: Db = prisma): Promise<RecipeDto> {
  const rows = computeIngredientRows(input.ingredients);
  const summary = summarizeRecipeCalories(rows, input.baseServings, input.manualCaloriesPerServing ?? null);

  const recipe = await db.recipe.create({
    data: {
      userId,
      title: input.title,
      description: input.description ?? null,
      category: input.category,
      baseServings: input.baseServings,
      prepTimeMinutes: input.prepTimeMinutes,
      cookTimeMinutes: input.cookTimeMinutes,
      tags: input.tags,
      mealPrepNotes: input.mealPrepNotes,
      imageUrl: input.imageUrl ?? null,
      manualCaloriesPerServing: input.manualCaloriesPerServing ?? null,
      ...summary,
      ingredients: { create: rows },
      steps: { create: input.steps.map((instruction, i) => ({ stepNumber: i + 1, instruction })) },
    },
    include: recipeInclude,
  });
  return toRecipeDto(recipe);
}

/**
 * Aggiornamento parziale. Le kcal vengono SEMPRE ricalcolate in base allo
 * stato finale (ingredienti, porzioni, override), in un'unica transazione.
 */
export async function updateRecipe(userId: string, id: string, input: UpdateRecipeInput, db?: Db): Promise<RecipeDto> {
  const run = async (tx: Db) => {
    const existing = await findOwned(tx, userId, id);

    const rows: IngredientRow[] = input.ingredients
      ? computeIngredientRows(input.ingredients, existing.ingredients)
      : existing.ingredients.map((i) => ({
          position: i.position,
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          aisle: i.aisle,
          calories: i.calories,
          caloriesSource: i.caloriesSource as CaloriesSource,
        }));

    const baseServings = input.baseServings ?? existing.baseServings;
    const manual =
      input.manualCaloriesPerServing !== undefined ? input.manualCaloriesPerServing : existing.manualCaloriesPerServing;
    const summary = summarizeRecipeCalories(rows, baseServings, manual);

    if (input.ingredients) {
      await tx.recipeIngredient.deleteMany({ where: { recipeId: id } });
      await tx.recipeIngredient.createMany({ data: rows.map((r) => ({ ...r, recipeId: id })) });
    }
    if (input.steps) {
      await tx.recipeStep.deleteMany({ where: { recipeId: id } });
      await tx.recipeStep.createMany({
        data: input.steps.map((instruction, i) => ({ recipeId: id, stepNumber: i + 1, instruction })),
      });
    }

    const { ingredients: _i, steps: _s, ...scalarFields } = input;
    const updated = await tx.recipe.update({
      where: { id },
      data: { ...scalarFields, baseServings, manualCaloriesPerServing: manual, ...summary },
      include: recipeInclude,
    });
    // Foto sostituita o rimossa → la vecchia si elimina se nessun'altra ricetta la usa.
    if (input.imageUrl !== undefined && existing.imageUrl !== updated.imageUrl) {
      await deleteImagesIfUnused(tx, userId, [existing.imageUrl]);
    }
    return toRecipeDto(updated);
  };

  return db ? run(db) : prisma.$transaction((tx) => run(tx));
}

export async function deleteRecipe(userId: string, id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const recipe = await tx.recipe.findFirst({ where: { id, userId }, select: { imageUrl: true } });
    // deleteMany con userId: elimina solo se appartiene all'utente.
    // Gli slot del planner che la usano vengono rimossi in cascata dal DB.
    const { count } = await tx.recipe.deleteMany({ where: { id, userId } });
    if (count === 0) throw notFound('Ricetta');
    await deleteImagesIfUnused(tx, userId, [recipe?.imageUrl]);
  });
}

/** Ricalcola le kcal dalla tabella (es. dopo un aggiornamento della tabella nutrizionale). */
export async function recalculateCalories(userId: string, id: string): Promise<RecipeDto> {
  const existing = await findOwned(prisma, userId, id);
  return updateRecipe(userId, id, {
    ingredients: existing.ingredients.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      aisle: i.aisle as IngredientInput['aisle'],
      calories: i.caloriesSource === 'manual' ? i.calories : undefined,
    })),
  });
}

// ---------------------------------------------------------------------------
// Scala porzioni
// ---------------------------------------------------------------------------

export async function scaleRecipe(userId: string, id: string, servings: number) {
  const r = await findOwned(prisma, userId, id);
  const factor = scaleFactor(servings, r.baseServings);
  return {
    recipeId: r.id,
    title: r.title,
    baseServings: r.baseServings,
    servings,
    factor: Math.round(factor * 1000) / 1000,
    ingredients: r.ingredients.map((i) => ({
      name: i.name,
      quantity: i.quantity === null ? null : round1(i.quantity * factor),
      unit: i.unit,
      aisle: i.aisle,
      calories: i.calories === null ? null : round1(i.calories * factor),
      caloriesSource: i.caloriesSource,
    })),
    calories: {
      perServing: r.caloriesPerServing,
      total: r.caloriesPerServing === null ? null : round1(r.caloriesPerServing * servings),
      source: r.caloriesSource,
      coverage: r.caloriesCoverage,
    },
  };
}
