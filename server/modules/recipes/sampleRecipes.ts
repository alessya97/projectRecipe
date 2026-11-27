import { INITIAL_RECIPES, INITIAL_WEEKLY_PLAN } from '../../../src/data/initialRecipes';
import type { Db } from '../../lib/prisma';
import { dayIndexOf, mondayOf } from '../../lib/week';
import { CreateRecipeInput } from './recipe.schemas';
import { createRecipe } from './recipe.service';

/**
 * Copia nel ricettario di un utente le ricette di esempio del frontend
 * (src/data/initialRecipes.ts) e il piano demo della settimana corrente.
 * Usato dalla registrazione (opzionale) e dallo script di seed.
 */
export async function seedSampleData(db: Db, userId: string): Promise<void> {
  const idMap = new Map<string, string>();

  for (const r of INITIAL_RECIPES) {
    const input = CreateRecipeInput.parse({
      title: r.title,
      category: r.category,
      baseServings: r.servings,
      prepTimeMinutes: r.prepTimeMinutes,
      tags: r.tags,
      mealPrepNotes: r.mealPrepNotes,
      imageUrl: r.imageUrl,
      ingredients: r.ingredients.map(({ name, quantity, unit, aisle }) => ({ name, quantity, unit, aisle })),
      steps: r.steps,
    });
    const created = await createRecipe(userId, input, db);
    idMap.set(r.id, created.id);
  }

  const plan = await db.mealPlan.create({ data: { userId, weekStart: mondayOf(new Date()) } });
  await db.mealPlanSlot.createMany({
    data: INITIAL_WEEKLY_PLAN.flatMap((m) => {
      const recipeId = idMap.get(m.recipeId);
      return recipeId
        ? [
            {
              userId,
              mealPlanId: plan.id,
              dayIndex: dayIndexOf(m.day),
              mealType: m.slot,
              recipeId,
              servings: m.servings,
              notes: m.note ?? null,
            },
          ]
        : [];
    }),
  });
}
